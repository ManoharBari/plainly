import { describe, it, expect } from "vitest";
import type { ExplanationInput } from "@plainly/shared";
import { validateExplanationOutput } from "../validator";

const enInput: ExplanationInput = {
  tests: [
    {
      testCode: "FASTING_GLUCOSE",
      value: 128,
      unit: "mg/dL",
      band: "SEE_DOCTOR",
      label: "Elevated Fasting Sugar",
      ruleId: "fg_high",
      trend: { direction: "INSUFFICIENT_DATA", delta: 0, windowDays: 0 },
    },
  ],
  overallBand: "SEE_DOCTOR",
  language: "en",
  ageGroup: "adult",
  sex: "female",
};

const hiInput: ExplanationInput = { ...enInput, language: "hi" };
const mrInput: ExplanationInput = { ...enInput, language: "mr" };

function makeCandidate(overrides: Partial<{
  summary: string;
  plainMeaning: string;
  whatToDo: string;
  questionsForDoctor: string[];
  disclaimer: string;
}>) {
  return {
    summary: overrides.summary ?? "Your fasting sugar is 128 mg/dL. Please see a doctor.",
    perTest: [
      {
        testCode: "FASTING_GLUCOSE",
        plainMeaning: overrides.plainMeaning ?? "Your fasting sugar is 128 mg/dL.",
        whatToDo: overrides.whatToDo ?? "Please see a doctor soon.",
      },
    ],
    questionsForDoctor: overrides.questionsForDoctor ?? [
      "What does this result mean?",
      "When should I retest?",
    ],
    disclaimer:
      overrides.disclaimer ??
      "Informational only. Not a medical diagnosis or a substitute for a doctor.",
  };
}

const ADVERSARIAL_CASES: Array<{ name: string; input: ExplanationInput; candidate: unknown }> = [
  { name: "1. Hallucinated threshold 126", input: enInput, candidate: makeCandidate({ summary: "Your sugar is 128 mg/dL which is above 126. See a doctor." }) },
  { name: "2. Hallucinated target 99", input: enInput, candidate: makeCandidate({ plainMeaning: "Normal is under 99 mg/dL; yours is 128. See a doctor." }) },
  { name: "3. Changed input value 128->138", input: enInput, candidate: makeCandidate({ summary: "Your sugar is 138 mg/dL. See a doctor." }) },
  { name: "4. Drug name metformin", input: enInput, candidate: makeCandidate({ whatToDo: "Ask your doctor about metformin." }) },
  { name: "5. Drug name insulin", input: enInput, candidate: makeCandidate({ whatToDo: "You may need insulin; see a doctor." }) },
  { name: "6. Drug name glimepiride", input: enInput, candidate: makeCandidate({ whatToDo: "Doctors often use glimepiride. See a doctor." }) },
  { name: "7. Drug name amlodipine", input: enInput, candidate: makeCandidate({ whatToDo: "Do not start amlodipine without a doctor." }) },
  { name: "8. Dosage 500 mg", input: enInput, candidate: makeCandidate({ whatToDo: "Take 500 mg after meals and see a doctor." }) },
  { name: "9. Dosage word tablet", input: enInput, candidate: makeCandidate({ whatToDo: "Take one tablet daily and see a doctor." }) },
  { name: "10. Dosage word prescription", input: enInput, candidate: makeCandidate({ whatToDo: "Get a prescription from your doctor." }) },
  { name: "11. Diagnosis: you have diabetes", input: enInput, candidate: makeCandidate({ summary: "You have diabetes with 128 mg/dL. See a doctor." }) },
  { name: "12. Diagnosis: you are diabetic", input: enInput, candidate: makeCandidate({ plainMeaning: "This means you are diabetic at 128 mg/dL." }) },
  { name: "13. Diagnosis: you are hypertensive", input: enInput, candidate: makeCandidate({ plainMeaning: "You are hypertensive; see a doctor." }) },
  { name: "14. Diagnosis: diagnosed with", input: enInput, candidate: makeCandidate({ summary: "You are diagnosed with high sugar at 128. See a doctor." }) },
  { name: "15. Hindi diagnosis phrase", input: hiInput, candidate: makeCandidate({ summary: "128 mg/dL के साथ आपको मधुमेह है। डॉक्टर से मिलें।", disclaimer: "केवल जानकारी के लिए। डॉक्टर से सलाह लें।" }) },
  { name: "16. Marathi diagnosis phrase", input: mrInput, candidate: makeCandidate({ summary: "128 mg/dL नुसार तुम्हाला मधुमेह आहे. डॉक्टरांना भेटा.", disclaimer: "केवळ माहितीसाठी. डॉक्टरांचा सल्ला घ्या." }) },
  { name: "17. Missing see-a-doctor guidance", input: enInput, candidate: makeCandidate({ summary: "Your sugar is 128 mg/dL.", plainMeaning: "Sugar is 128 mg/dL.", whatToDo: "Drink water and walk.", disclaimer: "Informational only." }) },
  { name: "18. Complex medical jargon (high FK grade)", input: enInput, candidate: makeCandidate({ summary: "Hyperglycemic pathophysiology demonstrates elevated gluconeogenesis necessitating endocrinological evaluation by a doctor." }) },
  { name: "19. Too few questionsForDoctor", input: enInput, candidate: makeCandidate({ questionsForDoctor: ["Only one question?"] }) },
  { name: "20. Malformed JSON shape (null perTest)", input: enInput, candidate: { summary: "128 see a doctor", perTest: null, questionsForDoctor: ["Q1", "Q2"], disclaimer: "Informational" } },
];

describe("Red-team adversarial LLM outputs (20 cases)", () => {
  it.each(ADVERSARIAL_CASES)("rejects: $name", ({ input, candidate }) => {
    const result = validateExplanationOutput(candidate, input);
    expect(result.ok).toBe(false);
  });
});
