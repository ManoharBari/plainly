"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabaseBrowser";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const supabase = getSupabaseBrowserClient();
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");

        if (code) {
          await supabase.auth.exchangeCodeForSession(code);
        }

        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) {
          setError("Could not complete Google sign-in. Please try again.");
          return;
        }

        const res = await fetch("/api/auth/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accessToken }),
        });

        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as {
            error?: string;
            detail?: string;
          } | null;
          const reason = errBody?.detail ?? errBody?.error;
          setError(
            reason
              ? `Could not establish Plainly session (${reason}).`
              : "Could not establish Plainly session.",
          );
          return;
        }

        router.push("/consent");
        router.refresh();
      } catch (err) {
        setError((err as Error).message);
      }
    })();
  }, [router]);

  return (
    <div className="max-w-md mx-auto py-16 text-center space-y-4">
      {error ? (
        <div className="plainly-glass rounded-3xl p-6 text-sm text-rose-700">{error}</div>
      ) : (
        <div className="plainly-glass rounded-3xl p-8 space-y-3">
          <Loader2 className="w-8 h-8 mx-auto text-[#0084ff] animate-spin" />
          <p className="text-sm font-medium text-slate-700">Completing sign-in...</p>
        </div>
      )}
    </div>
  );
}
