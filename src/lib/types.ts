export const CUE_STATUSES = ["pending", "standby", "go", "done", "skipped"] as const;
export type CueStatus = (typeof CUE_STATUSES)[number];

export const SHOW_STATUSES = ["PRE-SHOW", "LIVE", "HOLD", "INTERMISSION", "ENDED"] as const;
export type ShowStatus = (typeof SHOW_STATUSES)[number];

export type CueKind = "cue" | "song" | "mc";

export interface Role {
  id: string;
  slug: string;
  name: string;
  color: string;
  sort_order: number;
}

export interface Cue {
  id: string;
  position: number;
  title: string;
  kind: CueKind;
  role_slugs: string[];
  color: string | null;
  note: string | null;
  status: CueStatus;
}

export interface ShowState {
  id: number;
  status: ShowStatus;
  banner_message: string | null;
  updated_at: string;
}

export interface NewCue {
  title: string;
  kind?: CueKind;
  role_slugs?: string[];
  color?: string | null;
  note?: string | null;
}

export type Action =
  | { type: "add_cues"; cues: NewCue[]; insert_after_cue_id?: string | null }
  | { type: "update_cues"; updates: ({ id: string } & Partial<NewCue>)[] }
  | { type: "delete_cues"; ids: string[] }
  | { type: "reorder_cues"; ids: string[] }
  | { type: "add_role"; role: { slug?: string; name: string; color?: string } }
  | { type: "update_role"; slug: string; name?: string; color?: string; new_slug?: string }
  | { type: "delete_role"; slug: string }
  | {
      type: "set_cue_status";
      mode: "jump" | "set";
      cue_id?: string;
      cue_ids?: string[];
      status?: CueStatus;
    }
  | { type: "set_show_status"; status?: ShowStatus; banner_message?: string | null };
