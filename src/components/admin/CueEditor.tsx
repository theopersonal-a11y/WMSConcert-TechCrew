"use client";

import { useState } from "react";
import { COLOR_NAMES, cueColor } from "@/lib/cueLogic";
import { deleteCues, insertCues, moveCue, setCueStatus, updateCue } from "@/lib/db";
import { CUE_STATUSES, type Cue, type CueKind, type CueStatus, type Role } from "@/lib/types";

const STATUS_BTN: Record<CueStatus, string> = {
  pending: "bg-slate-600",
  standby: "bg-amber-500 text-black",
  go: "bg-green-500 text-black",
  done: "bg-zinc-700",
  skipped: "bg-red-900",
};

interface Draft {
  title: string;
  kind: CueKind;
  role_slugs: string[];
  color: string;
  note: string;
}
const blank: Draft = { title: "", kind: "cue", role_slugs: [], color: "", note: "" };

function CueForm({
  initial,
  roles,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: Draft;
  roles: Role[];
  submitLabel: string;
  onSubmit: (d: Draft) => Promise<void>;
  onCancel?: () => void;
}) {
  const [d, setD] = useState(initial);
  const toggle = (slug: string) =>
    setD((x) => ({
      ...x,
      role_slugs: x.role_slugs.includes(slug) ? x.role_slugs.filter((s) => s !== slug) : [...x.role_slugs, slug],
    }));
  return (
    <form
      className="grid gap-2 rounded-xl border border-line bg-bg p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!d.title.trim()) return;
        await onSubmit({ ...d, title: d.title.trim() });
        if (!onCancel) setD(blank);
      }}
    >
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <input className="input" placeholder="Cue title" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        <select className="input" value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as CueKind })}>
          <option value="cue">Cue</option>
          <option value="song">Song (bold)</option>
          <option value="mc">MC (italic)</option>
        </select>
        <select className="input" value={COLOR_NAMES.includes(d.color) ? d.color : d.color ? "custom" : ""} onChange={(e) => setD({ ...d, color: e.target.value === "custom" ? "#ffffff" : e.target.value })}>
          <option value="">Auto colour</option>
          {COLOR_NAMES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
          <option value="custom">custom…</option>
        </select>
      </div>
      {d.color && !COLOR_NAMES.includes(d.color) && (
        <input type="color" value={d.color} onChange={(e) => setD({ ...d, color: e.target.value })} className="h-9 w-20" />
      )}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={d.role_slugs.includes("all")} onChange={() => toggle("all")} /> all (landmark)
        </label>
        {roles.map((r) => (
          <label key={r.id} className="flex items-center gap-1" style={{ color: r.color }}>
            <input type="checkbox" checked={d.role_slugs.includes(r.slug)} onChange={() => toggle(r.slug)} /> {r.name}
          </label>
        ))}
      </div>
      <input className="input" placeholder="Note (optional, admin only)" value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} />
      <div className="flex gap-2">
        <button className="btn bg-sky-600 text-white">{submitLabel}</button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>Cancel</button>
        )}
      </div>
    </form>
  );
}

export default function CueEditor({ cues, roles, reload }: { cues: Cue[]; roles: Role[]; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      alert((e as Error).message);
    }
    await reload();
  };

  return (
    <section className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="mb-3 text-xl font-black">Cues</h2>
      <div className="grid gap-2">
        {cues.map((c, i) => (
          <div key={c.id}>
            {editing === c.id ? (
              <CueForm
                initial={{ title: c.title, kind: c.kind, role_slugs: c.role_slugs, color: c.color ?? "", note: c.note ?? "" }}
                roles={roles}
                submitLabel="Save"
                onCancel={() => setEditing(null)}
                onSubmit={async (d) => {
                  await run(() => updateCue(c.id, { ...d, color: d.color || null, note: d.note || null }));
                  setEditing(null);
                }}
              />
            ) : (
              <div
                className={`flex flex-wrap items-center gap-2 rounded-xl border-2 p-2 ${
                  c.status === "go" ? "border-green-500" : c.status === "standby" ? "border-amber-400" : "border-line"
                }`}
              >
                <span className="w-6 text-right text-xs text-muted">{i + 1}</span>
                <span className="h-4 w-4 shrink-0 rounded-full" style={{ background: cueColor(c, roles) }} />
                <div className="min-w-[10rem] flex-1">
                  <div className={`${c.kind === "song" ? "font-black" : c.kind === "mc" ? "italic" : "font-semibold"} ${c.status === "skipped" ? "line-through" : ""} ${c.status === "done" ? "opacity-50" : ""}`}>
                    {c.title}
                  </div>
                  <div className="text-xs text-muted">
                    {c.role_slugs.join(", ") || "no role"}
                    {c.note ? ` · ${c.note}` : ""}
                  </div>
                </div>
                <div className="flex gap-1">
                  {CUE_STATUSES.map((s) => (
                    <button
                      key={s}
                      className={`rounded-md px-2 py-1 text-xs font-bold uppercase ${c.status === s ? STATUS_BTN[s] + " ring-2 ring-white" : "bg-bg text-muted"}`}
                      onClick={() => run(() => setCueStatus(c.id, s))}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1">
                  <button className="btn px-2 py-1" disabled={i === 0} onClick={() => run(() => moveCue(c.id, -1))}>↑</button>
                  <button className="btn px-2 py-1" disabled={i === cues.length - 1} onClick={() => run(() => moveCue(c.id, 1))}>↓</button>
                  <button className="btn px-2 py-1" onClick={() => setEditing(c.id)}>Edit</button>
                  <button
                    className="btn px-2 py-1 text-red-400"
                    onClick={() => confirm(`Delete "${c.title}"?`) && run(() => deleteCues([c.id]))}
                  >
                    ✕
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {cues.length === 0 && <p className="text-muted">No cues yet.</p>}
      </div>
      <h3 className="mb-2 mt-4 font-bold">Add cue</h3>
      <CueForm
        initial={blank}
        roles={roles}
        submitLabel="Add cue"
        onSubmit={(d) =>
          run(() => insertCues([{ ...d, color: d.color || null, note: d.note || null }]))
        }
      />
    </section>
  );
}
