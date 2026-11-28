"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShow } from "@/lib/useShow";
import { cueColor } from "@/lib/cueLogic";
import type { Cue, Role } from "@/lib/types";
import { ConnectionBadge, SetupNotice, ShowBanner, ShowStatusBadge, ThemeToggle } from "./ui";

function useKiosk() {
  const [idle, setIdle] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 3000);
    };
    const key = (e: KeyboardEvent) => {
      wake();
      if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey) toggleFs();
    };
    const fs = () => setIsFs(Boolean(document.fullscreenElement));
    wake();
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", fs);
    };
  }, [toggleFs]);
  return { idle, isFs, toggleFs };
}

function titleClass(c: Cue) {
  return c.kind === "song" ? "font-black" : c.kind === "mc" ? "font-semibold italic" : "font-bold";
}

function CueRow({ cue, roles, showRoles, active }: { cue: Cue; roles: Role[]; showRoles: boolean; active: boolean }) {
  const color = cueColor(cue, roles);
  const s = cue.status;
  const chips = showRoles ? cue.role_slugs.filter((r) => r !== "all") : [];
  return (
    <div
      data-active={active ? "1" : undefined}
      className={`mx-auto my-2 w-full max-w-5xl rounded-2xl border-4 px-6 py-3 text-center transition-all ${
        s === "done" ? "opacity-25" : s === "skipped" ? "opacity-35" : ""
      } ${s === "go" ? "scale-[1.03]" : ""}`}
      style={{
        borderColor: s === "go" ? color : s === "standby" ? "#F59E0B" : "transparent",
        borderStyle: s === "standby" ? "dashed" : "solid",
        background: s === "go" ? color + "33" : "transparent",
      }}
    >
      <div
        className={`text-3xl leading-tight md:text-5xl ${titleClass(cue)} ${s === "skipped" ? "line-through" : ""}`}
        style={{ color }}
      >
        {cue.title}
      </div>
      {chips.length > 0 && (
        <div className="mt-1 flex justify-center gap-2 text-sm font-bold uppercase tracking-widest text-muted">
          {chips.map((slug) => (
            <span key={slug} style={{ color: roles.find((r) => r.slug === slug)?.color }}>
              {roles.find((r) => r.slug === slug)?.name ?? slug}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function BigCard({
  label,
  cue,
  roles,
  tone,
  pulse,
}: {
  label: string;
  cue?: Cue;
  roles: Role[];
  tone: "go" | "next" | "idle";
  pulse?: boolean;
}) {
  const color = cue ? cueColor(cue, roles) : "#64748B";
  return (
    <div
      className={`rounded-3xl border-4 px-6 py-4 text-center ${pulse ? "go-pulse" : ""}`}
      style={{
        borderColor: tone === "next" ? "#F59E0B" : color,
        background: tone === "go" ? color + "33" : "transparent",
        borderStyle: tone === "next" ? "dashed" : "solid",
      }}
    >
      <div className="text-sm font-black uppercase tracking-[0.4em] text-muted md:text-lg">{label}</div>
      <div
        className={`mt-1 text-4xl leading-tight md:text-7xl ${cue ? titleClass(cue) : "font-bold"}`}
        style={{ color: cue ? color : undefined }}
      >
        {cue ? cue.title : "—"}
      </div>
    </div>
  );
}

export default function Display({ roleSlug }: { roleSlug?: string }) {
  const { roles, cues, show, loaded, connected, error, configured } = useShow();
  const { idle, isFs, toggleFs } = useKiosk();
  const listRef = useRef<HTMLDivElement>(null);

  const role = roleSlug ? roles.find((r) => r.slug === roleSlug) : undefined;
  const visible = useMemo(
    () =>
      roleSlug ? cues.filter((c) => c.role_slugs.includes("all") || c.role_slugs.includes(roleSlug)) : cues,
    [cues, roleSlug]
  );
  const mine = (c: Cue) => (roleSlug ? c.role_slugs.includes(roleSlug) : true);

  const globalGo = cues.find((c) => c.status === "go");
  const globalNext =
    cues.find((c) => c.status === "standby") ??
    (globalGo ? cues.slice(cues.indexOf(globalGo) + 1).find((c) => c.status === "pending") : undefined);

  const myGo = roleSlug ? visible.find((c) => c.status === "go" && mine(c)) : undefined;
  const myStandby = roleSlug ? visible.find((c) => c.status === "standby" && mine(c)) : undefined;
  const myNext = roleSlug ? visible.find((c) => c.status === "pending" && mine(c)) : undefined;

  const activeId = (roleSlug ? (myGo ?? myStandby ?? visible.find((c) => c.status === "go")) : globalGo)?.id
    ?? visible.find((c) => c.status === "standby")?.id
    ?? visible.find((c) => c.status === "pending")?.id;

  useEffect(() => {
    const el = listRef.current?.querySelector('[data-active="1"]');
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [activeId, loaded]);

  if (!configured || error) return <SetupNotice error={error} />;

  const roleMissing = Boolean(roleSlug) && loaded && !role;
  const ring = myGo ? "ring-green-500" : myStandby ? "ring-amber-400" : "ring-transparent";

  return (
    <div
      className={`flex h-screen flex-col overflow-hidden ring-[14px] ring-inset ${ring} ${myGo ? "go-pulse" : ""} ${
        isFs && idle ? "cursor-none" : ""
      }`}
    >
      {/* top bar */}
      <div className="flex items-center justify-between gap-4 px-6 py-3">
        <div className="flex items-center gap-4">
          {show && <ShowStatusBadge status={show.status} className="text-xl md:text-3xl" />}
          {roleSlug && (
            <span className="text-2xl font-black uppercase tracking-widest md:text-4xl" style={{ color: role?.color }}>
              {role?.name ?? roleSlug}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-2 transition-opacity ${idle ? "opacity-0" : "opacity-100"}`}>
            <ThemeToggle />
            <button className="btn" onClick={toggleFs}>
              {isFs ? "Exit fullscreen" : "⛶ Fullscreen (F)"}
            </button>
          </div>
          <ConnectionBadge connected={connected} />
        </div>
      </div>

      <ShowBanner show={show} />

      {roleMissing ? (
        <div className="m-auto max-w-xl p-8 text-center">
          <h2 className="text-4xl font-black">Unknown role “{roleSlug}”</h2>
          <p className="mt-2 text-muted">
            Available: {roles.length ? roles.map((r) => r.slug).join(", ") : "none yet — create roles in /admin"}
          </p>
        </div>
      ) : !loaded ? (
        <div className="m-auto text-2xl font-bold text-muted">Loading…</div>
      ) : (
        <>
          {/* headline cards */}
          <div className="grid gap-3 px-6 py-3">
            {roleSlug ? (
              <>
                {myGo ? (
                  <BigCard label="▶ GO — YOUR CUE" cue={myGo} roles={roles} tone="go" pulse />
                ) : myStandby ? (
                  <BigCard label="⚠ STANDBY — YOU’RE UP NEXT" cue={myStandby} roles={roles} tone="next" />
                ) : (
                  <BigCard label="Your next cue" cue={myNext} roles={roles} tone="idle" />
                )}
                <div className="text-center text-xl text-muted md:text-2xl">
                  NOW: <span className="font-bold text-fg">{globalGo?.title ?? "—"}</span>
                </div>
              </>
            ) : (
              <div className="grid gap-3 md:grid-cols-[3fr_2fr]">
                <BigCard label="Current cue · GO" cue={globalGo} roles={roles} tone="go" />
                <BigCard label="Up next · Standby" cue={globalNext} roles={roles} tone="next" />
              </div>
            )}
          </div>

          {/* list */}
          <div ref={listRef} className="no-scrollbar flex-1 overflow-y-auto px-6 py-[20vh]">
            {visible.map((c) => (
              <CueRow key={c.id} cue={c} roles={roles} showRoles={!roleSlug} active={c.id === activeId} />
            ))}
            {visible.length === 0 && <p className="text-center text-2xl text-muted">No cues yet.</p>}
          </div>
        </>
      )}
    </div>
  );
}
