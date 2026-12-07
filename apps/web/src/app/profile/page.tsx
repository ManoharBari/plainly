"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Plus, X, Trash2, CheckCircle2 } from "lucide-react";
import type { ConsentPurpose, Language, Sex } from "@plainly/shared";

interface ConsentItem {
  purpose: ConsentPurpose;
  granted: boolean;
}

function ChipListInput({
  label,
  placeholder,
  items,
  onChange,
  addLabel,
  removeLabel,
}: {
  label: string;
  placeholder: string;
  items: string[];
  onChange: (next: string[]) => void;
  addLabel: string;
  removeLabel: string;
}) {
  const [draft, setDraft] = useState("");

  function handleAdd(): void {
    const trimmed = draft.trim();
    if (!trimmed || items.includes(trimmed)) return;
    onChange([...items, trimmed]);
    setDraft("");
  }

  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-700">{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-2xl border border-sky-100 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 px-4 py-2 rounded-2xl bg-sky-50 text-[#0084ff] text-xs font-semibold hover:bg-sky-100 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          {addLabel}
        </button>
      </div>
      {items.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {items.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-sky-100 text-xs font-medium text-slate-700"
            >
              {item}
              <button
                type="button"
                aria-label={`${removeLabel} ${item}`}
                onClick={() => onChange(items.filter((x) => x !== item))}
                className="text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const t = useTranslations("profile");
  const tc = useTranslations("consent");
  const tg = useTranslations("gated");
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);

  const [dob, setDob] = useState("");
  const [sex, setSex] = useState<Sex | "">("");
  const [language, setLanguage] = useState<Language>("en");
  const [conditions, setConditions] = useState<string[]>([]);
  const [medications, setMedications] = useState<string[]>([]);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [consents, setConsents] = useState<ConsentItem[]>([]);

  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch("/api/profile");
        if (res.status === 401) {
          setUnauthorized(true);
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as {
            user: { dob: string | null; sex: Sex | null; language: Language };
            profile: { conditions: string[]; medications: string[]; allergies: string[] };
            consents: ConsentItem[];
          };
          setDob(data.user.dob ?? "");
          setSex(data.user.sex ?? "");
          setLanguage(data.user.language);
          setConditions(data.profile.conditions);
          setMedications(data.profile.medications);
          setAllergies(data.profile.allergies);
          setConsents(data.consents);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleSave(e: FormEvent): Promise<void> {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dob: dob || null,
          sex: sex || null,
          language,
          conditions,
          medications,
          allergies,
        }),
      });
      if (res.ok) {
        setSavedBanner(true);
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleConsent(purpose: ConsentPurpose, granted: boolean): Promise<void> {
    const res = await fetch("/api/consents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ purpose, granted }),
    });
    if (res.ok) {
      const data = (await res.json()) as { consents: ConsentItem[] };
      setConsents(data.consents);
    }
  }

  async function handleDeleteAccount(): Promise<void> {
    setDeleting(true);
    try {
      const res = await fetch("/api/account", { method: "DELETE" });
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <div className="max-w-xl mx-auto py-12 text-center text-sm text-slate-500">...</div>;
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
            Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-4 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900">{t("title")}</h1>
        <p className="text-xs sm:text-sm text-slate-600">{t("subtitle")}</p>
      </div>

      {savedBanner && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {t("savedSuccess")}
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="plainly-glass rounded-3xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="dob" className="block text-xs font-semibold text-slate-700">
              {t("dobLabel")}
            </label>
            <input
              id="dob"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full rounded-2xl border border-sky-100 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sex" className="block text-xs font-semibold text-slate-700">
              {t("sexLabel")}
            </label>
            <select
              id="sex"
              value={sex}
              onChange={(e) => setSex(e.target.value as Sex | "")}
              className="w-full rounded-2xl border border-sky-100 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
            >
              <option value="">{t("sexOptions.unset")}</option>
              <option value="female">{t("sexOptions.female")}</option>
              <option value="male">{t("sexOptions.male")}</option>
              <option value="other">{t("sexOptions.other")}</option>
              <option value="prefer_not_to_say">{t("sexOptions.prefer_not_to_say")}</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="language" className="block text-xs font-semibold text-slate-700">
              {t("languageLabel")}
            </label>
            <select
              id="language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="w-full rounded-2xl border border-sky-100 bg-white px-3.5 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0084ff]"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="mr">मराठी (Marathi)</option>
            </select>
          </div>
        </div>

        <ChipListInput
          label={t("conditionsLabel")}
          placeholder={t("conditionsPlaceholder")}
          items={conditions}
          onChange={setConditions}
          addLabel={t("addItem")}
          removeLabel={t("removeItem")}
        />

        <ChipListInput
          label={t("medicationsLabel")}
          placeholder={t("medicationsPlaceholder")}
          items={medications}
          onChange={setMedications}
          addLabel={t("addItem")}
          removeLabel={t("removeItem")}
        />

        <ChipListInput
          label={t("allergiesLabel")}
          placeholder={t("allergiesPlaceholder")}
          items={allergies}
          onChange={setAllergies}
          addLabel={t("addItem")}
          removeLabel={t("removeItem")}
        />

        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto px-6 py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer disabled:opacity-60"
        >
          {saving ? t("saving") : t("saveProfile")}
        </button>
      </form>

      {/* Consent Controls */}
      <section className="plainly-glass rounded-3xl p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">{t("consentSectionTitle")}</h2>
        <div className="space-y-3">
          {consents.map((item) => (
            <div
              key={item.purpose}
              className="flex items-center justify-between gap-3 py-2 border-b border-sky-50 last:border-b-0"
            >
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  {tc(`purposes.${item.purpose}.title`)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {item.granted ? tc("granted") : tc("revoked")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void toggleConsent(item.purpose, !item.granted)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  item.granted
                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                    : "bg-sky-50 text-[#0084ff] border border-sky-200"
                }`}
              >
                {item.granted ? tc("withdrawAction") : tc("grantAction")}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Delete My Data */}
      <section className="rounded-3xl bg-rose-50/80 border border-rose-200 p-6 space-y-3">
        <h2 className="text-base font-bold text-rose-900">{t("dangerZoneTitle")}</h2>
        <p className="text-xs text-rose-700 leading-relaxed">{t("dangerZoneDesc")}</p>
        <button
          type="button"
          onClick={() => setShowDeleteModal(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          {t("deleteButton")}
        </button>
      </section>

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">{t("deleteConfirmTitle")}</h3>
            <p className="text-xs text-slate-600">{t("deleteConfirmDesc")}</p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowDeleteModal(false)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteAccount()}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer disabled:opacity-60"
              >
                {t("deleteConfirmAction")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
