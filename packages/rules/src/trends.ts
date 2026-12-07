export type TrendDirection = "UP" | "DOWN" | "STABLE" | "INSUFFICIENT_DATA";

export interface TrendPoint {
  value: number;
  measuredAt: string | Date;
}

export interface TrendResult {
  testCode: string;
  direction: TrendDirection;
  delta: number;
  windowDays: number;
  tolerance: number;
}

export const TREND_TOLERANCES: Record<string, number> = {
  FASTING_GLUCOSE: 5,
  POSTPRANDIAL_GLUCOSE: 5,
  RANDOM_GLUCOSE: 5,
  HBA1C: 0.2,
  BP_SYSTOLIC: 5,
  BP_DIASTOLIC: 5,
};

/**
 * Computes trend direction across historical values for a single testCode.
 * Requires at least 2 data points; otherwise returns INSUFFICIENT_DATA.
 */
export function computeTrend(history: TrendPoint[], testCode: string): TrendResult {
  const tolerance = TREND_TOLERANCES[testCode] ?? 0;

  if (history.length < 2) {
    return {
      testCode,
      direction: "INSUFFICIENT_DATA",
      delta: 0,
      windowDays: 0,
      tolerance,
    };
  }

  const sorted = [...history].sort(
    (a, b) => new Date(a.measuredAt).getTime() - new Date(b.measuredAt).getTime(),
  );

  const earliest = sorted[0]!;
  const latest = sorted[sorted.length - 1]!;

  const rawDelta = latest.value - earliest.value;
  const delta = Math.round(rawDelta * 100) / 100;
  const msDiff = Math.max(
    0,
    new Date(latest.measuredAt).getTime() - new Date(earliest.measuredAt).getTime(),
  );
  const windowDays = Math.round((msDiff / (1000 * 60 * 60 * 24)) * 10) / 10;

  let direction: TrendDirection = "STABLE";
  if (delta > tolerance) {
    direction = "UP";
  } else if (delta < -tolerance) {
    direction = "DOWN";
  }

  return {
    testCode,
    direction,
    delta,
    windowDays,
    tolerance,
  };
}
