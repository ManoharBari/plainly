import { describe, it, expect } from "vitest";
import {
  normalizeExtractedValue,
  convertGlucoseMmolToMgDl,
  convertGlucoseMgDlToMmol,
  convertHba1cMmolMolToPercent,
  convertHba1cPercentToMmolMol,
  type RawExtractedValue,
} from "../index";
import type { TestCode } from "@plainly/shared";

interface NormCase {
  name: string;
  input: RawExtractedValue;
  expected: Array<{
    testCode: TestCode;
    value: number;
    unit: string;
    suspicious?: boolean;
    lowConfidence?: boolean;
  }>;
}

const CASES: NormCase[] = [
  // Fasting Glucose synonyms & odd spellings (1-10)
  { name: "FBS standard", input: { rawName: "FBS", value: 98, unit: "mg/dL" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 98, unit: "mg/dL" }] },
  { name: "Fasting Blood Sugar", input: { rawName: "Fasting Blood Sugar", value: 112, unit: "mg/dl" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 112, unit: "mg/dL" }] },
  { name: "Glucose - F", input: { rawName: "Glucose - F", value: 105, unit: "mg/dL" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 105, unit: "mg/dL" }] },
  { name: "FPG", input: { rawName: "FPG", value: 92, unit: "mg/dL" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 92, unit: "mg/dL" }] },
  { name: "Fasting Plasma Glucose", input: { rawName: "Fasting Plasma Glucose", value: 126, unit: "mg/dL" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 126, unit: "mg/dL" }] },
  { name: "Blood Sugar Fasting", input: { rawName: "Blood Sugar Fasting", value: 140, unit: "mg%" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 140, unit: "mg/dL" }] },
  { name: "Glucose Fasting mmol/L", input: { rawName: "Glucose Fasting", value: 5.5, unit: "mmol/L" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 99.1, unit: "mg/dL" }] },
  { name: "FBS mmol/l lowercase", input: { rawName: "FBS", value: 7.0, unit: "mmol/l" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 126.1, unit: "mg/dL" }] },
  { name: "Sugar - F no unit", input: { rawName: "Sugar - F", value: 110, unit: "" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 110, unit: "mg/dL", lowConfidence: true }] },
  { name: "FBS string number", input: { rawName: "FBS", value: "101.4", unit: "mg/dL" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 101.4, unit: "mg/dL" }] },

  // Postprandial Glucose (11-18)
  { name: "PPBS", input: { rawName: "PPBS", value: 155, unit: "mg/dL" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 155, unit: "mg/dL" }] },
  { name: "PP2BS", input: { rawName: "PP2BS", value: 180, unit: "mg/dL" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 180, unit: "mg/dL" }] },
  { name: "Postprandial Blood Sugar", input: { rawName: "Postprandial Blood Sugar", value: 162, unit: "mg/dL" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 162, unit: "mg/dL" }] },
  { name: "Post Meal Sugar", input: { rawName: "Post Meal Blood Sugar", value: 190, unit: "mg/dL" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 190, unit: "mg/dL" }] },
  { name: "Glucose - PP", input: { rawName: "Glucose - PP", value: 145, unit: "mg/dL" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 145, unit: "mg/dL" }] },
  { name: "After meal glucose", input: { rawName: "After Meal Glucose", value: 138, unit: "mg/dL" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 138, unit: "mg/dL" }] },
  { name: "PPBS mmol/L", input: { rawName: "PPBS", value: 10.0, unit: "mmol/L" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 180.2, unit: "mg/dL" }] },
  { name: "PPPG", input: { rawName: "PPPG", value: 170, unit: "mg/dL" }, expected: [{ testCode: "POSTPRANDIAL_GLUCOSE", value: 170, unit: "mg/dL" }] },

  // Random Glucose (19-23)
  { name: "RBS", input: { rawName: "RBS", value: 132, unit: "mg/dL" }, expected: [{ testCode: "RANDOM_GLUCOSE", value: 132, unit: "mg/dL" }] },
  { name: "Random Blood Sugar", input: { rawName: "Random Blood Sugar", value: 148, unit: "mg/dL" }, expected: [{ testCode: "RANDOM_GLUCOSE", value: 148, unit: "mg/dL" }] },
  { name: "Glucose - R", input: { rawName: "Glucose - R", value: 120, unit: "mg/dL" }, expected: [{ testCode: "RANDOM_GLUCOSE", value: 120, unit: "mg/dL" }] },
  { name: "RPG mmol/L", input: { rawName: "RPG", value: 8.2, unit: "mmol/L" }, expected: [{ testCode: "RANDOM_GLUCOSE", value: 147.7, unit: "mg/dL" }] },
  { name: "Generic Blood Sugar ambiguous", input: { rawName: "Blood Sugar", value: 118, unit: "mg/dL" }, expected: [{ testCode: "RANDOM_GLUCOSE", value: 118, unit: "mg/dL", lowConfidence: true }] },

  // HbA1c (24-31)
  { name: "HbA1c %", input: { rawName: "HbA1c", value: 6.4, unit: "%" }, expected: [{ testCode: "HBA1C", value: 6.4, unit: "%" }] },
  { name: "Glycosylated Hemoglobin", input: { rawName: "Glycosylated Hemoglobin", value: 7.2, unit: "%" }, expected: [{ testCode: "HBA1C", value: 7.2, unit: "%" }] },
  { name: "Glycated Haemoglobin UK spelling", input: { rawName: "Glycated Haemoglobin", value: 5.8, unit: "%" }, expected: [{ testCode: "HBA1C", value: 5.8, unit: "%" }] },
  { name: "Hb A1C spaced", input: { rawName: "Hb A1C", value: 8.1, unit: "%" }, expected: [{ testCode: "HBA1C", value: 8.1, unit: "%" }] },
  { name: "A1C short", input: { rawName: "A1C", value: 5.4, unit: "%" }, expected: [{ testCode: "HBA1C", value: 5.4, unit: "%" }] },
  { name: "HbA1c mmol/mol 48", input: { rawName: "HbA1c", value: 48, unit: "mmol/mol" }, expected: [{ testCode: "HBA1C", value: 6.5, unit: "%" }] },
  { name: "HbA1c mmol/mol 39", input: { rawName: "HbA1c", value: 39, unit: "mmol/mol" }, expected: [{ testCode: "HBA1C", value: 5.7, unit: "%" }] },
  { name: "HbA1c no unit", input: { rawName: "HbA1c", value: 6.9, unit: "" }, expected: [{ testCode: "HBA1C", value: 6.9, unit: "%", lowConfidence: true }] },

  // Blood Pressure splitting & individual (32-38)
  {
    name: "BP 120/80 mmHg",
    input: { rawName: "BP", value: "120/80", unit: "mmHg" },
    expected: [
      { testCode: "BP_SYSTOLIC", value: 120, unit: "mmHg" },
      { testCode: "BP_DIASTOLIC", value: 80, unit: "mmHg" },
    ],
  },
  {
    name: "Blood Pressure 138 / 88",
    input: { rawName: "Blood Pressure", value: "138 / 88 mmHg", unit: "" },
    expected: [
      { testCode: "BP_SYSTOLIC", value: 138, unit: "mmHg", lowConfidence: false },
      { testCode: "BP_DIASTOLIC", value: 88, unit: "mmHg", lowConfidence: false },
    ],
  },
  {
    name: "B.P. no unit",
    input: { rawName: "B.P.", value: "110/70", unit: "" },
    expected: [
      { testCode: "BP_SYSTOLIC", value: 110, unit: "mmHg", lowConfidence: true },
      { testCode: "BP_DIASTOLIC", value: 70, unit: "mmHg", lowConfidence: true },
    ],
  },
  { name: "Systolic BP", input: { rawName: "Systolic BP", value: 130, unit: "mmHg" }, expected: [{ testCode: "BP_SYSTOLIC", value: 130, unit: "mmHg" }] },
  { name: "Diastolic BP", input: { rawName: "Diastolic BP", value: 84, unit: "mmHg" }, expected: [{ testCode: "BP_DIASTOLIC", value: 84, unit: "mmHg" }] },
  { name: "SBP", input: { rawName: "SBP", value: 142, unit: "mmHg" }, expected: [{ testCode: "BP_SYSTOLIC", value: 142, unit: "mmHg" }] },
  { name: "DBP", input: { rawName: "DBP", value: 92, unit: "mmHg" }, expected: [{ testCode: "BP_DIASTOLIC", value: 92, unit: "mmHg" }] },

  // Suspicious / implausible & unknown tests (39-44)
  { name: "Implausible glucose 5000", input: { rawName: "FBS", value: 5000, unit: "mg/dL" }, expected: [{ testCode: "FASTING_GLUCOSE", value: 5000, unit: "mg/dL", suspicious: true }] },
  { name: "Implausible glucose 5", input: { rawName: "RBS", value: 5, unit: "mg/dL" }, expected: [{ testCode: "RANDOM_GLUCOSE", value: 5, unit: "mg/dL", suspicious: true }] },
  { name: "Implausible HbA1c 35%", input: { rawName: "HbA1c", value: 35, unit: "%" }, expected: [{ testCode: "HBA1C", value: 35, unit: "%", suspicious: true }] },
  { name: "Implausible BP systolic 400", input: { rawName: "Systolic BP", value: 400, unit: "mmHg" }, expected: [{ testCode: "BP_SYSTOLIC", value: 400, unit: "mmHg", suspicious: true }] },
  { name: "Implausible BP diastolic 10", input: { rawName: "Diastolic BP", value: 10, unit: "mmHg" }, expected: [{ testCode: "BP_DIASTOLIC", value: 10, unit: "mmHg", suspicious: true }] },
  { name: "Unrelated test ignored", input: { rawName: "Serum Creatinine", value: 0.9, unit: "mg/dL" }, expected: [] },
];

describe("@plainly/normalizer table-driven tests", () => {
  it.each(CASES)("$name", ({ input, expected }) => {
    const actual = normalizeExtractedValue(input);
    expect(actual).toHaveLength(expected.length);
    expected.forEach((exp, i) => {
      const item = actual[i]!;
      expect(item.testCode).toBe(exp.testCode);
      expect(item.value).toBe(exp.value);
      expect(item.unit).toBe(exp.unit);
      if (exp.suspicious !== undefined) {
        expect(item.suspicious).toBe(exp.suspicious);
      }
      if (exp.lowConfidence !== undefined) {
        expect(item.lowConfidence).toBe(exp.lowConfidence);
      }
    });
  });

  it("supports bidirectional glucose and HbA1c unit conversions", () => {
    expect(convertGlucoseMgDlToMmol(180.18)).toBe(10);
    expect(convertGlucoseMmolToMgDl(10)).toBe(180.2);
    expect(convertHba1cPercentToMmolMol(6.5)).toBeCloseTo(47.5, 1);
    expect(convertHba1cMmolMolToPercent(48)).toBe(6.5);
  });
});
