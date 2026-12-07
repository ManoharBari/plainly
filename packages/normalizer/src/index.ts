import type { TestCode } from "@plainly/shared";

export interface RawExtractedValue {
  rawName: string;
  value: number | string;
  unit?: string;
  referenceRange?: string;
}

export interface NormalizedValue {
  testCode: TestCode;
  rawName: string;
  value: number;
  unit: string;
  referenceRange?: string;
  suspicious: boolean;
  lowConfidence: boolean;
}

export const CANONICAL_UNITS: Record<TestCode, string> = {
  FASTING_GLUCOSE: "mg/dL",
  POSTPRANDIAL_GLUCOSE: "mg/dL",
  RANDOM_GLUCOSE: "mg/dL",
  HBA1C: "%",
  BP_SYSTOLIC: "mmHg",
  BP_DIASTOLIC: "mmHg",
  HEMOGLOBIN: "g/dL",
  WBC_COUNT: "/uL",
  PLATELET_COUNT: "/uL",
  RBC_COUNT: "million/uL",
  HEMATOCRIT: "%",
  MCV: "fL",
};

const PLAUSIBLE_RANGES: Record<TestCode, { min: number; max: number }> = {
  FASTING_GLUCOSE: { min: 20, max: 1000 },
  POSTPRANDIAL_GLUCOSE: { min: 20, max: 1000 },
  RANDOM_GLUCOSE: { min: 20, max: 1000 },
  HBA1C: { min: 2.5, max: 20 },
  BP_SYSTOLIC: { min: 50, max: 300 },
  BP_DIASTOLIC: { min: 30, max: 200 },
  HEMOGLOBIN: { min: 2, max: 25 },
  WBC_COUNT: { min: 500, max: 200000 },
  PLATELET_COUNT: { min: 5000, max: 2000000 },
  RBC_COUNT: { min: 1, max: 10 },
  HEMATOCRIT: { min: 10, max: 75 },
  MCV: { min: 40, max: 150 },
};

const GLUCOSE_MMOL_TO_MGDL = 18.0182;

export function convertGlucoseMmolToMgDl(mmol: number): number {
  return Math.round(mmol * GLUCOSE_MMOL_TO_MGDL * 10) / 10;
}

export function convertGlucoseMgDlToMmol(mgDl: number): number {
  return Math.round((mgDl / GLUCOSE_MMOL_TO_MGDL) * 100) / 100;
}

/**
 * IFCC mmol/mol -> NGSP %: (mmol/mol / 10.929) + 2.15
 */
export function convertHba1cMmolMolToPercent(mmolMol: number): number {
  return Math.round(((mmolMol / 10.929) + 2.15) * 10) / 10;
}

/**
 * NGSP % -> IFCC mmol/mol: (percent - 2.15) * 10.929
 */
export function convertHba1cPercentToMmolMol(percent: number): number {
  return Math.round((percent - 2.15) * 10.929 * 10) / 10;
}

function cleanText(input: string): string {
  return input
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/[(),_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isSuspiciousValue(testCode: TestCode, value: number): boolean {
  if (!Number.isFinite(value) || value <= 0) return true;
  const range = PLAUSIBLE_RANGES[testCode];
  return value < range.min || value > range.max;
}

export function mapSynonymToTestCode(rawName: string): {
  testCode: TestCode | null;
  ambiguous: boolean;
} {
  const text = cleanText(rawName);

  // HbA1c
  if (
    text.includes("hba1c") ||
    text.includes("hb a1c") ||
    text.includes("a1c") ||
    text.includes("glycosylated") ||
    text.includes("glycated")
  ) {
    return { testCode: "HBA1C", ambiguous: false };
  }

  // Blood Pressure
  if (text.includes("systolic") || text === "sbp") {
    return { testCode: "BP_SYSTOLIC", ambiguous: false };
  }
  if (text.includes("diastolic") || text === "dbp") {
    return { testCode: "BP_DIASTOLIC", ambiguous: false };
  }
  if (
    text === "bp" ||
    text.includes("blood pressure") ||
    text.includes("b.p") ||
    /\bbp\b/.test(text)
  ) {
    return { testCode: "BP_SYSTOLIC", ambiguous: true };
  }

  // Glucose - Fasting
  if (
    text === "fbs" ||
    text === "fpg" ||
    text.includes("fasting") ||
    text.includes("empty stomach") ||
    text.includes("before breakfast") ||
    /\bglucose\s*f\b/.test(text) ||
    /\bsugar\s*f\b/.test(text)
  ) {
    return { testCode: "FASTING_GLUCOSE", ambiguous: false };
  }

  // Glucose - Postprandial
  if (
    text === "ppbs" ||
    text === "pp2bs" ||
    text === "pppg" ||
    text.includes("postprandial") ||
    text.includes("post prandial") ||
    text.includes("post meal") ||
    text.includes("after meal") ||
    text.includes("after food") ||
    text.includes("after lunch") ||
    text.includes("after breakfast") ||
    /\b2\s*h(?:r|rs|our|ours)?\s*pp\b/.test(text) ||
    /\bglucose\s*pp\b/.test(text) ||
    /\bsugar\s*pp\b/.test(text)
  ) {
    return { testCode: "POSTPRANDIAL_GLUCOSE", ambiguous: false };
  }

  // Glucose - Random
  if (
    text === "rbs" ||
    text === "rpg" ||
    text.includes("random") ||
    /\bglucose\s*r\b/.test(text) ||
    /\bsugar\s*r\b/.test(text)
  ) {
    return { testCode: "RANDOM_GLUCOSE", ambiguous: false };
  }

  // Generic glucose/blood sugar without qualifier -> treat as RANDOM_GLUCOSE with lowConfidence
  if (text.includes("glucose") || text.includes("blood sugar") || text === "sugar") {
    return { testCode: "RANDOM_GLUCOSE", ambiguous: true };
  }

  // CBC Tests
  if (text.includes("hemoglobin") || text.includes("haemoglobin") || text === "hb") {
    return { testCode: "HEMOGLOBIN", ambiguous: false };
  }
  if (
    text.includes("wbc") ||
    text.includes("white blood") ||
    text.includes("leucocyte") ||
    text.includes("leukocyte") ||
    text === "tlc"
  ) {
    return { testCode: "WBC_COUNT", ambiguous: false };
  }
  if (text.includes("platelet") || text === "plt") {
    return { testCode: "PLATELET_COUNT", ambiguous: false };
  }
  if (text.includes("rbc") || text.includes("red blood cell")) {
    return { testCode: "RBC_COUNT", ambiguous: false };
  }
  if (text.includes("hematocrit") || text.includes("haematocrit") || text.includes("pcv") || text === "hct") {
    return { testCode: "HEMATOCRIT", ambiguous: false };
  }
  if (text === "mcv" || text.includes("mean corpuscular volume")) {
    return { testCode: "MCV", ambiguous: false };
  }

  return { testCode: null, ambiguous: false };
}

function normalizeUnitAndValue(
  testCode: TestCode,
  numericValue: number,
  rawUnit?: string,
): { value: number; unit: string; unitInferred: boolean } {
  const unitLower = (rawUnit ?? "").toLowerCase().replace(/\s+/g, "");
  const canonicalUnit = CANONICAL_UNITS[testCode];

  if (
    testCode === "FASTING_GLUCOSE" ||
    testCode === "POSTPRANDIAL_GLUCOSE" ||
    testCode === "RANDOM_GLUCOSE"
  ) {
    if (unitLower.includes("mmol")) {
      return {
        value: convertGlucoseMmolToMgDl(numericValue),
        unit: canonicalUnit,
        unitInferred: false,
      };
    }
    return {
      value: Math.round(numericValue * 10) / 10,
      unit: canonicalUnit,
      unitInferred: unitLower === "",
    };
  }

  if (testCode === "HBA1C") {
    if (unitLower.includes("mmol/mol") || unitLower.includes("mmol")) {
      return {
        value: convertHba1cMmolMolToPercent(numericValue),
        unit: canonicalUnit,
        unitInferred: false,
      };
    }
    return {
      value: Math.round(numericValue * 10) / 10,
      unit: canonicalUnit,
      unitInferred: unitLower === "",
    };
  }

  if (testCode === "WBC_COUNT" || testCode === "PLATELET_COUNT") {
    let scaled = numericValue;
    if (unitLower.includes("10^3") || unitLower.includes("thousand") || unitLower.includes("k/")) {
      scaled = numericValue * 1000;
    } else if (unitLower.includes("lakh")) {
      scaled = numericValue * 100000;
    }
    return {
      value: Math.round(scaled),
      unit: canonicalUnit,
      unitInferred: unitLower === "",
    };
  }

  if (testCode === "HEMOGLOBIN" || testCode === "RBC_COUNT" || testCode === "HEMATOCRIT" || testCode === "MCV") {
    return {
      value: Math.round(numericValue * 100) / 100,
      unit: canonicalUnit,
      unitInferred: unitLower === "",
    };
  }

  // BP_SYSTOLIC or BP_DIASTOLIC
  if (unitLower.includes("kpa")) {
    return {
      value: Math.round(numericValue * 7.50062),
      unit: canonicalUnit,
      unitInferred: false,
    };
  }
  return {
    value: Math.round(numericValue),
    unit: canonicalUnit,
    unitInferred: unitLower === "",
  };
}

/**
 * Pure normalization function:
 * - Splits combined BP strings (e.g. "120/80 mmHg") into BP_SYSTOLIC & BP_DIASTOLIC
 * - Maps synonyms to canonical TestCode
 * - Converts units to canonical units
 * - Flags implausible values as `suspicious` and ambiguous/unitless as `lowConfidence`
 */
export function normalizeExtractedValue(raw: RawExtractedValue): NormalizedValue[] {
  const valueStr = String(raw.value).trim();

  // Check for combined BP pattern like "120/80" or "120 / 80 mmHg"
  const bpPairMatch = valueStr.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)(?:\s*([a-zA-Z/]+))?$/);
  const nameCheck = cleanText(raw.rawName);
  const looksLikeBp =
    nameCheck === "bp" ||
    nameCheck.includes("blood pressure") ||
    nameCheck.includes("b.p") ||
    /\bbp\b/.test(nameCheck);

  if (bpPairMatch && (looksLikeBp || bpPairMatch[3]?.toLowerCase().includes("mmhg"))) {
    const sys = Number(bpPairMatch[1]);
    const dia = Number(bpPairMatch[2]);
    const extractedUnit =
      raw.unit && raw.unit.trim() !== "" ? raw.unit : bpPairMatch[3];
    const unitInferred = !extractedUnit || extractedUnit.trim() === "";

    const normSys = normalizeUnitAndValue("BP_SYSTOLIC", sys, extractedUnit);
    const normDia = normalizeUnitAndValue("BP_DIASTOLIC", dia, extractedUnit);

    return [
      {
        testCode: "BP_SYSTOLIC",
        rawName: raw.rawName,
        value: normSys.value,
        unit: normSys.unit,
        referenceRange: raw.referenceRange,
        suspicious: isSuspiciousValue("BP_SYSTOLIC", normSys.value),
        lowConfidence: unitInferred,
      },
      {
        testCode: "BP_DIASTOLIC",
        rawName: raw.rawName,
        value: normDia.value,
        unit: normDia.unit,
        referenceRange: raw.referenceRange,
        suspicious: isSuspiciousValue("BP_DIASTOLIC", normDia.value),
        lowConfidence: unitInferred,
      },
    ];
  }

  // Also check if BP pair is embedded in rawName like "BP 120/80 mmHg"
  const embeddedBpMatch = raw.rawName.match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (embeddedBpMatch && looksLikeBp && (raw.value === "" || Number.isNaN(Number(valueStr)))) {
    const sys = Number(embeddedBpMatch[1]);
    const dia = Number(embeddedBpMatch[2]);
    return [
      {
        testCode: "BP_SYSTOLIC",
        rawName: raw.rawName,
        value: sys,
        unit: "mmHg",
        referenceRange: raw.referenceRange,
        suspicious: isSuspiciousValue("BP_SYSTOLIC", sys),
        lowConfidence: true,
      },
      {
        testCode: "BP_DIASTOLIC",
        rawName: raw.rawName,
        value: dia,
        unit: "mmHg",
        referenceRange: raw.referenceRange,
        suspicious: isSuspiciousValue("BP_DIASTOLIC", dia),
        lowConfidence: true,
      },
    ];
  }

  const mapped = mapSynonymToTestCode(raw.rawName);
  if (!mapped.testCode) {
    return [];
  }

  // Parse numeric value (strip leading/trailing flags like *, H, L, mg/dL)
  const numericMatch = valueStr.match(/(-?\d+(?:\.\d+)?)/);
  if (!numericMatch) {
    return [];
  }
  const numericValue = Number(numericMatch[1]);
  if (!Number.isFinite(numericValue)) {
    return [];
  }

  const { value, unit, unitInferred } = normalizeUnitAndValue(
    mapped.testCode,
    numericValue,
    raw.unit,
  );

  return [
    {
      testCode: mapped.testCode,
      rawName: raw.rawName,
      value,
      unit,
      referenceRange: raw.referenceRange,
      suspicious: isSuspiciousValue(mapped.testCode, value),
      lowConfidence: mapped.ambiguous || unitInferred,
    },
  ];
}

export function normalizeExtractedValues(items: RawExtractedValue[]): NormalizedValue[] {
  return items.flatMap((item) => normalizeExtractedValue(item));
}
