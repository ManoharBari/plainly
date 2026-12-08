"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Home, FileText, Activity, User, ShieldCheck, LogOut, Mic } from "lucide-react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { FloatingVoiceWidget } from "./FloatingVoiceWidget";
import { LocationPromptModal } from "./LocationPromptModal";

interface AppShellProps {
  isAuthenticated: boolean;
  children: React.ReactNode;
}

export function AppShell({ isAuthenticated, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations();

  async function handleLogout(): Promise<void> {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  const navItems = [
    { href: "/", label: t("nav.home"), icon: Home },
    { href: "/reports", label: t("nav.reports"), icon: FileText },
    { href: "/symptoms", label: t("nav.symptoms"), icon: Activity },
    { href: "/voice", label: t("nav.voice"), icon: Mic },
    { href: "/profile", label: t("nav.profile"), icon: User },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Header */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-white/70 border-b border-sky-100/70">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            <img
              src="/logo.jpg"
              alt="Plainly"
              className="w-9 h-9 rounded-2xl object-cover shadow-sm"
            />
            <span className="font-bold text-lg tracking-tight text-slate-900">
              {t("app.name")}
            </span>
          </Link>

          {/* Desktop Navigation (centered in header, matching Plainly design) */}
          <nav aria-label="Desktop primary" className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                    active
                      ? "plainly-blue-glow text-white"
                      : "text-slate-600 hover:text-sky-600 hover:bg-white/70"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSwitcher />
            {isAuthenticated ? (
              <>
                <Link
                  href="/consent"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-slate-600 hover:text-sky-600 bg-white/80 border border-sky-100"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-sky-500" />
                  {t("nav.consent")}
                </Link>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium text-slate-600 hover:text-rose-600 bg-white/80 border border-slate-200 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t("nav.signOut")}</span>
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                className="px-4 py-1.5 rounded-full text-xs font-semibold text-white plainly-blue-glow"
              >
                {t("nav.signIn")}
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 pt-6 pb-32 md:pb-16">{children}</main>

      {/* Floating Voice Assistant Popup (Bottom-Right) */}
      <FloatingVoiceWidget isAuthenticated={isAuthenticated} />

      {/* Persistent Footer Disclaimer + Mobile Bottom Navigation */}
      <div className="fixed bottom-0 inset-x-0 z-30 pointer-events-none">
        <div className="max-w-lg mx-auto px-3 pb-3 flex flex-col items-center gap-2">
          <nav
            aria-label="Mobile primary"
            className="md:hidden pointer-events-auto w-full plainly-glass rounded-full px-1.5 py-1.5 flex items-center justify-around shadow-lg"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col sm:flex-row items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all ${
                    active
                      ? "plainly-blue-glow text-white"
                      : "text-slate-600 hover:text-sky-600"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <p className="pointer-events-auto text-[11px] text-center text-slate-500 bg-white/85 backdrop-blur-sm px-3 py-0.5 rounded-full border border-sky-100/70">
            {t("app.footerDisclaimer")}
          </p>
        </div>
      </div>

      <LocationPromptModal isAuthenticated={isAuthenticated} />
    </div>
  );
}
