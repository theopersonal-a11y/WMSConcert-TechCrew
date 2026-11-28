"use client";

import { useEffect, useState } from "react";
import { advance, back, reset } from "@/lib/cueLogic";
import { setShow, writeStatuses } from "@/lib/db";
import { SHOW_STATUSES, type Cue, type ShowState } from "@/lib/types";
import { STATUS_STYLE } from "../ui";

export default function ShowControls({
  cues,
  show,
  reload,
}: {
  cues: Cue[];
  show: ShowState | null;
  reload: () => Promise<void>;
}) {
  const [banner, setBanner] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBanner(show?.banner_message ?? "");
  }, [show?.banner_message]);

  const go = cues.find((c) => c.status === "go");
  const next = cues.find((c) => c.status === "standby");

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      alert((e as Error).message);
    }
    await reload();
    setBusy(false);
  };
  const doNext = () => act(() => writeStatuses(advance(cues)));
  const doPrev = () => act(() => writeStatuses(back(cues)));
  const doReset = () => confirm("Reset all cues to pending?") && act(() => writeStatuses(reset(cues)));

  // keyboard shortcuts (latest closure each render)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable) return;
      if (e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        (document.activeElement as HTMLElement)?.blur?.();
        if (!busy) doNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (!busy) doPrev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <section className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="mb-3 text-xl font-black">Live show controls</h2>
      <div className="mb-3 grid gap-2 text-center sm:grid-cols-2">
        <div className="rounded-xl border-2 border-green-500 p-2">
          <div className="text-xs font-bold tracking-widest text-muted">GO</div>
          <div className="text-xl font-black">{go?.title ?? "—"}</div>
        </div>
        <div className="rounded-xl border-2 border-dashed border-amber-400 p-2">
          <div className="text-xs font-bold tracking-widest text-muted">STANDBY</div>
          <div className="text-xl font-black">{next?.title ?? "—"}</div>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_2fr_1fr] gap-2">
        <button className="btn py-6 text-xl" disabled={busy} onClick={doPrev}>◀ PREV</button>
        <button className="btn bg-green-600 py-6 text-3xl font-black text-white" disabled={busy} onClick={doNext}>
          NEXT CUE ▶
        </button>
        <button className="btn py-6 text-xl text-red-400" disabled={busy} onClick={doReset}>RESET</button>
      </div>
      <p className="mt-1 text-xs text-muted">Shortcuts: Space / → next · ← previous</p>

      <div className="mt-4 flex flex-wrap gap-2">
        {SHOW_STATUSES.map((s) => (
          <button
            key={s}
            className={`rounded-lg px-4 py-2 text-sm font-black tracking-widest ${STATUS_STYLE[s]} ${show?.status === s ? "ring-4 ring-white" : "opacity-60"}`}
            onClick={() => act(() => setShow({ status: s }))}
          >
            {s}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => setShow({ banner_message: banner.trim() || null }));
        }}
      >
        <input className="input" placeholder="Broadcast banner message (e.g. HOLD — mic battery swap)" value={banner} onChange={(e) => setBanner(e.target.value)} />
        <button className="btn bg-amber-500 text-black">Broadcast</button>
        <button type="button" className="btn" onClick={() => { setBanner(""); act(() => setShow({ banner_message: null })); }}>
          Clear
        </button>
      </form>
    </section>
  );
}
