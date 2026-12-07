"use client";

import { useCallback, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { useConversation } from "@elevenlabs/react";
import { checkRedFlags } from "@plainly/rules";
import { Mic, MicOff, PhoneOff, PhoneCall, AlertOctagon, Send } from "lucide-react";

interface TranscriptEntry {
  role: "user" | "agent";
  text: string;
}

export function VoiceClient({ compact = false }: { compact?: boolean }) {
  const t = useTranslations("voice");
  const ts = useTranslations("symptoms");

  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [micMuted, setMicMuted] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emergency, setEmergency] = useState(false);
  const [textInput, setTextInput] = useState("");

  const conversation = useConversation({
    micMuted,
    onMessage: (msg) => {
      const role = msg.source === "user" ? "user" : "agent";
      setTranscript((prev) => [...prev, { role, text: msg.message }]);

      if (role === "user") {
        const rf = checkRedFlags(msg.message);
        if (rf.isEmergency) {
          setEmergency(true);
          void conversation.endSession();
        }
      }
    },
    onError: (err) => {
      setError(typeof err === "string" ? err : "Voice connection error");
    },
    clientTools: {
      get_latest_report_summary: async () => {
        const res = await fetch("/api/voice/context");
        if (!res.ok) return JSON.stringify({ error: "UNAVAILABLE" });
        const data = (await res.json()) as { latestReport: unknown };
        return JSON.stringify(data.latestReport ?? { message: "No analysed report found yet." });
      },
      check_symptom_safety: async (params: { symptom_text?: string }) => {
        const text = String(params?.symptom_text ?? "");
        const rf = checkRedFlags(text);
        if (rf.isEmergency) {
          setEmergency(true);
          void conversation.endSession();
          return "EMERGENCY: Tell the user to go to the nearest hospital or call 112 immediately and stop.";
        }
        const res = await fetch("/api/symptoms/triage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: text || "symptom check" }),
        });
        if (!res.ok) return JSON.stringify({ isEmergency: false });
        const data = (await res.json()) as { isEmergency: boolean };
        if (data.isEmergency) {
          setEmergency(true);
          void conversation.endSession();
          return "EMERGENCY: Tell the user to go to the nearest hospital or call 112 immediately and stop.";
        }
        return JSON.stringify({ isEmergency: false, guidance: "Proceed with informational support." });
      },
      get_safe_lifestyle_tips: async () => {
        const res = await fetch("/api/voice/context");
        if (!res.ok) return JSON.stringify({ tips: [] });
        const data = (await res.json()) as { safeLifestyleTips: unknown };
        return JSON.stringify({ tips: data.safeLifestyleTips });
      },
    },
  });

  const startVoiceSession = useCallback(async () => {
    setError(null);
    setConnecting(true);
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const res = await fetch("/api/voice/signed-url");
      const data = (await res.json()) as {
        signedUrl?: string;
        dynamicVariables?: Record<string, string | number | boolean>;
        error?: string;
      };
      if (!res.ok || !data.signedUrl) {
        setError(
          data.error === "ELEVENLABS_NOT_CONFIGURED"
            ? t("notConfigured")
            : t("connectionFailed"),
        );
        return;
      }

      await conversation.startSession({
        signedUrl: data.signedUrl,
        dynamicVariables: data.dynamicVariables,
      });
    } catch {
      setError(t("micOrConnectionError"));
    } finally {
      setConnecting(false);
    }
  }, [conversation, t]);

  function handleSendText(e: FormEvent): void {
    e.preventDefault();
    const trimmed = textInput.trim();
    if (!trimmed) return;
    const rf = checkRedFlags(trimmed);
    if (rf.isEmergency) {
      setEmergency(true);
      void conversation.endSession();
      return;
    }
    setTranscript((prev) => [...prev, { role: "user", text: trimmed }]);
    conversation.sendUserMessage(trimmed);
    setTextInput("");
  }

  if (emergency) {
    return (
      <div className="fixed inset-0 z-50 bg-rose-700 text-white flex flex-col items-center justify-center p-6 text-center space-y-6">
        <AlertOctagon className="w-20 h-20 text-white" />
        <h1 className="text-2xl sm:text-3xl font-extrabold max-w-lg leading-snug">
          {ts("emergencyTitle")}
        </h1>
        <p className="text-sm sm:text-base text-rose-100 max-w-md">{ts("emergencySubtitle")}</p>
        <a
          href="tel:112"
          className="inline-flex items-center gap-3 px-8 py-4 rounded-full bg-white text-rose-700 font-extrabold text-lg shadow-xl"
        >
          <PhoneCall className="w-6 h-6" />
          {ts("call112")}
        </a>
        <button
          type="button"
          onClick={() => {
            setEmergency(false);
            setTranscript([]);
          }}
          className="text-xs underline text-rose-100 hover:text-white cursor-pointer pt-4"
        >
          {ts("startOver")}
        </button>
      </div>
    );
  }

  const isConnected = conversation.status === "connected";

  return (
    <div className={compact ? "space-y-4" : "max-w-2xl mx-auto py-4 space-y-6"}>
      {!compact && (
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold text-slate-900">{t("title")}</h1>
          <p className="text-xs sm:text-sm text-slate-600">{t("subtitle")}</p>
        </div>
      )}

      {error && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700 text-center">
          {error}
        </div>
      )}

      {/* Glowing Plainly Voice Orb with Mascot */}
      <div
        className={`plainly-glass rounded-3xl flex flex-col items-center ${
          compact ? "p-5 gap-4" : "p-8 gap-6"
        }`}
      >
        <div className="relative flex items-center justify-center">
          <div
            className={`${compact ? "w-24 h-24" : "w-36 h-36"} rounded-full p-1.5 transition-all duration-500 flex items-center justify-center ${
              isConnected
                ? conversation.isSpeaking
                  ? "scale-110 shadow-[0_0_55px_rgba(0,132,255,0.65)]"
                  : "scale-100 shadow-[0_0_35px_rgba(0,132,255,0.45)] animate-pulse"
                : "scale-95 shadow-[0_0_24px_rgba(0,132,255,0.22)]"
            }`}
            style={{
              background:
                "radial-gradient(circle at 32% 30%, #e0f2fe 0%, #38bdf8 35%, #0084ff 75%, #1d4ed8 100%)",
            }}
          >
            <img
              src="/mascot.jpg"
              alt="Plainly Voice Companion"
              className="w-full h-full rounded-full object-cover border-2 border-white/90"
            />
          </div>
        </div>

        <p className="text-xs font-semibold text-slate-600">
          {isConnected
            ? conversation.isSpeaking
              ? t("statusSpeaking")
              : t("statusListening")
            : connecting
              ? t("statusConnecting")
              : t("statusReady")}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {!isConnected ? (
            <button
              type="button"
              disabled={connecting}
              onClick={() => void startVoiceSession()}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer disabled:opacity-60"
            >
              <Mic className="w-4 h-4" />
              {connecting ? t("statusConnecting") : t("startButton")}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setMicMuted((m) => !m)}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold border cursor-pointer ${
                  micMuted
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : "bg-white border-sky-100 text-slate-700"
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#0084ff]" />}
                {micMuted ? t("unmute") : t("mute")}
              </button>

              <button
                type="button"
                onClick={() => void conversation.endSession()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                {t("endButton")}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Transcript + Text Fallback Input */}
      {isConnected && (
        <form onSubmit={handleSendText} className="flex gap-2">
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={t("typePlaceholder")}
            className="flex-1 rounded-full border border-sky-100 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
          />
          <button
            type="submit"
            className="w-11 h-11 rounded-full plainly-blue-glow text-white flex items-center justify-center cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      )}

      {transcript.length > 0 && (
        <div className="plainly-glass rounded-3xl p-5 space-y-3 max-h-80 overflow-y-auto">
          {transcript.map((entry, idx) => (
            <div
              key={idx}
              className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs sm:text-sm ${
                  entry.role === "user"
                    ? "bg-[#0084ff] text-white"
                    : "bg-white border border-sky-100 text-slate-800"
                }`}
              >
                {entry.text}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
