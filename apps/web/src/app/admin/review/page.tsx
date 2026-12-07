"use client";

import { useState, type FormEvent } from "react";

interface KnowledgeRow {
  id: string;
  slug: string;
  tags: string[];
  isHerbal: boolean;
  source: string;
  reviewer: string | null;
  reviewStatus: string;
}

interface AuditRow {
  id: string;
  userId: string;
  action: string;
  resource: string;
  timestamp: string;
}

export default function AdminReviewPage() {
  const [adminKey, setAdminKey] = useState("");
  const [reviewerName, setReviewerName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<KnowledgeRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [ruleInfo, setRuleInfo] = useState<{
    version: string;
    reviewStatus: string;
    ruleCount: number;
  } | null>(null);

  async function loadConsole(e: FormEvent): Promise<void> {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/review", {
      headers: { "x-admin-key": adminKey },
    });
    if (!res.ok) {
      setError("Invalid admin key");
      return;
    }
    const data = (await res.json()) as {
      knowledgeItems: KnowledgeRow[];
      ruleSet: { version: string; reviewStatus: string; ruleCount: number };
      auditLogs: AuditRow[];
    };
    setItems(data.knowledgeItems);
    setRuleInfo(data.ruleSet);
    setAuditLogs(data.auditLogs);
    setLoaded(true);
  }

  async function updateStatus(id: string, reviewStatus: "approved" | "rejected"): Promise<void> {
    if (!reviewerName.trim()) {
      setError("Enter your reviewer name first.");
      return;
    }
    setError(null);
    const res = await fetch("/api/admin/review", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": adminKey,
      },
      body: JSON.stringify({ id, reviewStatus, reviewer: reviewerName }),
    });
    if (res.ok) {
      setItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, reviewStatus, reviewer: reviewerName } : item,
        ),
      );
    }
  }

  if (!loaded) {
    return (
      <form
        onSubmit={(e) => void loadConsole(e)}
        className="max-w-md mx-auto py-8 plainly-glass rounded-3xl p-6 space-y-4"
      >
        <h1 className="text-xl font-bold text-slate-900">Clinician Reviewer Console</h1>
        {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}
        <input
          type="password"
          required
          value={adminKey}
          onChange={(e) => setAdminKey(e.target.value)}
          placeholder="Admin Review Key"
          className="w-full rounded-2xl border border-sky-100 bg-white px-4 py-2.5 text-sm"
        />
        <button
          type="submit"
          className="w-full py-2.5 rounded-full text-sm font-semibold text-white plainly-blue-glow cursor-pointer"
        >
          Unlock Console
        </button>
      </form>
    );
  }

  return (
    <div className="max-w-4xl mx-auto py-4 space-y-6">
      <div className="plainly-glass rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reviewer Console</h1>
          {ruleInfo && (
            <p className="text-xs text-slate-600">
              Rules v{ruleInfo.version} ({ruleInfo.ruleCount} rules) — status:{" "}
              <span className="font-semibold">{ruleInfo.reviewStatus}</span>
            </p>
          )}
        </div>
        <input
          type="text"
          value={reviewerName}
          onChange={(e) => setReviewerName(e.target.value)}
          placeholder="Reviewer Name (e.g. Dr. Mehta)"
          className="rounded-2xl border border-sky-100 bg-white px-3.5 py-2 text-xs"
        />
      </div>

      {error && <p className="text-xs text-rose-600 font-semibold">{error}</p>}

      <section className="plainly-glass rounded-3xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Knowledge Items</h2>
        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white/90 border border-sky-100 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {item.slug}{" "}
                  <span className="text-xs font-semibold text-sky-700">[{item.reviewStatus}]</span>
                </p>
                <p className="text-xs text-slate-500">
                  {item.source} {item.reviewer ? `• Reviewed by ${item.reviewer}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void updateStatus(item.id, "approved")}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => void updateStatus(item.id, "rejected")}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 cursor-pointer"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="plainly-glass rounded-3xl p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Recent Audit Logs (No PII / No Values)</h2>
        <div className="space-y-1.5 text-xs text-slate-600">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex justify-between border-b border-sky-50 py-1">
              <span>
                <span className="font-semibold text-slate-800">{log.action}</span> ({log.resource})
              </span>
              <span>{log.timestamp.slice(0, 19)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
