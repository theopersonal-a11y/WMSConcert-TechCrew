"use client";

import { useEffect, useState } from "react";
import type { ShowState, ShowStatus } from "@/lib/types";

export const STATUS_STYLE: Record<ShowStatus, string> = {
  "PRE-SHOW": "bg-slate-500 text-white",
  LIVE: "bg-green-500 text-black",
  HOLD: "bg-red-600 text-white",
  INTERMISSION: "bg-sky-400 text-black",
  ENDED: "bg-zinc-700 text-white",
};

export function ShowStatusBadge({ status, className = "" }: { status: ShowStatus; className?: string }) {
  return (
    <span className={`rounded-xl px-4 py-1 font-black tracking-widest ${STATUS_STYLE[status]} ${className}`}>
      {status}
    </span>
  );
}

export function ShowBanner({ show }: { show: ShowState | null }) {
  if (!show) return null;
  const hold = show.status === "HOLD";
  const msg = show.banner_message?.trim() || (hold ? "HOLD" : "");
  if (!msg) return null;
  return (
    <div
      className={`w-full px-6 py-3 text-center text-3xl font-black uppercase tracking-wide md:text-5xl ${
        hold ? "go-pulse bg-red-600 text-white" : "bg-amber-400 text-black"
      }`}
    >
      {msg}
    </div>
  );
}

export function ConnectionBadge({ connected }: { connected: boolean }) {
  return (
    <span className="flex items-center gap-2 text-xs font-bold tracking-widest text-muted">
      <span className={`h-2.5 w-2.5 rounded-full ${connected ? "bg-green-500" : "go-pulse bg-amber-500"}`} />
      {connected ? "LIVE" : "RECONNECTING"}
    </span>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  return (
    <button
      className="btn"
      title="Toggle light/dark"
      onClick={() => {
        const next = !dark;
        setDark(next);
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("theme", next ? "dark" : "light");
        } catch {}
      }}
    >
      {dark ? "☀ Light" : "☾ Dark"}
    </button>
  );
}

export function SetupNotice({ error }: { error?: string | null }) {
  return (
    <div className="mx-auto max-w-xl p-8 text-center">
      <h2 className="mb-2 text-2xl font-black">{error ? "Can’t reach the show database" : "Supabase isn’t configured"}</h2>
      <p className="text-muted">
        {error ??
          "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (in .env.local, or in Vercel → Settings → Environment Variables) and run supabase/schema.sql."}
      </p>
    </div>
  );
}
