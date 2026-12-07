"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

interface TrendPoint {
  date: string;
  value: number;
  unit: string;
}

const NORMAL_BANDS: Record<string, { min: number; max: number }> = {
  FASTING_GLUCOSE: { min: 70, max: 100 },
  POSTPRANDIAL_GLUCOSE: { min: 70, max: 140 },
  HBA1C: { min: 4.0, max: 5.7 },
  BP_SYSTOLIC: { min: 90, max: 120 },
  BP_DIASTOLIC: { min: 60, max: 80 },
  HEMOGLOBIN: { min: 12.0, max: 17.5 },
  WBC_COUNT: { min: 4000, max: 11000 },
  PLATELET_COUNT: { min: 150000, max: 450000 },
  RBC_COUNT: { min: 3.8, max: 5.9 },
  HEMATOCRIT: { min: 36, max: 50 },
  MCV: { min: 80, max: 100 },
};

function TestLineChart({
  testCode,
  label,
  points,
  normalRangeLabel,
}: {
  testCode: string;
  label: string;
  points: TrendPoint[];
  normalRangeLabel: string;
}) {
  const width = 360;
  const height = 160;
  const pad = 24;

  const normal = NORMAL_BANDS[testCode];
  const allVals = [
    ...points.map((p) => p.value),
    ...(normal ? [normal.min, normal.max] : []),
  ];
  const minVal = Math.min(...allVals) * 0.9;
  const maxVal = Math.max(...allVals) * 1.1 || 100;
  const span = maxVal - minVal || 1;

  const toY = (v: number): number =>
    height - pad - ((v - minVal) / span) * (height - pad * 2);
  const toX = (i: number): number =>
    points.length <= 1
      ? width / 2
      : pad + (i / (points.length - 1)) * (width - pad * 2);

  const pathD = points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${toX(idx).toFixed(1)} ${toY(p.value).toFixed(1)}`)
    .join(" ");

  return (
    <div className="plainly-glass rounded-3xl p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">{label}</h2>
        {normal && (
          <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
            {normalRangeLabel}: {normal.min}–{normal.max} {points[0]?.unit ?? ""}
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-40 overflow-visible">
        {normal && (
          <rect
            x={pad}
            y={toY(normal.max)}
            width={width - pad * 2}
            height={Math.max(2, toY(normal.min) - toY(normal.max))}
            fill="#10b981"
            fillOpacity={0.14}
            rx={4}
          />
        )}

        {points.length > 1 && (
          <path d={pathD} fill="none" stroke="#0084ff" strokeWidth={2.5} strokeLinecap="round" />
        )}

        {points.map((p, idx) => (
          <g key={`${p.date}-${idx}`}>
            <circle cx={toX(idx)} cy={toY(p.value)} r={4.5} fill="#0084ff" stroke="#fff" strokeWidth={1.5} />
            <text
              x={toX(idx)}
              y={toY(p.value) - 8}
              textAnchor="middle"
              fontSize="10"
              fill="#1e293b"
              fontWeight="600"
            >
              {p.value}
            </text>
            <text
              x={toX(idx)}
              y={height - 4}
              textAnchor="middle"
              fontSize="9"
              fill="#64748b"
            >
              {p.date.slice(5)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function TrendsClient() {
  const t = useTranslations("reports");
  const [series, setSeries] = useState<Record<string, TrendPoint[]>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/trends");
        if (res.ok) {
          const data = (await res.json()) as { series: Record<string, TrendPoint[]> };
          setSeries(data.series);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-500">...</div>;
  }

  const entries = Object.entries(series);

  return (
    <div className="max-w-3xl mx-auto py-4 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900">{t("trends.title")}</h1>
        <p className="text-xs sm:text-sm text-slate-600">{t("trends.subtitle")}</p>
      </div>

      {entries.length === 0 ? (
        <div className="plainly-glass rounded-3xl p-8 text-center text-sm text-slate-600">
          {t("trends.noData")}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {entries.map(([testCode, points]) => (
            <TestLineChart
              key={testCode}
              testCode={testCode}
              label={t(`tests.${testCode}`)}
              points={points}
              normalRangeLabel={t("trends.normalRange")}
            />
          ))}
        </div>
      )}
    </div>
  );
}
