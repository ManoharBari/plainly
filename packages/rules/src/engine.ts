import type { Sex } from "@plainly/shared";
import {
  loadDefaultRuleSet,
  type RuleBand,
  type RuleCondition,
  type RuleDefinition,
  type RuleSetConfig,
} from "./schema";

export interface ClassifiableValue {
  testCode: string;
  value: number;
  unit: string;
}

export interface ClassificationProfile {
  ageYears?: number | null;
  sex?: Sex | null;
}

export interface RuleClassification {
  testCode: string;
  value: number;
  unit: string;
  band: RuleBand;
  label: string;
  ruleId: string;
  ruleSetVersion: string;
  source: string;
  notes?: string;
}

export const BAND_SEVERITY: Record<RuleBand, number> = {
  UNSUPPORTED: 0,
  NORMAL: 1,
  WATCH: 2,
  SEE_DOCTOR: 3,
  URGENT: 4,
};

function matchesCondition(value: number, condition: RuleCondition): boolean {
  if (condition.min !== undefined) {
    if (condition.minInclusive ? value < condition.min : value <= condition.min) {
      return false;
    }
  }
  if (condition.max !== undefined) {
    if (condition.maxInclusive ? value > condition.max : value >= condition.max) {
      return false;
    }
  }
  return true;
}

function convertToRuleUnit(
  testCode: string,
  value: number,
  unit: string,
  targetUnit: string,
): number | null {
  const from = unit.trim().toLowerCase();
  const to = targetUnit.trim().toLowerCase();

  if (from === to) return value;

  if (
    (testCode === "FASTING_GLUCOSE" ||
      testCode === "POSTPRANDIAL_GLUCOSE" ||
      testCode === "RANDOM_GLUCOSE") &&
    from === "mmol/l" &&
    to === "mg/dl"
  ) {
    return Math.round(value * 18.0182 * 10) / 10;
  }

  if (testCode === "HBA1C" && from === "mmol/mol" && to === "%") {
    return Math.round(((value / 10.929) + 2.15) * 10) / 10;
  }

  return null;
}

function classifySingle(
  item: ClassifiableValue,
  ruleSet: RuleSetConfig,
): RuleClassification {
  const matchingRules: RuleDefinition[] = ruleSet.rules.filter(
    (r) => r.testCode === item.testCode,
  );

  if (matchingRules.length === 0 || !Number.isFinite(item.value)) {
    return {
      testCode: item.testCode,
      value: item.value,
      unit: item.unit,
      band: "UNSUPPORTED",
      label: "Unsupported Test",
      ruleId: "unsupported_test",
      ruleSetVersion: ruleSet.version,
      source: "Plainly Rules Engine",
    };
  }

  const targetUnit = matchingRules[0]!.unit;
  const convertedValue = convertToRuleUnit(item.testCode, item.value, item.unit, targetUnit);

  if (convertedValue === null) {
    return {
      testCode: item.testCode,
      value: item.value,
      unit: item.unit,
      band: "UNSUPPORTED",
      label: "Unsupported Unit",
      ruleId: "unsupported_unit",
      ruleSetVersion: ruleSet.version,
      source: "Plainly Rules Engine",
    };
  }

  const matched = matchingRules.find((r) => matchesCondition(convertedValue, r.condition));
  if (!matched) {
    return {
      testCode: item.testCode,
      value: item.value,
      unit: item.unit,
      band: "UNSUPPORTED",
      label: "No Matching Rule",
      ruleId: "no_matching_rule",
      ruleSetVersion: ruleSet.version,
      source: "Plainly Rules Engine",
    };
  }

  return {
    testCode: item.testCode,
    value: convertedValue,
    unit: matched.unit,
    band: matched.band,
    label: matched.label,
    ruleId: matched.id,
    ruleSetVersion: ruleSet.version,
    source: matched.source,
    notes: matched.notes,
  };
}

/**
 * Pure, deterministic classification engine.
 * - Zero network or DB access.
 * - Pairs BP_SYSTOLIC and BP_DIASTOLIC when both are present, applying the higher severity.
 * - Unknown tests or incompatible units return `UNSUPPORTED`.
 */
export function classify(
  values: ClassifiableValue[],
  _profile: ClassificationProfile = {},
  ruleSet: RuleSetConfig = loadDefaultRuleSet(),
): RuleClassification[] {
  const rawResults = values.map((v) => classifySingle(v, ruleSet));

  const sysIdx = rawResults.findIndex((r) => r.testCode === "BP_SYSTOLIC");
  const diaIdx = rawResults.findIndex((r) => r.testCode === "BP_DIASTOLIC");

  if (sysIdx !== -1 && diaIdx !== -1) {
    const sysRes = rawResults[sysIdx]!;
    const diaRes = rawResults[diaIdx]!;
    const winner =
      BAND_SEVERITY[diaRes.band] > BAND_SEVERITY[sysRes.band] ? diaRes : sysRes;

    rawResults[sysIdx] = {
      ...sysRes,
      band: winner.band,
      label: winner.label,
      ruleId: winner.ruleId,
      source: winner.source,
      notes: winner.notes,
    };
    rawResults[diaIdx] = {
      ...diaRes,
      band: winner.band,
      label: winner.label,
      ruleId: winner.ruleId,
      source: winner.source,
      notes: winner.notes,
    };
  }

  return rawResults;
}

/**
 * Returns the highest severity band across a list of classifications.
 */
export function overallUrgency(classifications: RuleClassification[]): RuleBand {
  if (classifications.length === 0) return "UNSUPPORTED";
  return classifications.reduce<RuleBand>((highest, current) => {
    return BAND_SEVERITY[current.band] > BAND_SEVERITY[highest] ? current.band : highest;
  }, "UNSUPPORTED");
}
