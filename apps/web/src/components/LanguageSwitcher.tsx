"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import type { Language } from "@plainly/shared";

const LOCALE_OPTIONS: Array<{ code: Language; label: string }> = [
  { code: "en", label: "EN" },
  { code: "hi", label: "हिं" },
  { code: "mr", label: "मर" },
];

export function LanguageSwitcher() {
  const currentLocale = useLocale() as Language;
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  async function handleSelect(locale: Language): Promise<void> {
    if (locale === currentLocale) return;
    await fetch("/api/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale }),
    });
    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div
      className="inline-flex items-center rounded-full bg-white/80 p-1 border border-sky-100 shadow-xs"
      role="group"
      aria-label="Language switcher"
    >
      {LOCALE_OPTIONS.map((opt) => {
        const active = opt.code === currentLocale;
        return (
          <button
            key={opt.code}
            type="button"
            disabled={isPending}
            onClick={() => void handleSelect(opt.code)}
            className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-all cursor-pointer ${
              active
                ? "plainly-blue-glow text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
