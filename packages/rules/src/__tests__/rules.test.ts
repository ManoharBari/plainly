import { describe, it, expect } from "vitest";
import {
  classify,
  computeTrend,
  loadDefaultRuleSet,
  overallUrgency,
  parseRuleSet,
} from "../index";

const ruleSet = loadDefaultRuleSet();

describe("@plainly/rules config & schema", () => {
  it("loads rules.v1.json and matches snapshot", () => {
    expect(ruleSet.version).toBe("1.0.0");
    expect(ruleSet.reviewStatus).toBe("pending_review");
    expect(ruleSet).toMatchSnapshot();
  });

  it("fails fast on invalid ruleSet JSON", () => {
    expect(() => parseRuleSet({ version: "", rules: [] })).toThrow();
    expect(() =>
      parseRuleSet({
        version: "1.0.0",
        reviewStatus: "pending_review",
        disclaimer: "test",
        sources: ["test"],
        rules: [
          {
            id: "bad",
            testCode: "FASTING_GLUCOSE",
            unit: "mg/dL",
            condition: {}, // missing min and max
            band: "NORMAL",
            label: "Bad",
            source: "test",
          },
        ],
      }),
    ).toThrow();
  });
});

describe("@plainly/rules exhaustive boundary-value tests", () => {
  it.each([
    // Fasting Glucose: <54 URGENT, 54-<70 SEE_DOCTOR, 70-<100 NORMAL, 100-<126 WATCH, >=126 SEE_DOCTOR
    [53.9, "URGENT", "fg_urgent_low"],
    [54, "SEE_DOCTOR", "fg_low"],
    [69.9, "SEE_DOCTOR", "fg_low"],
    [70, "NORMAL", "fg_normal"],
    [99.9, "NORMAL", "fg_normal"],
    [100, "WATCH", "fg_watch"],
    [125.9, "WATCH", "fg_watch"],
    [126, "SEE_DOCTOR", "fg_high"],
  ] as const)("FASTING_GLUCOSE %s mg/dL -> %s (%s)", (value, band, ruleId) => {
    const [res] = classify([{ testCode: "FASTING_GLUCOSE", value, unit: "mg/dL" }], {}, ruleSet);
    expect(res?.band).toBe(band);
    expect(res?.ruleId).toBe(ruleId);
    expect(res?.ruleSetVersion).toBe("1.0.0");
  });

  it.each([
    // Post-meal Glucose: <140 NORMAL, 140-<200 WATCH, >=200 SEE_DOCTOR
    [139.9, "NORMAL", "pp_normal"],
    [140, "WATCH", "pp_watch"],
    [199.9, "WATCH", "pp_watch"],
    [200, "SEE_DOCTOR", "pp_high"],
  ] as const)("POSTPRANDIAL_GLUCOSE %s mg/dL -> %s (%s)", (value, band, ruleId) => {
    const [res] = classify(
      [{ testCode: "POSTPRANDIAL_GLUCOSE", value, unit: "mg/dL" }],
      {},
      ruleSet,
    );
    expect(res?.band).toBe(band);
    expect(res?.ruleId).toBe(ruleId);
  });

  it.each([
    // HbA1c: <5.7 NORMAL, 5.7-<6.5 WATCH, >=6.5 SEE_DOCTOR
    [5.6, "NORMAL", "hba1c_normal"],
    [5.7, "WATCH", "hba1c_watch"],
    [6.4, "WATCH", "hba1c_watch"],
    [6.5, "SEE_DOCTOR", "hba1c_high"],
  ] as const)("HBA1C %s %% -> %s (%s)", (value, band, ruleId) => {
    const [res] = classify([{ testCode: "HBA1C", value, unit: "%" }], {}, ruleSet);
    expect(res?.band).toBe(band);
    expect(res?.ruleId).toBe(ruleId);
  });

  it.each([
    // BP Systolic boundaries
    [89, "SEE_DOCTOR", "bp_sys_low"],
    [90, "NORMAL", "bp_sys_normal"],
    [119, "NORMAL", "bp_sys_normal"],
    [120, "WATCH", "bp_sys_elevated"],
    [129, "WATCH", "bp_sys_elevated"],
    [130, "WATCH", "bp_sys_stage1"],
    [139, "WATCH", "bp_sys_stage1"],
    [140, "SEE_DOCTOR", "bp_sys_stage2"],
    [180, "SEE_DOCTOR", "bp_sys_stage2"],
    [181, "URGENT", "bp_sys_crisis"],
  ] as const)("BP_SYSTOLIC %s mmHg -> %s (%s)", (value, band, ruleId) => {
    const [res] = classify([{ testCode: "BP_SYSTOLIC", value, unit: "mmHg" }], {}, ruleSet);
    expect(res?.band).toBe(band);
    expect(res?.ruleId).toBe(ruleId);
  });

  it.each([
    // BP Diastolic boundaries
    [59, "SEE_DOCTOR", "bp_dia_low"],
    [60, "NORMAL", "bp_dia_normal"],
    [79, "NORMAL", "bp_dia_normal"],
    [80, "WATCH", "bp_dia_stage1"],
    [89, "WATCH", "bp_dia_stage1"],
    [90, "SEE_DOCTOR", "bp_dia_stage2"],
    [120, "SEE_DOCTOR", "bp_dia_stage2"],
    [121, "URGENT", "bp_dia_crisis"],
  ] as const)("BP_DIASTOLIC %s mmHg -> %s (%s)", (value, band, ruleId) => {
    const [res] = classify([{ testCode: "BP_DIASTOLIC", value, unit: "mmHg" }], {}, ruleSet);
    expect(res?.band).toBe(band);
    expect(res?.ruleId).toBe(ruleId);
  });
});

describe("@plainly/rules BP pair severity, unit conversion, unsupported, overallUrgency", () => {
  it("takes higher severity across BP systolic and diastolic pairs", () => {
    // 118/92 -> stage 2 by diastolic
    const pair1 = classify(
      [
        { testCode: "BP_SYSTOLIC", value: 118, unit: "mmHg" },
        { testCode: "BP_DIASTOLIC", value: 92, unit: "mmHg" },
      ],
      {},
      ruleSet,
    );
    expect(pair1[0]?.band).toBe("SEE_DOCTOR");
    expect(pair1[0]?.ruleId).toBe("bp_dia_stage2");
    expect(pair1[1]?.band).toBe("SEE_DOCTOR");

    // 124/76 -> elevated WATCH by systolic
    const pair2 = classify(
      [
        { testCode: "BP_SYSTOLIC", value: 124, unit: "mmHg" },
        { testCode: "BP_DIASTOLIC", value: 76, unit: "mmHg" },
      ],
      {},
      ruleSet,
    );
    expect(pair2[0]?.band).toBe("WATCH");
    expect(pair2[0]?.ruleId).toBe("bp_sys_elevated");

    // 185/82 -> crisis URGENT by systolic
    const pair3 = classify(
      [
        { testCode: "BP_SYSTOLIC", value: 185, unit: "mmHg" },
        { testCode: "BP_DIASTOLIC", value: 82, unit: "mmHg" },
      ],
      {},
      ruleSet,
    );
    expect(pair3[0]?.band).toBe("URGENT");
    expect(pair3[0]?.ruleId).toBe("bp_sys_crisis");
  });

  it("handles unit conversions and deterministic repeatability", () => {
    const input = [
      { testCode: "FASTING_GLUCOSE", value: 7.0, unit: "mmol/L" }, // ~126.1 mg/dL
      { testCode: "HBA1C", value: 48, unit: "mmol/mol" }, // ~6.5%
    ];
    const r1 = classify(input, { ageYears: 45, sex: "male" }, ruleSet);
    const r2 = classify(input, { ageYears: 45, sex: "male" }, ruleSet);
    expect(r1).toEqual(r2);
    expect(r1[0]?.band).toBe("SEE_DOCTOR");
    expect(r1[1]?.band).toBe("SEE_DOCTOR");
  });

  it("returns UNSUPPORTED for unknown tests or incompatible units", () => {
    const res = classify(
      [
        { testCode: "SERUM_CREATININE", value: 1.0, unit: "mg/dL" },
        { testCode: "FASTING_GLUCOSE", value: 100, unit: "kg" },
        { testCode: "FASTING_GLUCOSE", value: Number.NaN, unit: "mg/dL" },
      ],
      {},
      ruleSet,
    );
    expect(res.map((r) => r.band)).toEqual(["UNSUPPORTED", "UNSUPPORTED", "UNSUPPORTED"]);
    expect(overallUrgency(res)).toBe("UNSUPPORTED");
    expect(overallUrgency([])).toBe("UNSUPPORTED");
  });

  it("computes overallUrgency as highest severity", () => {
    const res = classify(
      [
        { testCode: "FASTING_GLUCOSE", value: 90, unit: "mg/dL" }, // NORMAL
        { testCode: "HBA1C", value: 6.0, unit: "%" }, // WATCH
        { testCode: "BP_SYSTOLIC", value: 150, unit: "mmHg" }, // SEE_DOCTOR
      ],
      {},
      ruleSet,
    );
    expect(overallUrgency(res)).toBe("SEE_DOCTOR");
  });
});

describe("@plainly/rules no-gap, no-overlap property test", () => {
  it("maps every value to exactly one rule per supported test", () => {
    const ranges: Array<{ testCode: string; unit: string; values: number[] }> = [
      {
        testCode: "FASTING_GLUCOSE",
        unit: "mg/dL",
        values: Array.from({ length: 601 }, (_, i) => i * 0.5),
      },
      {
        testCode: "POSTPRANDIAL_GLUCOSE",
        unit: "mg/dL",
        values: Array.from({ length: 601 }, (_, i) => i * 0.5),
      },
      {
        testCode: "HBA1C",
        unit: "%",
        values: Array.from({ length: 201 }, (_, i) => Math.round(i * 0.1 * 10) / 10),
      },
      {
        testCode: "BP_SYSTOLIC",
        unit: "mmHg",
        values: Array.from({ length: 261 }, (_, i) => i + 40),
      },
      {
        testCode: "BP_DIASTOLIC",
        unit: "mmHg",
        values: Array.from({ length: 181 }, (_, i) => i + 20),
      },
    ];

    for (const { testCode, unit, values } of ranges) {
      const testRules = ruleSet.rules.filter((r) => r.testCode === testCode);
      for (const val of values) {
        const matchedCount = testRules.filter((r) => {
          const { min, minInclusive, max, maxInclusive } = r.condition;
          if (min !== undefined && (minInclusive ? val < min : val <= min)) return false;
          if (max !== undefined && (maxInclusive ? val > max : val >= max)) return false;
          return true;
        }).length;
        expect(matchedCount, `${testCode}=${val} matched ${matchedCount} rules`).toBe(1);

        const [classified] = classify([{ testCode, value: val, unit }], {}, ruleSet);
        expect(classified?.band).not.toBe("UNSUPPORTED");
      }
    }
  });
});

describe("@plainly/rules computeTrend", () => {
  it("returns INSUFFICIENT_DATA for fewer than 2 points", () => {
    expect(computeTrend([], "FASTING_GLUCOSE").direction).toBe("INSUFFICIENT_DATA");
    expect(
      computeTrend([{ value: 100, measuredAt: "2026-11-01T00:00:00Z" }], "FASTING_GLUCOSE")
        .direction,
    ).toBe("INSUFFICIENT_DATA");
  });

  it("detects UP, DOWN, and STABLE using per-test tolerances", () => {
    const up = computeTrend(
      [
        { value: 120, measuredAt: "2026-11-11T00:00:00Z" },
        { value: 100, measuredAt: "2026-11-01T00:00:00Z" },
      ],
      "FASTING_GLUCOSE",
    );
    expect(up.direction).toBe("UP");
    expect(up.delta).toBe(20);
    expect(up.windowDays).toBe(10);

    const down = computeTrend(
      [
        { value: 7.5, measuredAt: "2026-09-01T00:00:00Z" },
        { value: 6.8, measuredAt: "2026-12-01T00:00:00Z" },
      ],
      "HBA1C",
    );
    expect(down.direction).toBe("DOWN");
    expect(down.delta).toBe(-0.7);

    const stable = computeTrend(
      [
        { value: 120, measuredAt: "2026-11-01T00:00:00Z" },
        { value: 124, measuredAt: "2026-11-08T00:00:00Z" },
      ],
      "BP_SYSTOLIC",
    );
    expect(stable.direction).toBe("STABLE");
    expect(stable.tolerance).toBe(5);
  });
});
