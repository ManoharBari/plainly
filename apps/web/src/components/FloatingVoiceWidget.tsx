"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Mic, X } from "lucide-react";
import { VoiceClient } from "@/app/voice/VoiceClient";

export function FloatingVoiceWidget({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const t = useTranslations("voice");
  const tg = useTranslations("gated");
  const tn = useTranslations("nav");

  // Avoid duplicate widget on the dedicated /voice page
  if (pathname === "/voice") return null;

  return (
    <div className="fixed bottom-24 md:bottom-6 right-4 md:right-6 z-40 flex flex-col items-end gap-3">
      {open && (
        <div className="w-[calc(100vw-2rem)] sm:w-96 max-h-[78vh] overflow-y-auto plainly-glass rounded-3xl p-4 shadow-2xl border border-sky-200/80 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-100">
            <div className="flex items-center gap-2">
              <img
                src="/mascot.jpg"
                alt="Plainly"
                className="w-7 h-7 rounded-full object-cover border border-white shadow-xs"
              />
              <span className="text-sm font-bold text-slate-900">{t("title")}</span>
            </div>
            <button
              type="button"
              aria-label="Close voice assistant"
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-full bg-white/80 hover:bg-sky-50 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isAuthenticated ? (
            <VoiceClient compact />
          ) : (
            <div className="py-4 text-center space-y-3">
              <p className="text-xs text-slate-600">{tg("signInRequired")}</p>
              <Link
                href="/auth"
                onClick={() => setOpen(false)}
                className="inline-flex items-center px-5 py-2 rounded-full text-xs font-semibold text-white plainly-blue-glow"
              >
                {tn("signIn")}
              </Link>
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        aria-label={t("title")}
        onClick={() => setOpen((prev) => !prev)}
        className="relative w-14 h-14 rounded-full plainly-blue-glow p-1 shadow-xl hover:scale-105 transition-transform cursor-pointer flex items-center justify-center"
      >
        <img
          src="/mascot.jpg"
          alt="Plainly Voice Assistant"
          className="w-full h-full rounded-full object-cover border-2 border-white"
        />
        <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center border-2 border-white shadow-xs">
          {open ? <X className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
        </span>
      </button>
    </div>
  );
}
