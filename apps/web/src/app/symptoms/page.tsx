import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ShieldAlert } from "lucide-react";
import { getSessionUserId } from "@/lib/auth/session";
import { hasActiveConsent } from "@/lib/consent";
import { prisma } from "@plainly/db";
import { SymptomsClient } from "./SymptomsClient";

export default async function SymptomsPage() {
  const t = await getTranslations("gated");
  const tn = await getTranslations("nav");
  const userId = await getSessionUserId();

  if (!userId) {
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="plainly-glass rounded-3xl p-6 text-center space-y-4">
          <p className="text-sm text-slate-700">{t("signInRequired")}</p>
          <Link
            href="/auth"
            className="inline-flex items-center px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow"
          >
            {tn("signIn")}
          </Link>
        </div>
      </div>
    );
  }

  const [allowed, user] = await Promise.all([
    hasActiveConsent(userId, "symptom_assistant"),
    prisma.user.findUnique({
      where: { id: userId },
      select: { sex: true },
    }),
  ]);

  if (!allowed) {
    return (
      <div className="max-w-md mx-auto py-8">
        <div className="plainly-glass rounded-3xl p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">{t("consentRequiredTitle")}</h1>
          <p className="text-xs text-slate-600">{t("consentRequiredDesc")}</p>
          <Link
            href="/consent"
            className="inline-flex items-center px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow"
          >
            {t("goToConsent")}
          </Link>
        </div>
      </div>
    );
  }

  return <SymptomsClient showPregnancyQuestion={user?.sex !== "male"} />;
}
