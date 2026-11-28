import { supabase } from "./supabase";
import { SEED_CUES, SEED_ROLES } from "./seed";
import { slugify, sortCues, jumpTo, pointerAt, type StatusChange } from "./cueLogic";
import type { Action, Cue, CueStatus, NewCue, Role, ShowState } from "./types";

function check<T extends { error: { message: string } | null }>(res: T): T {
  if (res.error) throw new Error(res.error.message);
  return res;
}

export async function fetchCues(): Promise<Cue[]> {
  const { data } = check(await supabase.from("cues").select("*").order("position"));
  return sortCues((data ?? []) as Cue[]);
}
export async function fetchRoles(): Promise<Role[]> {
  const { data } = check(await supabase.from("roles").select("*").order("sort_order"));
  return (data ?? []) as Role[];
}

// ---- show ----
export async function setShow(patch: Partial<Pick<ShowState, "status" | "banner_message">>) {
  check(await supabase.from("show_state").upsert({ id: 1, ...patch, updated_at: new Date().toISOString() }));
}

// ---- cue statuses ----
export async function writeStatuses(changes: StatusChange[]) {
  await Promise.all(
    changes.map(async (c) => check(await supabase.from("cues").update({ status: c.status }).eq("id", c.id)))
  );
}
export async function setCueStatus(id: string, status: CueStatus) {
  check(await supabase.from("cues").update({ status }).eq("id", id));
}

// ---- cue CRUD ----
async function renumber(order: { id: string; position: number }[]) {
  const jobs = order
    .map((c, i) => ({ ...c, next: i }))
    .filter((c) => c.position !== c.next)
    .map(async (c) => check(await supabase.from("cues").update({ position: c.next }).eq("id", c.id)));
  await Promise.all(jobs);
}

export async function insertCues(news: NewCue[], afterId?: string | null) {
  if (!news.length) return;
  const existing = await fetchCues();
  const { data } = check(
    await supabase
      .from("cues")
      .insert(
        news.map((c, i) => ({
          title: c.title,
          kind: c.kind ?? "cue",
          role_slugs: c.role_slugs ?? [],
          color: c.color ?? null,
          note: c.note ?? null,
          status: "pending",
          position: 1_000_000 + i,
        }))
      )
      .select()
  );
  const created = sortCues((data ?? []) as Cue[]);
  let idx = existing.length;
  if (afterId === "START") idx = 0;
  else if (afterId) {
    const f = existing.findIndex((c) => c.id === afterId);
    if (f >= 0) idx = f + 1;
  }
  const order = [...existing.slice(0, idx), ...created, ...existing.slice(idx)];
  await renumber(order);
}

export async function updateCue(id: string, patch: Partial<NewCue>) {
  const clean: Record<string, unknown> = {};
  for (const k of ["title", "kind", "role_slugs", "color", "note"] as const) {
    if (patch[k] !== undefined) clean[k] = patch[k];
  }
  if (Object.keys(clean).length) check(await supabase.from("cues").update(clean).eq("id", id));
}

export async function deleteCues(ids: string[]) {
  if (ids.length) check(await supabase.from("cues").delete().in("id", ids));
}

export async function reorderCues(ids: string[]) {
  const existing = await fetchCues();
  const byId = new Map(existing.map((c) => [c.id, c]));
  const listed = ids.map((i) => byId.get(i)).filter(Boolean) as Cue[];
  const rest = existing.filter((c) => !ids.includes(c.id));
  await renumber([...listed, ...rest]);
}

export async function moveCue(id: string, dir: -1 | 1) {
  const list = await fetchCues();
  const i = list.findIndex((c) => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j], list[i]];
  await renumber(list);
}

// ---- roles ----
export async function addRole(r: { slug?: string; name: string; color?: string }) {
  const roles = await fetchRoles();
  const slug = slugify(r.slug || r.name);
  if (!slug) throw new Error("Role needs a name");
  check(
    await supabase.from("roles").insert({
      slug,
      name: r.name,
      color: r.color ?? "#7DD3FC",
      sort_order: roles.length,
    })
  );
}

async function rewriteRoleSlug(oldSlug: string, newSlug: string | null) {
  const cues = await fetchCues();
  await Promise.all(
    cues
      .filter((c) => c.role_slugs.includes(oldSlug))
      .map(async (c) => {
        const next = c.role_slugs.flatMap((s) => (s === oldSlug ? (newSlug ? [newSlug] : []) : [s]));
        check(await supabase.from("cues").update({ role_slugs: next }).eq("id", c.id));
      })
  );
}

export async function updateRole(
  slug: string,
  patch: { name?: string; color?: string; new_slug?: string }
) {
  const upd: Record<string, string> = {};
  if (patch.name) upd.name = patch.name;
  if (patch.color) upd.color = patch.color;
  const ns = patch.new_slug ? slugify(patch.new_slug) : "";
  if (ns && ns !== slug) upd.slug = ns;
  if (Object.keys(upd).length) check(await supabase.from("roles").update(upd).eq("slug", slug));
  if (upd.slug) await rewriteRoleSlug(slug, upd.slug);
}

export async function deleteRole(slug: string) {
  check(await supabase.from("roles").delete().eq("slug", slug));
  await rewriteRoleSlug(slug, null);
}

// ---- seed ----
export async function seedWms() {
  check(await supabase.from("roles").upsert(SEED_ROLES, { onConflict: "slug" }));
  check(
    await supabase.from("cues").insert(
      SEED_CUES.map((c, i) => ({
        position: i,
        title: c.title,
        kind: c.kind,
        role_slugs: c.roles,
        color: c.color ?? null,
        status: i === 0 ? "standby" : "pending",
      }))
    )
  );
  await setShow({ status: "PRE-SHOW", banner_message: null });
}

// ---- AI actions ----
export async function applyActions(actions: Action[]) {
  for (const a of actions) {
    switch (a.type) {
      case "add_cues":
        await insertCues(a.cues, a.insert_after_cue_id);
        break;
      case "update_cues":
        for (const u of a.updates) {
          const { id, ...rest } = u;
          await updateCue(id, rest);
        }
        break;
      case "delete_cues":
        await deleteCues(a.ids);
        break;
      case "reorder_cues":
        await reorderCues(a.ids);
        break;
      case "add_role":
        await addRole(a.role);
        break;
      case "update_role":
        await updateRole(a.slug, a);
        break;
      case "delete_role":
        await deleteRole(a.slug);
        break;
      case "set_cue_status": {
        const cues = await fetchCues();
        if (a.mode === "jump" && a.cue_id) await writeStatuses(jumpTo(cues, a.cue_id));
        else if (a.status) {
          const ids = new Set(a.cue_ids ?? (a.cue_id ? [a.cue_id] : []));
          if (a.status === "go" && ids.size === 1) await writeStatuses(jumpTo(cues, [...ids][0]));
          else
            await writeStatuses(
              cues.filter((c) => ids.has(c.id) && c.status !== a.status).map((c) => ({ id: c.id, status: a.status! }))
            );
        }
        break;
      }
      case "set_show_status": {
        const patch: { status?: ShowState["status"]; banner_message?: string | null } = {};
        if (a.status) patch.status = a.status;
        if (a.banner_message !== undefined) patch.banner_message = a.banner_message || null;
        await setShow(patch);
        break;
      }
    }
  }
}

export function describeAction(a: Action, cues: Cue[]): string[] {
  try {
    return describeActionUnsafe(a, cues) ?? [`(${a.type})`];
  } catch {
    return [`(${(a as { type?: string }).type ?? "unknown"} — could not preview)`];
  }
}

function describeActionUnsafe(a: Action, cues: Cue[]): string[] | undefined {
  const t = (id: string) => cues.find((c) => c.id === id)?.title ?? `(unknown cue ${id.slice(0, 6)})`;
  switch (a.type) {
    case "add_cues": {
      const where =
        a.insert_after_cue_id === "START"
          ? "at the start"
          : a.insert_after_cue_id
            ? `after "${t(a.insert_after_cue_id)}"`
            : "at the end";
      return a.cues.map(
        (c) => `➕ Add ${c.kind ?? "cue"} "${c.title}" [${(c.role_slugs ?? []).join(", ") || "no role"}] ${where}`
      );
    }
    case "update_cues":
      return a.updates.map((u) => {
        const { id, ...rest } = u;
        return `✏️ Edit "${t(id)}": ${Object.entries(rest)
          .map(([k, v]) => `${k} → ${Array.isArray(v) ? v.join(", ") : v}`)
          .join("; ")}`;
      });
    case "delete_cues":
      return a.ids.map((id) => `🗑 Delete "${t(id)}"`);
    case "reorder_cues":
      return [`↕️ Reorder cues (${a.ids.length} listed)`];
    case "add_role":
      return [`➕ Add role "${a.role.name}"${a.role.color ? ` (${a.role.color})` : ""}`];
    case "update_role":
      return [
        `✏️ Edit role "${a.slug}": ${[a.name && `name → ${a.name}`, a.color && `color → ${a.color}`, a.new_slug && `slug → ${a.new_slug}`]
          .filter(Boolean)
          .join("; ")}`,
      ];
    case "delete_role":
      return [`🗑 Delete role "${a.slug}"`];
    case "set_cue_status":
      if (a.mode === "jump" && a.cue_id)
        return [`▶️ Jump to "${t(a.cue_id)}" (GO), earlier cues done, next → standby`];
      return [
        `🚦 Mark ${(a.cue_ids ?? (a.cue_id ? [a.cue_id] : [])).map(t).join(", ")} as ${a.status}`,
      ];
    case "set_show_status":
      return [
        `📢 Show status${a.status ? ` → ${a.status}` : ""}${
          a.banner_message !== undefined ? `, banner: ${a.banner_message ? `"${a.banner_message}"` : "(clear)"}` : ""
        }`,
      ];
  }
}

export const isStatusAction = (a: Action) => a.type === "set_cue_status" || a.type === "set_show_status";
export { pointerAt };
