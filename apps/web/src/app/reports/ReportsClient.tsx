"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Plus,
  Trash2,
  FileText,
  Loader2,
  TrendingUp,
  TrendingDown,
  Minus,
  Download,
  ChevronDown,
  ChevronUp,
  LineChart,
} from "lucide-react";
import type { ExplanationOutput, Language, ReportStatus, TestCode } from "@plainly/shared";

interface EditableRow {
  testCode: TestCode;
  rawName: string;
  value: string;
  unit: string;
  suspicious: boolean;
  lowConfidence: boolean;
}

interface AnalysisPayload {
  explanation: ExplanationOutput;
  classifications: Array<{
    testCode: string;
    value: number;
    unit: string;
    band: "NORMAL" | "WATCH" | "SEE_DOCTOR" | "URGENT" | "UNSUPPORTED";
    label: string;
  }>;
  trends: Array<{
    testCode: string;
    direction: "UP" | "DOWN" | "STABLE" | "INSUFFICIENT_DATA";
    delta: number;
    windowDays: number;
  }>;
}

interface ReportDetails {
  id: string;
  status: ReportStatus | "ANALYSED";
  mimeType: string | null;
  fileUrl: string | null;
  errorMessage: string | null;
  values: Array<{
    id: string;
    testCode: TestCode;
    rawName: string;
    value: number;
    unit: string;
    suspicious: boolean;
    lowConfidence: boolean;
  }>;
  analysis?: {
    overallBand: string;
    ruleSetVersion: string;
    modelVersion: string;
    promptVersion: string;
    language: Language;
    payloadJson: AnalysisPayload;
  } | null;
}

const TEST_CODES: TestCode[] = [
  "FASTING_GLUCOSE",
  "POSTPRANDIAL_GLUCOSE",
  "RANDOM_GLUCOSE",
  "HBA1C",
  "BP_SYSTOLIC",
  "BP_DIASTOLIC",
  "HEMOGLOBIN",
  "WBC_COUNT",
  "PLATELET_COUNT",
  "RBC_COUNT",
  "HEMATOCRIT",
  "MCV",
];

const DEFAULT_UNITS: Record<TestCode, string> = {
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

function bandStyle(band: string): {
  card: string;
  badge: string;
  Icon: typeof CheckCircle2;
} {
  if (band === "NORMAL") {
    return {
      card: "border-emerald-200 bg-emerald-50/60",
      badge: "bg-emerald-100 text-emerald-800",
      Icon: CheckCircle2,
    };
  }
  if (band === "WATCH") {
    return {
      card: "border-amber-200 bg-amber-50/70",
      badge: "bg-amber-100 text-amber-800",
      Icon: AlertTriangle,
    };
  }
  return {
    card: "border-rose-200 bg-rose-50/70",
    badge: "bg-rose-100 text-rose-800",
    Icon: AlertOctagon,
  };
}

export function ReportsClient() {
  const t = useTranslations("reports");

  const [mode, setMode] = useState<"upload" | "manual">("upload");
  const [reportId, setReportId] = useState<string | null>(null);
  const [report, setReport] = useState<ReportDetails | null>(null);
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [manualRows, setManualRows] = useState<EditableRow[]>([
    {
      testCode: "FASTING_GLUCOSE",
      rawName: "Fasting Glucose",
      value: "",
      unit: "mg/dL",
      suspicious: false,
      lowConfidence: false,
    },
    {
      testCode: "BP_SYSTOLIC",
      rawName: "BP Systolic",
      value: "",
      unit: "mmHg",
      suspicious: false,
      lowConfidence: false,
    },
    {
      testCode: "BP_DIASTOLIC",
      rawName: "BP Diastolic",
      value: "",
      unit: "mmHg",
      suspicious: false,
      lowConfidence: false,
    },
  ]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [activeExplanation, setActiveExplanation] = useState<ExplanationOutput | null>(null);
  const [resultLang, setResultLang] = useState<Language>("en");
  const [retranslating, setRetranslating] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Poll while UPLOADED, EXTRACTING, or CONFIRMED (waiting for worker to produce ANALYSED)
  useEffect(() => {
    if (!reportId) return;
    if (
      report &&
      report.status !== "UPLOADED" &&
      report.status !== "EXTRACTING" &&
      report.status !== "CONFIRMED"
    ) {
      return;
    }

    let cancelled = false;
    const poll = async (): Promise<void> => {
      const res = await fetch(`/api/reports/${reportId}`);
      if (!res.ok || cancelled) return;
      const data = (await res.json()) as { report: ReportDetails };
      if (cancelled) return;
      setReport(data.report);
      if (data.report.status === "NEEDS_CONFIRMATION") {
        setRows(
          data.report.values.map((v) => ({
            testCode: v.testCode,
            rawName: v.rawName,
            value: String(v.value),
            unit: v.unit,
            suspicious: v.suspicious,
            lowConfidence: v.lowConfidence,
          })),
        );
      }
      if (data.report.status === "ANALYSED" && data.report.analysis) {
        setActiveExplanation(data.report.analysis.payloadJson.explanation);
        setResultLang(data.report.analysis.language);
      }
    };

    void poll();
    const timer = setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [reportId, report]);

  async function handleFileSelected(file: File | undefined): Promise<void> {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/reports/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as { reportId?: string; error?: string };
      if (!res.ok || !data.reportId) {
        setError(data.error ?? "UPLOAD_FAILED");
        return;
      }
      setReport(null);
      setReportId(data.reportId);
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirm(): Promise<void> {
    if (!reportId) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        values: rows
          .filter((r) => Number(r.value) > 0)
          .map((r) => ({
            testCode: r.testCode,
            rawName: r.rawName,
            value: Number(r.value),
            unit: r.unit,
          })),
      };
      const res = await fetch(`/api/reports/${reportId}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setReport((prev) => (prev ? { ...prev, status: "CONFIRMED" } : prev));
      } else {
        setError("VALIDATION_ERROR");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSubmit(): Promise<void> {
    const validRows = manualRows.filter((r) => r.value.trim() !== "" && Number(r.value) > 0);
    if (validRows.length === 0) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/reports/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          values: validRows.map((r) => ({
            testCode: r.testCode,
            rawName: r.rawName,
            value: Number(r.value),
            unit: r.unit,
          })),
        }),
      });
      const data = (await res.json()) as { reportId?: string };
      if (res.ok && data.reportId) {
        setReportId(data.reportId);
        setReport({
          id: data.reportId,
          status: "CONFIRMED",
          mimeType: null,
          fileUrl: null,
          errorMessage: null,
          values: [],
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRetranslate(lang: Language): Promise<void> {
    if (!reportId || lang === resultLang) return;
    setRetranslating(true);
    try {
      const res = await fetch(`/api/reports/${reportId}/retranslate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: lang }),
      });
      if (res.ok) {
        const data = (await res.json()) as { explanation: ExplanationOutput; language: Language };
        setActiveExplanation(data.explanation);
        setResultLang(data.language);
      }
    } finally {
      setRetranslating(false);
    }
  }

  function resetFlow(): void {
    setReportId(null);
    setReport(null);
    setRows([]);
    setActiveExplanation(null);
    setError(null);
  }

  if (report?.status === "ANALYSED" && report.analysis && activeExplanation) {
    const payload = report.analysis.payloadJson;
    const expByCode = new Map(activeExplanation.perTest.map((p) => [p.testCode, p]));
    const trendByCode = new Map(payload.trends.map((tr) => [tr.testCode, tr]));

    return (
      <div className="max-w-3xl mx-auto py-4 space-y-5">
        {/* Header + Language Toggle + PDF Download */}
        <div className="plainly-glass rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-full bg-white p-1 border border-sky-100">
              {(["en", "hi", "mr"] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  disabled={retranslating}
                  onClick={() => void handleRetranslate(lang)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                    resultLang === lang ? "plainly-blue-glow text-white" : "text-slate-600"
                  }`}
                >
                  {lang === "en" ? "EN" : lang === "hi" ? "हिं" : "मर"}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/trends"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-white border border-sky-100 text-slate-700 hover:bg-sky-50"
              >
                <LineChart className="w-4 h-4 text-[#0084ff]" />
                {t("viewTrends")}
              </Link>
              <a
                href={`/api/reports/${report.id}/pdf`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white plainly-blue-glow"
              >
                <Download className="w-4 h-4" />
                {t("downloadPdf")}
              </a>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <img
              src="/mascot.jpg"
              alt="Plainly Mascot"
              className="w-11 h-11 rounded-full object-cover shrink-0 border-2 border-white shadow-xs"
            />
            <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
              {activeExplanation.summary}
            </p>
          </div>
        </div>

        {/* Traffic-Light Cards per Test */}
        <div className="space-y-3">
          {payload.classifications.map((item) => {
            const style = bandStyle(item.band);
            const Icon = style.Icon;
            const testExp = expByCode.get(item.testCode);
            const trend = trendByCode.get(item.testCode);
            const isOpen = Boolean(expandedCards[item.testCode]);

            return (
              <div
                key={item.testCode}
                className={`rounded-3xl border p-5 space-y-3 ${style.card}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${style.badge}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t(`bands.${item.band}`)}
                      </span>
                      {trend && trend.direction !== "INSUFFICIENT_DATA" && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-white/80 px-2 py-0.5 rounded-full">
                          {trend.direction === "UP" ? (
                            <TrendingUp className="w-3.5 h-3.5 text-amber-600" />
                          ) : trend.direction === "DOWN" ? (
                            <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Minus className="w-3.5 h-3.5 text-slate-500" />
                          )}
                          {trend.delta >= 0 ? `+${trend.delta}` : trend.delta}
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold text-slate-900">
                      {t(`tests.${item.testCode}`)}
                    </h2>
                  </div>

                  <p className="text-xl font-extrabold text-slate-900">
                    {item.value} <span className="text-xs font-semibold text-slate-500">{item.unit}</span>
                  </p>
                </div>

                {testExp && (
                  <>
                    <p className="text-xs sm:text-sm text-slate-700">{testExp.plainMeaning}</p>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCards((prev) => ({
                          ...prev,
                          [item.testCode]: !prev[item.testCode],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0084ff] cursor-pointer"
                    >
                      {t("whatThisMeans")}
                      {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    {isOpen && (
                      <div className="rounded-2xl bg-white/80 p-3 text-xs text-slate-700">
                        {testExp.whatToDo}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Questions to Ask Doctor */}
        <div className="plainly-glass rounded-3xl p-6 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">{t("questionsTitle")}</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-slate-700">
            {activeExplanation.questionsForDoctor.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </div>

        {/* Always-Visible Disclaimer + Add Another */}
        <div className="rounded-2xl bg-slate-100/80 px-4 py-3 text-xs text-slate-600 text-center">
          {activeExplanation.disclaimer}
        </div>

        <div className="text-center">
          <button
            type="button"
            onClick={resetFlow}
            className="px-6 py-2.5 rounded-full text-sm font-semibold text-slate-700 bg-white border border-sky-100 hover:bg-sky-50 cursor-pointer"
          >
            {t("uploadAnother")}
          </button>
        </div>
      </div>
    );
  }

  if (report?.status === "FAILED") {
    const isUnsupported = report.errorMessage === "NO_SUPPORTED_TESTS_FOUND";
    return (
      <div className="max-w-lg mx-auto py-8">
        <div className="plainly-glass rounded-3xl p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {isUnsupported ? t("unsupportedReportTitle") : t("failedTitle")}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {isUnsupported ? t("unsupportedReportDesc") : t("failedDesc")}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={resetFlow}
              className="px-5 py-2.5 rounded-full text-sm font-semibold text-slate-700 bg-white border border-sky-100 hover:bg-sky-50 cursor-pointer"
            >
              {t("uploadAnother")}
            </button>
            <button
              type="button"
              onClick={() => {
                resetFlow();
                setMode("manual");
              }}
              className="px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer"
            >
              {t("switchToManual")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (
    reportId &&
    (!report ||
      report.status === "UPLOADED" ||
      report.status === "EXTRACTING" ||
      report.status === "CONFIRMED")
  ) {
    const statusText =
      report?.status === "CONFIRMED"
        ? t("analyzing")
        : report?.status === "EXTRACTING"
          ? t("statusExtracting")
          : t("statusUploaded");
    return (
      <div className="max-w-lg mx-auto py-12">
        <div className="plainly-glass rounded-3xl p-8 text-center space-y-4">
          <Loader2 className="w-10 h-10 mx-auto text-[#0084ff] animate-spin" />
          <p className="text-sm font-semibold text-slate-800">{statusText}</p>
        </div>
      </div>
    );
  }

  if (report?.status === "NEEDS_CONFIRMATION") {
    return (
      <div className="max-w-4xl mx-auto py-4 space-y-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-slate-900">{t("confirmTitle")}</h1>
          <p className="text-xs sm:text-sm text-slate-600">{t("confirmSubtitle")}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="plainly-glass rounded-3xl p-4 flex flex-col items-center justify-center">
            {report.fileUrl && report.mimeType?.startsWith("image/") ? (
              <img
                src={report.fileUrl}
                alt="Uploaded lab report"
                className="max-h-80 rounded-2xl object-contain"
              />
            ) : (
              <div className="py-12 text-center space-y-2 text-slate-500">
                <FileText className="w-10 h-10 mx-auto text-[#0084ff]" />
                <p className="text-xs font-medium">PDF Report</p>
              </div>
            )}
          </div>

          <div className="md:col-span-2 plainly-glass rounded-3xl p-5 space-y-4">
            <div className="space-y-2.5">
              {rows.map((row, idx) => {
                const flagged = row.suspicious || row.lowConfidence;
                return (
                  <div
                    key={idx}
                    className={`rounded-2xl p-3 border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${
                      flagged
                        ? "bg-amber-50/80 border-amber-300"
                        : "bg-white/90 border-sky-100"
                    }`}
                  >
                    <select
                      value={row.testCode}
                      onChange={(e) => {
                        const code = e.target.value as TestCode;
                        setRows((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, testCode: code, unit: DEFAULT_UNITS[code] } : item,
                          ),
                        );
                      }}
                      className="sm:col-span-5 rounded-xl border border-sky-100 bg-white px-2.5 py-1.5 text-xs font-medium"
                    >
                      {TEST_CODES.map((code) => (
                        <option key={code} value={code}>
                          {t(`tests.${code}`)}
                        </option>
                      ))}
                    </select>

                    <input
                      type="number"
                      step="any"
                      value={row.value}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                        )
                      }
                      className="sm:col-span-3 rounded-xl border border-sky-100 bg-white px-2.5 py-1.5 text-xs font-bold"
                    />

                    <input
                      type="text"
                      value={row.unit}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, unit: e.target.value } : item)),
                        )
                      }
                      className="sm:col-span-3 rounded-xl border border-sky-100 bg-white px-2.5 py-1.5 text-xs"
                    />

                    <button
                      type="button"
                      onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="sm:col-span-1 text-slate-400 hover:text-rose-600 justify-self-end cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    {flagged && (
                      <div className="sm:col-span-12 text-[11px] font-semibold text-amber-800 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {row.suspicious ? t("suspiciousBadge") : t("lowConfidenceBadge")}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    {
                      testCode: "FASTING_GLUCOSE",
                      rawName: "Manual row",
                      value: "",
                      unit: "mg/dL",
                      suspicious: false,
                      lowConfidence: false,
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-sky-50 text-[#0084ff] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t("addRow")}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm()}
                className="px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer disabled:opacity-60"
              >
                {busy ? t("confirming") : t("confirmButton")}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-4 space-y-6">
      <div className="space-y-1 text-center">
        <h1 className="text-2xl font-bold text-slate-900">{t("title")}</h1>
        <p className="text-xs sm:text-sm text-slate-600">{t("subtitle")}</p>
      </div>

      <div className="flex justify-center">
        <div className="inline-flex rounded-full bg-white/80 p-1 border border-sky-100">
          <button
            type="button"
            onClick={() => setMode("upload")}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              mode === "upload" ? "plainly-blue-glow text-white" : "text-slate-600"
            }`}
          >
            {t("tabUpload")}
          </button>
          <button
            type="button"
            onClick={() => setMode("manual")}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
              mode === "manual" ? "plainly-blue-glow text-white" : "text-slate-600"
            }`}
          >
            {t("tabManual")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {mode === "upload" ? (
        <div className="plainly-glass rounded-3xl p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 text-[#0084ff] flex items-center justify-center">
            <Upload className="w-7 h-7" />
          </div>
          <p className="text-sm font-medium text-slate-700">{t("dropzoneTitle")}</p>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/jpeg,image/png"
            className="hidden"
            onChange={(e) => void handleFileSelected(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => void handleFileSelected(e.target.files?.[0])}
          />

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              {busy ? t("uploading") : t("chooseFile")}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-slate-700 bg-white border border-sky-100 cursor-pointer disabled:opacity-60"
            >
              <Camera className="w-4 h-4 text-[#0084ff]" />
              {t("takePhoto")}
            </button>
          </div>
        </div>
      ) : (
        <div className="plainly-glass rounded-3xl p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">{t("manualTitle")}</h2>
          <div className="space-y-2.5">
            {manualRows.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={row.testCode}
                  onChange={(e) => {
                    const code = e.target.value as TestCode;
                    setManualRows((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, testCode: code, rawName: code, unit: DEFAULT_UNITS[code] }
                          : item,
                      ),
                    );
                  }}
                  className="col-span-6 rounded-2xl border border-sky-100 bg-white px-3 py-2 text-xs font-medium"
                >
                  {TEST_CODES.map((code) => (
                    <option key={code} value={code}>
                      {t(`tests.${code}`)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  placeholder="Value"
                  value={row.value}
                  onChange={(e) =>
                    setManualRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item)),
                    )
                  }
                  className="col-span-3 rounded-2xl border border-sky-100 bg-white px-3 py-2 text-xs font-bold"
                />
                <span className="col-span-2 text-xs text-slate-500 text-center">{row.unit}</span>
                <button
                  type="button"
                  onClick={() => setManualRows((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() =>
                setManualRows((prev) => [
                  ...prev,
                  {
                    testCode: "HBA1C",
                    rawName: "HbA1c",
                    value: "",
                    unit: "%",
                    suspicious: false,
                    lowConfidence: false,
                  },
                ])
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-sky-50 text-[#0084ff] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t("addRow")}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleManualSubmit()}
              className="px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer disabled:opacity-60"
            >
              {t("manualSave")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
