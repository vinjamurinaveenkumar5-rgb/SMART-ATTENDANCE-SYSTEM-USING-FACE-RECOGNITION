"use client";

import { useEffect, useState } from "react";
import { fetchJson } from "@/lib/fetcher";

type Health = {
  ok: boolean;
  database?: { connected: boolean; url: string; error?: string };
};

export function DbStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(true);

  const check = async () => {
    setChecking(true);
    try {
      const data = await fetchJson<Health>("/api/health");
      setHealth(data);
    } catch {
      setHealth({ ok: false, database: { connected: false, url: "unknown" } });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    check();
    const t = setInterval(check, 30000);
    return () => clearInterval(t);
  }, []);

  const ok = health?.ok === true;

  return (
    <button
      onClick={check}
      title={health?.database?.error ?? health?.database?.url ?? "Checking…"}
      className="mt-4 flex w-full items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2 text-left text-xs transition hover:bg-slate-800/70"
    >
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${
          checking ? "bg-slate-500" : ok ? "bg-emerald-400" : "bg-rose-400"
        }`}
      />
      <span className={ok ? "text-slate-400" : "text-rose-300"}>
        {checking
          ? "Checking database…"
          : ok
            ? "Database connected"
            : "Database offline — click to retry"}
      </span>
    </button>
  );
}
