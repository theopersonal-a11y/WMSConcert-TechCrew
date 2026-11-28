import type { Cue, CueStatus, Role } from "./types";

export interface StatusChange {
  id: string;
  status: CueStatus;
}

export const sortCues = (cues: Cue[]) => [...cues].sort((a, b) => a.position - b.position);

/**
 * Put the "playhead" on cues[target]: earlier cues -> done, target -> go,
 * next non-skipped cue -> standby, the rest -> pending. Skipped cues stay skipped
 * (except the target itself). target >= length means "show finished".
 */
export function pointerAt(cues: Cue[], target: number): StatusChange[] {
  const next = cues.findIndex((c, i) => i > target && c.status !== "skipped");
  const changes: StatusChange[] = [];
  cues.forEach((c, i) => {
    let s: CueStatus;
    if (i === target) s = "go";
    else if (c.status === "skipped") return;
    else if (i < target) s = "done";
    else s = i === next ? "standby" : "pending";
    if (s !== c.status) changes.push({ id: c.id, status: s });
  });
  return changes;
}

export function advance(cues: Cue[]): StatusChange[] {
  const gi = cues.findIndex((c) => c.status === "go");
  let target: number;
  if (gi >= 0) {
    target = cues.findIndex((c, i) => i > gi && c.status !== "skipped");
    if (target < 0) target = cues.length;
  } else {
    target = cues.findIndex((c) => c.status === "standby");
    if (target < 0) target = cues.findIndex((c) => c.status === "pending");
    if (target < 0) return [];
  }
  return pointerAt(cues, target);
}

export function back(cues: Cue[]): StatusChange[] {
  let ref = cues.findIndex((c) => c.status === "go");
  if (ref < 0) ref = cues.findIndex((c) => c.status === "standby");
  if (ref < 0) ref = cues.length;
  let prev = -1;
  for (let i = ref - 1; i >= 0; i--) {
    if (cues[i].status !== "skipped") {
      prev = i;
      break;
    }
  }
  return prev < 0 ? reset(cues) : pointerAt(cues, prev);
}

export function reset(cues: Cue[]): StatusChange[] {
  const first = cues.findIndex((c) => c.status !== "skipped");
  const out: StatusChange[] = [];
  cues.forEach((c, i) => {
    const s: CueStatus = i === first ? "standby" : "pending";
    if (s !== c.status) out.push({ id: c.id, status: s });
  });
  return out;
}

export function jumpTo(cues: Cue[], id: string): StatusChange[] {
  const i = cues.findIndex((c) => c.id === id);
  return i < 0 ? [] : pointerAt(cues, i);
}

// ---- colours ----
const NAMED: Record<string, string> = {
  green: "#22C55E",
  red: "#EF4444",
  yellow: "#FACC15",
  blue: "#7DD3FC",
  orange: "#FDBA74",
};
export const COLOR_NAMES = Object.keys(NAMED);

export function cueColor(cue: Cue, roles: Role[]): string {
  if (cue.color) return NAMED[cue.color] ?? cue.color;
  const t = cue.title.toLowerCase();
  if (/start rec/.test(t)) return NAMED.green;
  if (/stop rec/.test(t)) return NAMED.red;
  if (/blue mic/.test(t)) return NAMED.blue;
  if (/\bmic\b/.test(t)) return NAMED.yellow;
  const slug = cue.role_slugs.find((s) => s !== "all");
  const role = roles.find((r) => r.slug === slug);
  if (role) return role.color;
  return "#E5E7EB";
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
