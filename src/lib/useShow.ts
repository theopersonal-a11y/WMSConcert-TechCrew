"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { configError, configured, supabase } from "./supabase";
import { sortCues } from "./cueLogic";
import type { Cue, Role, ShowState } from "./types";

export function useShow() {
  const [roles, setRoles] = useState<Role[]>([]);
  const [cues, setCues] = useState<Cue[]>([]);
  const [show, setShow] = useState<ShowState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(configError);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    if (!configured) return;
    const [r, c, s] = await Promise.all([
      supabase.from("roles").select("*").order("sort_order").order("created_at"),
      supabase.from("cues").select("*").order("position"),
      supabase.from("show_state").select("*").eq("id", 1).maybeSingle(),
    ]);
    const err = r.error || c.error || s.error;
    if (err) {
      setError(err.message);
      return;
    }
    setError(null);
    setRoles((r.data ?? []) as Role[]);
    setCues(sortCues((c.data ?? []) as Cue[]));
    setShow((s.data as ShowState) ?? null);
    setLoaded(true);
  }, []);

  const scheduleLoad = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(load, 80);
  }, [load]);

  useEffect(() => {
    if (!configured) return;
    load();
    const channel = supabase
      .channel("show-" + Math.random().toString(36).slice(2))
      .on("postgres_changes", { event: "*", schema: "public", table: "roles" }, scheduleLoad)
      .on("postgres_changes", { event: "*", schema: "public", table: "cues" }, scheduleLoad)
      .on("postgres_changes", { event: "*", schema: "public", table: "show_state" }, scheduleLoad)
      .subscribe((status) => {
        const ok = status === "SUBSCRIBED";
        setConnected(ok);
        if (ok) load(); // resync after (re)connect
      });
    // safety net in case a realtime event is missed
    const poll = setInterval(load, 15000);
    return () => {
      clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [load, scheduleLoad]);

  return { roles, cues, show, loaded, connected, error, configured, reload: load };
}
