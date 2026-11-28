import { CUE_STATUSES, SHOW_STATUSES, type Action, type CueKind, type NewCue } from "./types";

// The model's tool output is untrusted: nested fields sometimes arrive as JSON
// strings, a single object instead of an array, or with missing pieces.
// Everything here coerces to the exact shapes the app expects, or drops it.

function parse(v: unknown): unknown {
  if (typeof v === "string") {
    const s = v.trim();
    if ((s.startsWith("[") && s.endsWith("]")) || (s.startsWith("{") && s.endsWith("}"))) {
      try {
        return JSON.parse(s);
      } catch {}
    }
  }
  return v;
}
const obj = (v: unknown): Record<string, unknown> | null => {
  const p = parse(v);
  return p && typeof p === "object" && !Array.isArray(p) ? (p as Record<string, unknown>) : null;
};
const arr = (v: unknown): unknown[] => {
  const p = parse(v);
  if (Array.isArray(p)) return p;
  return p == null || p === "" ? [] : [p];
};
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : undefined;
const strs = (v: unknown): string[] =>
  arr(v)
    .map(str)
    .filter((s): s is string => Boolean(s));
const nullableStr = (v: unknown): string | null | undefined =>
  v === null ? null : v === undefined ? undefined : (str(v) ?? null);

const KINDS: CueKind[] = ["cue", "song", "mc"];

function cueFields(o: Record<string, unknown>): Partial<NewCue> {
  const out: Partial<NewCue> = {};
  const title = str(o.title);
  if (title) out.title = title;
  if (KINDS.includes(o.kind as CueKind)) out.kind = o.kind as CueKind;
  if (o.role_slugs !== undefined) out.role_slugs = strs(o.role_slugs).map((s) => s.toLowerCase());
  const color = nullableStr(o.color);
  if (color !== undefined) out.color = color;
  const note = nullableStr(o.note);
  if (note !== undefined) out.note = note;
  return out;
}

function normalizeOne(raw: unknown): Action | null {
  const a = obj(raw);
  if (!a) return null;
  switch (a.type) {
    case "add_cues": {
      const cues = arr(a.cues)
        .map(obj)
        .filter((c): c is Record<string, unknown> => Boolean(c))
        .map(cueFields)
        .filter((c): c is NewCue => Boolean(c.title));
      if (!cues.length) return null;
      const after = a.insert_after_cue_id === null ? null : str(a.insert_after_cue_id);
      return { type: "add_cues", cues, insert_after_cue_id: after ?? null };
    }
    case "update_cues": {
      const updates = arr(a.updates)
        .map(obj)
        .filter((u): u is Record<string, unknown> => Boolean(u && str(u.id)))
        .map((u) => ({ id: str(u.id)!, ...cueFields(u) }));
      return updates.length ? { type: "update_cues", updates } : null;
    }
    case "delete_cues":
    case "reorder_cues": {
      const ids = strs(a.ids);
      return ids.length ? { type: a.type, ids } : null;
    }
    case "add_role": {
      const r = obj(a.role) ?? a; // tolerate fields at the top level
      const name = str(r.name);
      return name ? { type: "add_role", role: { name, slug: str(r.slug), color: str(r.color) } } : null;
    }
    case "update_role": {
      const slug = str(a.slug);
      return slug
        ? { type: "update_role", slug, name: str(a.name), color: str(a.color), new_slug: str(a.new_slug) }
        : null;
    }
    case "delete_role": {
      const slug = str(a.slug);
      return slug ? { type: "delete_role", slug } : null;
    }
    case "set_cue_status": {
      const status = CUE_STATUSES.find((s) => s === str(a.status)?.toLowerCase());
      const cue_id = str(a.cue_id);
      const cue_ids = strs(a.cue_ids);
      const mode = a.mode === "jump" || (!status && cue_id) ? "jump" : "set";
      if (mode === "jump" && !cue_id) return null;
      if (mode === "set" && (!status || (!cue_ids.length && !cue_id))) return null;
      return { type: "set_cue_status", mode, cue_id, cue_ids: cue_ids.length ? cue_ids : undefined, status };
    }
    case "set_show_status": {
      const status = SHOW_STATUSES.find((s) => s === str(a.status)?.toUpperCase());
      const banner = "banner_message" in a ? nullableStr(a.banner_message) : undefined;
      if (!status && banner === undefined) return null;
      return { type: "set_show_status", status, banner_message: banner };
    }
    default:
      return null;
  }
}

export function normalizeProposal(raw: unknown): { reply: string; actions: Action[] } {
  const o = obj(raw) ?? {};
  const actions = arr(o.actions)
    .map(normalizeOne)
    .filter((x): x is Action => Boolean(x));
  const reply = str(o.reply) ?? (actions.length ? "Here’s what I propose:" : "Sorry, I didn’t catch that.");
  return { reply, actions };
}
