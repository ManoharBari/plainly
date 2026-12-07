import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, PhoneCall, Sparkles, HeartPulse, Droplets } from "lucide-react";
import { getSessionUserId } from "@/lib/auth/session";

export default async function HomePage() {
  const t = await getTranslations("home");
  const userId = await getSessionUserId();

  return (
    <div className="space-y-8 py-4">
      {/* Hero Section */}
      <section className="text-center space-y-5 pt-4">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/mascot.jpg"
            alt="Plainly Mascot"
            className="w-24 h-24 rounded-full object-cover shadow-[0_12px_32px_rgba(0,132,255,0.22)] border-4 border-white"
          />
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full plainly-glass text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-100 text-sky-700 font-semibold">
              <Sparkles className="w-3 h-3" />
              {t("badge")}
            </span>
          </div>
        </div>

        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight text-slate-900">
          <span className="text-[#0084ff]">{t("heroTitleAccent")}</span>{" "}
          <span className="text-slate-700 font-semibold">{t("heroTitleRest")}</span>
        </h1>

        <p className="max-w-xl mx-auto text-sm sm:text-base text-slate-600 leading-relaxed">
          {t("heroSubtitle")}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {userId ? (
            <>
              <Link
                href="/profile"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-white plainly-blue-glow"
              >
                {t("ctaProfile")}
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/consent"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-slate-700 plainly-glass hover:bg-white"
              >
                {t("ctaConsent")}
              </Link>
            </>
          ) : (
            <Link
              href="/auth"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-sm font-semibold text-white plainly-blue-glow"
            >
              {t("ctaGetStarted")}
              <ArrowRight className="w-4 h-4" />
            </Link>
          )}
        </div>
      </section>

      {/* Floating Vitals Preview + Emergency Card (matching Plainly UI) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        <div className="plainly-glass rounded-3xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 flex items-center justify-center text-[#0084ff]">
              <Droplets className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">{t("sampleSugarLabel")}</p>
              <p className="text-xl font-bold text-slate-900">{t("sampleSugarValue")}</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700">
            {t("sampleSugarStatus")}
          </span>
        </div>

        <div className="plainly-glass rounded-3xl p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-sky-50 flex items-center justify-center text-[#0084ff]">
              <HeartPulse className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">{t("sampleBpLabel")}</p>
              <p className="text-xl font-bold text-slate-900">{t("sampleBpValue")}</p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-sky-50 text-sky-700">
            {t("sampleBpStatus")}
          </span>
        </div>
      </section>

      {/* Emergency Call Card */}
      <section className="plainly-glass rounded-3xl p-5 flex items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-slate-900">{t("emergencyTitle")}</h2>
          <p className="text-xs text-slate-600">{t("emergencySubtitle")}</p>
        </div>
        <a
          href="tel:108"
          aria-label="Call 108 Emergency"
          className="shrink-0 w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center hover:bg-slate-800 transition-colors"
        >
          <PhoneCall className="w-5 h-5" />
        </a>
      </section>
    </div>
  );
}
