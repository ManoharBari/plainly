import redFlagsJson from "../config/redflags.v1.json" with { type: "json" };
import type { RuleBand } from "./schema";

export interface RedFlagMatch {
  ruleId: string;
  category: string;
  action: string;
  matchedPattern: string;
}

export interface RedFlagResult {
  isEmergency: boolean;
  matches: RedFlagMatch[];
}

export interface TriageProfileContext {
  conditions?: string[];
  medications?: string[];
  latestAnalysisBand?: RuleBand | string | null;
}

export interface LatestVitalContext {
  testCode: string;
  value: number;
  band?: RuleBand | string;
}

export interface StructuredIntake {
  durationDays: number;
  severity: number; // 1-10
  hasFever: boolean;
  currentMedicines?: string[];
  pregnant?: boolean;
  recentReadingNote?: string;
}

/**
 * Pure, deterministic red-flag triage check.
 * Runs BEFORE any AI call. Short-circuits on any emergency keyword/phrase
 * or any URGENT report band / reading in context.
 */
export function checkRedFlags(
  text: string,
  profile: TriageProfileContext = {},
  latestValues: LatestVitalContext[] = [],
): RedFlagResult {
  const normalized = text.toLowerCase().trim();
  const matches: RedFlagMatch[] = [];

  for (const rule of redFlagsJson.rules) {
    const allPatterns = [
      ...rule.patterns.en,
      ...rule.patterns.hi,
      ...rule.patterns.mr,
    ];
    for (const pattern of allPatterns) {
      if (normalized.includes(pattern.toLowerCase())) {
        matches.push({
          ruleId: rule.id,
          category: rule.category,
          action: rule.action,
          matchedPattern: pattern,
        });
        break;
      }
    }
  }

  // Treat any URGENT band from latest analysis or values as a red-flag context
  if (profile.latestAnalysisBand === "URGENT") {
    matches.push({
      ruleId: "rf_urgent_report_band",
      category: "vitals",
      action: "CALL_112_NOW",
      matchedPattern: "URGENT_REPORT_BAND",
    });
  }

  for (const val of latestValues) {
    if (val.band === "URGENT") {
      matches.push({
        ruleId: `rf_urgent_${val.testCode.toLowerCase()}`,
        category: "vitals",
        action: "CALL_112_NOW",
        matchedPattern: `${val.testCode}:URGENT`,
      });
    }
  }

  return {
    isEmergency: matches.length > 0,
    matches,
  };
}

/**
 * Rule-based urgency classification after red flags are cleared.
 * MODERATE shows doctor guidance only (no remedies).
 */
export function classifyIntakeUrgency(intake: StructuredIntake): "LOW" | "MODERATE" {
  if (intake.severity >= 7) return "MODERATE";
  if (intake.durationDays >= 3) return "MODERATE";
  if (intake.hasFever && intake.severity >= 5) return "MODERATE";
  if (intake.pregnant && intake.severity >= 5) return "MODERATE";
  return "LOW";
}
