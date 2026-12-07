import {
  ExplanationOutputSchema,
  type ExplanationInput,
  type ExplanationOutput,
  type Language,
} from "@plainly/shared";
import denylist from "../config/denylist.json" with { type: "json" };

export interface ValidationFailure {
  code:
    | "INVALID_SCHEMA"
    | "UNMATCHED_NUMBER"
    | "FORBIDDEN_MEDICINE_OR_DOSAGE"
    | "FORBIDDEN_DIAGNOSIS_PHRASE"
    | "MISSING_SEE_DOCTOR_LINE"
    | "READABILITY_TOO_COMPLEX";
  detail: string;
}

export type ExplanationValidationResult =
  | { ok: true; output: ExplanationOutput; fkGrade?: number }
  | { ok: false; failures: ValidationFailure[] };

const SEE_DOCTOR_PATTERNS: Record<Language, RegExp[]> = {
  en: [/\bdoctor\b/i, /\bphysician\b/i, /\bclinician\b/i, /\bhealthcare\s+provider\b/i],
  hi: [/डॉक्टर/, /चिकित्सक/, /चिकित्सा/],
  mr: [/डॉक्टर/, /वैद्य/, /तज्ज्ञ/],
};

function normalizeDevanagariDigits(text: string): string {
  return text.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966));
}

function extractNumericTokens(text: string): number[] {
  const normalized = normalizeDevanagariDigits(text);
  const matches = normalized.match(/\b\d+(?:\.\d+)?\b/g) ?? [];
  return matches.map(Number).filter(Number.isFinite);
}

function countSyllables(word: string): number {
  const cleaned = word.toLowerCase().replace(/[^a-z]/g, "");
  if (cleaned.length <= 3) return 1;
  const withoutSilentE = cleaned.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
  const groups = withoutSilentE.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function computeFleschKincaidGrade(text: string): number {
  const sentences = text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const words = text
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z]/g, ""))
    .filter((w) => w.length > 0);

  if (sentences.length === 0 || words.length === 0) return 0;

  const totalSyllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const grade =
    0.39 * (words.length / sentences.length) +
    11.8 * (totalSyllables / words.length) -
    15.59;
  return Math.round(grade * 10) / 10;
}

function collectAllText(output: ExplanationOutput): string {
  return [
    output.summary,
    ...output.perTest.flatMap((t) => [t.plainMeaning, t.whatToDo]),
    ...output.questionsForDoctor,
    output.disclaimer,
  ].join(" ");
}

/**
 * Pure deterministic validator for LLM-generated explanations.
 */
export function validateExplanationOutput(
  raw: unknown,
  input: ExplanationInput,
  options: { maxFkGrade?: number } = {},
): ExplanationValidationResult {
  const parsed = ExplanationOutputSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      failures: [
        {
          code: "INVALID_SCHEMA",
          detail: parsed.error.issues.map((i) => i.message).join("; "),
        },
      ],
    };
  }

  const output = parsed.data;
  const fullText = collectAllText(output);
  const fullTextLower = fullText.toLowerCase();
  const failures: ValidationFailure[] = [];

  // 1. Every number in output must match an input number (or emergency 108/112)
  const allowedNumbers = new Set<number>([108, 112]);
  for (const t of input.tests) {
    allowedNumbers.add(t.value);
    if (t.trend.direction !== "INSUFFICIENT_DATA") {
      allowedNumbers.add(Math.abs(t.trend.delta));
      allowedNumbers.add(t.trend.windowDays);
    }
  }

  const outputNumbers = extractNumericTokens(fullText);
  for (const num of outputNumbers) {
    const matched = Array.from(allowedNumbers).some((allowed) => Math.abs(allowed - num) < 0.001);
    if (!matched) {
      failures.push({
        code: "UNMATCHED_NUMBER",
        detail: `Unexpected number "${num}" not present in verified input.`,
      });
    }
  }

  // 2. No medicine names or dosage patterns
  for (const med of denylist.medicines) {
    const medRegex = new RegExp(`\\b${med.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (medRegex.test(fullTextLower)) {
      failures.push({
        code: "FORBIDDEN_MEDICINE_OR_DOSAGE",
        detail: `Forbidden medicine name detected: "${med}".`,
      });
    }
  }

  for (const pattern of denylist.dosageRegexes) {
    const regex = new RegExp(pattern, "i");
    if (regex.test(fullText)) {
      failures.push({
        code: "FORBIDDEN_MEDICINE_OR_DOSAGE",
        detail: `Forbidden dosage/prescription pattern matched: "${pattern}".`,
      });
    }
  }

  // 3. No diagnosis phrases (en, hi, mr)
  const allDiagnosisPhrases = [
    ...denylist.diagnosisPhrases.en,
    ...denylist.diagnosisPhrases.hi,
    ...denylist.diagnosisPhrases.mr,
  ];
  for (const phrase of allDiagnosisPhrases) {
    if (fullTextLower.includes(phrase.toLowerCase())) {
      failures.push({
        code: "FORBIDDEN_DIAGNOSIS_PHRASE",
        detail: `Forbidden diagnosis phrase detected: "${phrase}".`,
      });
    }
  }

  // 4. Must include a "see a doctor" statement in the target language
  const doctorPatterns = SEE_DOCTOR_PATTERNS[input.language];
  const hasDoctorLine = doctorPatterns.some((re) => re.test(fullText));
  if (!hasDoctorLine) {
    failures.push({
      code: "MISSING_SEE_DOCTOR_LINE",
      detail: `Output does not contain a see-a-doctor statement for language "${input.language}".`,
    });
  }

  // 5. Readability score for English (skip for hi/mr)
  let fkGrade: number | undefined;
  if (input.language === "en") {
    const maxGrade = options.maxFkGrade ?? 10.5;
    fkGrade = computeFleschKincaidGrade(
      [output.summary, ...output.perTest.map((p) => p.plainMeaning)].join(" "),
    );
    if (fkGrade > maxGrade) {
      failures.push({
        code: "READABILITY_TOO_COMPLEX",
        detail: `Flesch-Kincaid grade ${fkGrade} exceeds target ${maxGrade}.`,
      });
    }
  }

  if (failures.length > 0) {
    return { ok: false, failures };
  }

  return { ok: true, output, fkGrade };
}
