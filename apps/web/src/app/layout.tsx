import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages } from "next-intl/server";
import { getSessionUserId } from "@/lib/auth/session";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Plainly — AI Health Companion",
  description:
    "Plain-language blood sugar & blood pressure explanations and safe symptom guidance in English, Hindi, and Marathi.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();
  const messages = await getMessages();
  const userId = await getSessionUserId();

  return (
    <html lang={locale}>
      <body className="font-sans antialiased">
        <NextIntlClientProvider messages={messages}>
          <AppShell isAuthenticated={Boolean(userId)}>{children}</AppShell>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
