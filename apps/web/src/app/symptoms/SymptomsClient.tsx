"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Mic,
  MicOff,
  Send,
  PhoneCall,
  AlertOctagon,
  ShieldAlert,
  CheckCircle2,
  Stethoscope,
  MapPin,
} from "lucide-react";
import {
  LOCATION_UPDATED_EVENT,
  readStoredLocation,
  type StoredUserLocation,
} from "@/lib/location";
import { OPEN_LOCATION_MODAL_EVENT } from "@/components/LocationPromptModal";

interface SymptomComposerResult {
  summary: string;
  remedies: Array<{ slug: string; text: string }>;
  seeDoctorIf: string[];
  disclaimer: string;
}

interface RelatedDoctor {
  id: string;
  specialty: string;
  roleTitle: string;
  consultationNote: string;
  clinicName?: string;
  area?: string;
  city?: string;
  distanceKm?: number;
  teleconsultSupported: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

export function SymptomsClient({
  showPregnancyQuestion = true,
}: {
  showPregnancyQuestion?: boolean;
}) {
  const t = useTranslations("symptoms");
  const locale = useLocale();

  const [step, setStep] = useState<"describe" | "emergency" | "intake" | "result">("describe");
  const [symptomText, setSymptomText] = useState("");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);

  // Structured intake state
  const [durationDays, setDurationDays] = useState(1);
  const [severity, setSeverity] = useState(3);
  const [hasFever, setHasFever] = useState(false);
  const [pregnant, setPregnant] = useState(false);
  const [recentReadingNote, setRecentReadingNote] = useState("");

  // Result state
  const [demoBanner, setDemoBanner] = useState(false);
  const [contextMatched, setContextMatched] = useState(false);
  const [relatedDoctors, setRelatedDoctors] = useState<RelatedDoctor[]>([]);
  const [result, setResult] = useState<SymptomComposerResult | null>(null);
  const [userLocation, setUserLocation] = useState<StoredUserLocation | null>(null);

  useEffect(() => {
    setUserLocation(readStoredLocation());
    const onUpdated = () => setUserLocation(readStoredLocation());
    window.addEventListener(LOCATION_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(LOCATION_UPDATED_EVENT, onUpdated);
  }, []);

  function startVoiceInput(): void {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = locale === "hi" ? "hi-IN" : locale === "mr" ? "mr-IN" : "en-IN";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      if (transcript) {
        setSymptomText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function handleTriageSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    if (!symptomText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/symptoms/triage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: symptomText }),
      });
      if (res.ok) {
        const data = (await res.json()) as { isEmergency: boolean };
        if (data.isEmergency) {
          setStep("emergency");
          return;
        }
        setStep("intake");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleIntakeSubmit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/symptoms/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          symptomText,
          durationDays,
          severity,
          hasFever,
          pregnant,
          recentReadingNote: recentReadingNote || undefined,
          location: userLocation ?? undefined,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          isEmergency: boolean;
          demoMode: boolean;
          hasPendingReviewContent: boolean;
          contextSummary?: { usedProfileContext: boolean; abnormalTestsCount: number };
          relatedDoctors?: RelatedDoctor[];
          result: SymptomComposerResult | null;
        };
        if (data.isEmergency) {
          setStep("emergency");
          return;
        }
        setDemoBanner(data.demoMode && data.hasPendingReviewContent);
        setContextMatched(
          Boolean(
            data.contextSummary?.usedProfileContext ||
              (data.contextSummary?.abnormalTestsCount ?? 0) > 0,
          ),
        );
        setRelatedDoctors(data.relatedDoctors ?? []);
        setResult(data.result);
        setStep("result");
      }
    } finally {
      setBusy(false);
    }
  }

  function resetAll(): void {
    setStep("describe");
    setSymptomText("");
    setResult(null);
    setDemoBanner(false);
  }

  // Full-screen high-contrast emergency UX
  if (step === "emergency") {
    return (
      <div className="fixed inset-0 z-50 bg-rose-700 text-white flex flex-col items-center justify-center p-6 text-center space-y-6">
        <AlertOctagon className="w-20 h-20 text-white" />
        <h1 className="text-2xl sm:text-3xl font-extrabold max-w-lg leading-snug">
          {t("emergencyTitle")}
        </h1>
        <p className="text-sm sm:text-base text-rose-100 max-w-md">{t("emergencySubtitle")}</p>
        <a
          href="tel:112"
          className="inline-flex items-center gap-3 px-8 py-4 rounded-full bg-white text-rose-700 font-extrabold text-lg shadow-xl"
        >
          <PhoneCall className="w-6 h-6" />
          {t("call112")}
        </a>
        <button
          type="button"
          onClick={resetAll}
          className="text-xs underline text-rose-100 hover:text-white cursor-pointer pt-4"
        >
          {t("startOver")}
        </button>
      </div>
    );
  }

  if (step === "result" && result) {
    return (
      <div className="max-w-2xl mx-auto py-4 space-y-5">
        {demoBanner && (
          <div className="rounded-2xl bg-amber-100 border border-amber-300 px-4 py-3 text-xs font-bold text-amber-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            {t("demoBanner")}
          </div>
        )}

        <div className="plainly-glass rounded-3xl p-6 space-y-3">
          <div className="flex items-start gap-3">
            <img
              src="/mascot.jpg"
              alt="Plainly Mascot"
              className="w-10 h-10 rounded-full object-cover shrink-0 border-2 border-white shadow-xs"
            />
            <div className="space-y-1.5">
              <p className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                {result.summary}
              </p>
              {contextMatched && (
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-sky-50 text-[#0084ff] text-[11px] font-semibold">
                  {t("contextMatched")}
                </span>
              )}
            </div>
          </div>
        </div>

        {result.remedies.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-slate-900">{t("remediesTitle")}</h2>
            {result.remedies.map((rem) => (
              <div
                key={rem.slug}
                className="plainly-glass rounded-3xl p-4 flex items-start gap-3"
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-slate-700">{rem.text}</p>
              </div>
            ))}
          </div>
        )}

        {relatedDoctors.length > 0 && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">{t("doctorsTitle")}</h2>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event(OPEN_LOCATION_MODAL_EVENT))}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0084ff] hover:underline cursor-pointer"
              >
                <MapPin className="w-3 h-3" />
                <span>
                  {userLocation?.city
                    ? t("nearCity", { city: userLocation.city })
                    : userLocation?.lat !== undefined
                      ? t("nearGps")
                      : t("setLocationForNearest")}
                </span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500">{t("doctorsDisclaimer")}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {relatedDoctors.map((doc, idx) => (
                <div
                  key={doc.id}
                  className="plainly-glass rounded-3xl p-4 space-y-2 border border-sky-100"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-2xl bg-sky-50 text-[#0084ff] flex items-center justify-center shrink-0">
                        <Stethoscope className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{doc.specialty}</p>
                        <p className="text-[11px] text-slate-500">{doc.roleTitle}</p>
                      </div>
                    </div>
                    {idx === 0 && doc.distanceKm !== undefined && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[10px] font-bold shrink-0">
                        {t("nearestBadge")}
                      </span>
                    )}
                  </div>
                  {(doc.clinicName || doc.city) && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span>
                        {[doc.clinicName, doc.area, doc.city].filter(Boolean).join(", ")}
                        {doc.distanceKm !== undefined ? ` • ${doc.distanceKm} km` : ""}
                      </span>
                    </div>
                  )}
                  <p className="text-xs text-slate-600 leading-relaxed">{doc.consultationNote}</p>
                  {doc.teleconsultSupported && (
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                      {t("teleconsultAvailable")}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-3xl bg-amber-50/90 border border-amber-200 p-5 space-y-2">
          <h2 className="text-sm font-bold text-amber-900">{t("seeDoctorIfTitle")}</h2>
          <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-amber-900">
            {result.seeDoctorIf.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-center text-slate-500">{result.disclaimer}</p>

        <div className="text-center">
          <button
            type="button"
            onClick={resetAll}
            className="px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer"
          >
            {t("startOver")}
          </button>
        </div>
      </div>
    );
  }

  if (step === "intake") {
    return (
      <form
        onSubmit={(e) => void handleIntakeSubmit(e)}
        className="max-w-xl mx-auto py-4 plainly-glass rounded-3xl p-6 space-y-5"
      >
        <h1 className="text-xl font-bold text-slate-900">{t("intakeTitle")}</h1>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">{t("durationLabel")}</label>
          <input
            type="number"
            min={0}
            max={365}
            value={durationDays}
            onChange={(e) => setDurationDays(Number(e.target.value))}
            className="w-full rounded-2xl border border-sky-100 bg-white px-4 py-3 text-sm font-bold"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">
            {t("severityLabel")}: <span className="text-[#0084ff] font-bold">{severity}/10</span>
          </label>
          <input
            type="range"
            min={1}
            max={10}
            value={severity}
            onChange={(e) => setSeverity(Number(e.target.value))}
            className="w-full accent-[#0084ff]"
          />
        </div>

        <div className={`grid ${showPregnancyQuestion ? "grid-cols-2" : "grid-cols-1"} gap-3`}>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-700">{t("feverLabel")}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setHasFever(true)}
                className={`flex-1 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer ${
                  hasFever ? "plainly-blue-glow text-white" : "bg-white border border-sky-100"
                }`}
              >
                {t("yes")}
              </button>
              <button
                type="button"
                onClick={() => setHasFever(false)}
                className={`flex-1 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer ${
                  !hasFever ? "plainly-blue-glow text-white" : "bg-white border border-sky-100"
                }`}
              >
                {t("no")}
              </button>
            </div>
          </div>

          {showPregnancyQuestion && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">{t("pregnantLabel")}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPregnant(true)}
                  className={`flex-1 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer ${
                    pregnant ? "plainly-blue-glow text-white" : "bg-white border border-sky-100"
                  }`}
                >
                  {t("yes")}
                </button>
                <button
                  type="button"
                  onClick={() => setPregnant(false)}
                  className={`flex-1 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer ${
                    !pregnant ? "plainly-blue-glow text-white" : "bg-white border border-sky-100"
                  }`}
                >
                  {t("no")}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">{t("readingLabel")}</label>
          <input
            type="text"
            value={recentReadingNote}
            onChange={(e) => setRecentReadingNote(e.target.value)}
            placeholder="e.g. BP 124/80 or Sugar 115"
            className="w-full rounded-2xl border border-sky-100 bg-white px-4 py-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-3 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer disabled:opacity-60"
        >
          {busy ? t("checking") : t("submitIntake")}
        </button>
      </form>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-6 space-y-6">
      <div className="text-center space-y-2 flex flex-col items-center">
        <img
          src="/mascot.jpg"
          alt="Plainly Mascot"
          className="w-16 h-16 rounded-full object-cover shadow-md border-2 border-white"
        />
        <h1 className="text-2xl font-bold text-slate-900">{t("title")}</h1>
        <p className="text-xs sm:text-sm text-slate-600">{t("subtitle")}</p>
      </div>

      <form
        onSubmit={(e) => void handleTriageSubmit(e)}
        className="plainly-glass rounded-3xl p-6 space-y-4"
      >
        <textarea
          rows={4}
          required
          value={symptomText}
          onChange={(e) => setSymptomText(e.target.value)}
          placeholder={t("inputPlaceholder")}
          className="w-full rounded-2xl border border-sky-100 bg-white p-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
        />

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={startVoiceInput}
            className={`inline-flex items-center gap-2 px-5 py-3 rounded-full text-xs font-semibold border cursor-pointer ${
              listening
                ? "bg-rose-50 border-rose-200 text-rose-700"
                : "bg-white border-sky-100 text-slate-700"
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#0084ff]" />}
            {listening ? t("voiceStop") : t("voiceStart")}
          </button>

          <button
            type="submit"
            disabled={busy || !symptomText.trim()}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {busy ? t("checking") : t("send")}
          </button>
        </div>
      </form>
    </div>
  );
}
