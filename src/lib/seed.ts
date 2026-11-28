import type { CueKind } from "./types";

export const SEED_ROLES = [
  { slug: "curtain", name: "Curtain", color: "#7DD3FC", sort_order: 0 },
  { slug: "mixer", name: "Mixer", color: "#FACC15", sort_order: 1 },
  { slug: "light", name: "Light", color: "#FDBA74", sort_order: 2 },
];

type S = { title: string; kind: CueKind; roles: string[]; color?: string };
const song = (title: string): S => ({ title, kind: "song", roles: ["all"] });
const mc = (title: string): S => ({ title, kind: "mc", roles: ["all"] });
const cue = (title: string, roles: string[], color?: string): S => ({ title, kind: "cue", roles, color });

// NOTE: placeholder running order for the WMS Winter Concert 2026.
// Edit titles/roles in /admin (or re-import from the printed program with the AI assistant).
export const SEED_CUES: S[] = [
  cue("Start Recording", ["mixer"], "green"),
  cue("House Lights DOWN", ["light"]),
  cue("Curtain OPEN", ["curtain"]),
  mc("MC: Welcome"),
  cue("Blue Mic ON (MC)", ["mixer"], "blue"),
  cue("Stage Lights UP", ["light"]),
  song("Jupiter"),
  cue("Stage Lights DIM", ["light"]),
  mc("MC: Introduce Concert Band"),
  cue("Mic ON", ["mixer"]),
  song("Badinerie"),
  cue("Curtain CLOSE", ["curtain"]),
  cue("Stage Lights DOWN", ["light"]),
  mc("MC: Intermission announcement"),
  cue("Curtain OPEN", ["curtain"]),
  cue("Stage Lights UP", ["light"]),
  mc("MC: Welcome back"),
  cue("Mic ON", ["mixer"]),
  song("Choir Piece"),
  cue("Spot ON", ["light"]),
  mc("MC: Introduce Flute Trio"),
  song("Flute Trio"),
  cue("Flute Trio EXIT", ["curtain", "light"]),
];
