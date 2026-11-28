import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { normalizeProposal } from "@/lib/actions";

export const runtime = "nodejs";
export const maxDuration = 60; // Vercel function limit for vision calls

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const MEDIA = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
type Media = (typeof MEDIA)[number];

const STATUS = { type: "string", enum: ["pending", "standby", "go", "done", "skipped"] };
const KIND = { type: "string", enum: ["cue", "song", "mc"] };
const CUE_FIELDS = {
  title: { type: "string" },
  kind: KIND,
  role_slugs: { type: "array", items: { type: "string" }, description: "Role slugs; use ['all'] for show landmarks (songs / MC)" },
  color: { type: ["string", "null"], description: "green|red|yellow|blue|orange|#hex, or null for auto" },
  note: { type: ["string", "null"] },
};

const TOOL = {
  name: "propose_changes",
  description: "Reply to the stage manager and optionally propose structured changes to the show.",
  input_schema: {
    type: "object" as const,
    properties: {
      reply: { type: "string", description: "Short plain-language reply / summary of what you propose" },
      actions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            type: {
              type: "string",
              enum: [
                "add_cues", "update_cues", "delete_cues", "reorder_cues",
                "add_role", "update_role", "delete_role", "set_cue_status", "set_show_status",
              ],
            },
            // add_cues
            cues: { type: "array", items: { type: "object", properties: CUE_FIELDS, required: ["title"] } },
            insert_after_cue_id: { type: ["string", "null"], description: "add_cues: existing cue id to insert after, 'START' for the beginning, null for the end" },
            // update_cues
            updates: {
              type: "array",
              items: { type: "object", properties: { id: { type: "string" }, ...CUE_FIELDS }, required: ["id"] },
            },
            // delete_cues / reorder_cues
            ids: { type: "array", items: { type: "string" }, description: "delete_cues: ids to delete. reorder_cues: full desired order of cue ids" },
            // roles
            role: {
              type: "object",
              properties: { slug: { type: "string" }, name: { type: "string" }, color: { type: "string" } },
              required: ["name"],
            },
            slug: { type: "string", description: "update_role / delete_role: existing role slug" },
            name: { type: "string" },
            color: { type: "string" },
            new_slug: { type: "string" },
            // set_cue_status
            mode: { type: "string", enum: ["jump", "set"], description: "jump = make cue_id GO, earlier cues done, next standby. set = set `status` on cue_ids" },
            cue_id: { type: "string" },
            cue_ids: { type: "array", items: { type: "string" } },
            status: { type: "string", description: "set_cue_status: pending|standby|go|done|skipped. set_show_status: PRE-SHOW|LIVE|HOLD|INTERMISSION|ENDED" },
            // set_show_status
            banner_message: { type: ["string", "null"] },
          },
          required: ["type"],
        },
      },
    },
    required: ["reply", "actions"],
  },
};

interface InMsg {
  role: "user" | "assistant";
  content: string;
  images?: string[]; // data URLs
}

export async function POST(req: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "ANTHROPIC_API_KEY is not set on the server." }, { status: 500 });

  const pass = process.env.ADMIN_PASSCODE;
  if (pass && req.headers.get("x-admin-passcode") !== pass)
    return NextResponse.json({ error: "Passcode required" }, { status: 401 });

  let body: { messages: InMsg[]; context: { roles: unknown[]; cues: any[]; show: unknown } };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }

  const { roles, cues, show } = body.context ?? { roles: [], cues: [], show: null };
  const system = `You are the AI stage assistant for a live school-concert cue display app. You help the stage manager edit cues/roles and control the show.

ALWAYS respond by calling the propose_changes tool exactly once — never answer in plain text. Put a short, friendly explanation in "reply". Put zero or more structured changes in "actions" (empty array if the user only asked a question). Nothing is applied until the user approves, so propose precisely.

Data model
- Roles: slug, name, color (hex). Cues: id, title, kind (cue | song | mc), role_slugs (role slugs; "all" = show landmark visible on every screen — use for songs and MC lines), color (optional), status (pending | standby | go | done | skipped).
- Cue order = the order in the list below. Exactly one cue is "go" (live) and the next one is "standby" while the show runs.
- Always reference EXISTING cues by their id from the list. Only use role slugs that exist (or create the role first with add_role in the same response, then use its slug).
- Cue status semantics: "jump to X" / "we're at X" → set_cue_status {mode:"jump", cue_id}. "mark everything up to X done" → set_cue_status {mode:"set", status:"done", cue_ids:[...]}. "skip X" → {mode:"set", status:"skipped", cue_ids:[X]}.
- Show status: PRE-SHOW, LIVE, HOLD, INTERMISSION, ENDED, plus optional banner_message (use null to clear).
- Photos: if given a printed program/run sheet, extract every item in order. Songs/pieces → kind "song", role_slugs ["all"]. Spoken intros → kind "mc", ["all"]. Tech cues (curtain, mic, lights, recording) → kind "cue" with the matching role. If unsure about a role or text, say so in the reply.
- Keep titles short and legible from across a room.

Current show state: ${JSON.stringify(show)}
Roles: ${JSON.stringify(roles)}
Cues (in order): ${JSON.stringify(
    cues.map((c: any, i: number) => ({ n: i + 1, id: c.id, title: c.title, kind: c.kind, roles: c.role_slugs, status: c.status, color: c.color }))
  )}`;

  const messages: Anthropic.MessageParam[] = (body.messages ?? []).slice(-20).map((m) => {
    const blocks: Anthropic.ContentBlockParam[] = [];
    for (const url of (m.images ?? []).slice(0, 4)) {
      const mt = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(url);
      if (mt && (MEDIA as readonly string[]).includes(mt[1].toLowerCase())) {
        blocks.push({
          type: "image",
          source: { type: "base64", media_type: mt[1].toLowerCase() as Media, data: mt[2] },
        });
      }
    }
    blocks.push({ type: "text", text: m.content || "(photo)" });
    return { role: m.role, content: blocks };
  });

  try {
    const client = new Anthropic({ apiKey });
    const resp = await client.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system,
      tools: [TOOL],
      // Newer models (Sonnet 5.5, Opus 5.5, Fable 5.x) reject forced tool_choice;
      // the system prompt tells the model to always call propose_changes.
      tool_choice: { type: "auto" },
      output_config: { effort: "medium" },
      messages,
    });
    if (resp.stop_reason === "refusal")
      return NextResponse.json({ reply: "Sorry — I can’t help with that request.", actions: [] });
    const tool = resp.content.find((b) => b.type === "tool_use" && b.name === "propose_changes");
    if (tool && tool.type === "tool_use") return NextResponse.json(normalizeProposal(tool.input));
    // No tool call: fall back to the plain-text answer, with no actions.
    const text = resp.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("\n")
      .trim();
    const truncated = resp.stop_reason === "max_tokens" ? " (response was cut off — try a smaller request)" : "";
    return NextResponse.json({ reply: (text || "Sorry, I couldn't produce a proposal.") + truncated, actions: [] });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "AI request failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
