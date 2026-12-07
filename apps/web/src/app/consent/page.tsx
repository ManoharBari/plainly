"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ShieldCheck, ArrowRight } from "lucide-react";
import type { ConsentPurpose } from "@plainly/shared";

interface ConsentItem {
  purpose: ConsentPurpose;
  granted: boolean;
}

export default function ConsentPage() {
  const t = useTranslations("consent");
  const tg = useTranslations("gated");

  const [consents, setConsents] = useState<ConsentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [updating, setUpdating] = useState<ConsentPurpose | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/consents");
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as { consents: ConsentItem[] };
          setConsents(data.consents);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function toggleConsent(purpose: ConsentPurpose, granted: boolean): Promise<void> {
    setUpdating(purpose);
    try {
      const res = await fetch("/api/consents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose, granted }),
      });
      if (res.ok) {
        const data = (await res.json()) as { consents: ConsentItem[] };
        setConsents(data.consents);
      }
    } finally {
      setUpdating(null);
    }
  }

  if (loading) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center text-sm text-slate-500">...</div>
    );
  }

  if (unauthorized) {
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="plainly-glass rounded-3xl p-6 text-center space-y-4">
          <p className="text-sm text-slate-700">{tg("signInRequired")}</p>
          <Link
            href="/auth"
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow"
          >
            {tg("goToConsent")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-6 space-y-6">
      <div className="text-center space-y-2">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-50 text-[#0084ff] flex items-center justify-center">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{t("title")}</h1>
        <p className="text-xs sm:text-sm text-slate-600">{t("subtitle")}</p>
      </div>

      <div className="space-y-3">
        {consents.map((item) => (
          <div
            key={item.purpose}
            className="plainly-glass rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  {t(`purposes.${item.purpose}.title`)}
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    item.granted
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {item.granted ? t("granted") : t("revoked")}
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {t(`purposes.${item.purpose}.description`)}
              </p>
            </div>

            <button
              type="button"
              disabled={updating === item.purpose}
              onClick={() => void toggleConsent(item.purpose, !item.granted)}
              className={`shrink-0 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer disabled:opacity-60 ${
                item.granted
                  ? "bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200"
                  : "plainly-blue-glow text-white"
              }`}
            >
              {item.granted ? t("withdrawAction") : t("grantAction")}
            </button>
          </div>
        ))}
      </div>

      <div className="flex justify-center pt-2">
        <Link
          href="/profile"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-white plainly-blue-glow"
        >
          {t("continueToProfile")}
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
