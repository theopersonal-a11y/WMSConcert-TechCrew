"use client";

import { useState } from "react";
import Link from "next/link";
import { useShow } from "@/lib/useShow";
import { seedWms } from "@/lib/db";
import { ConnectionBadge, SetupNotice, ShowStatusBadge, ThemeToggle } from "@/components/ui";
import ShowControls from "@/components/admin/ShowControls";
import CueEditor from "@/components/admin/CueEditor";
import RoleManager from "@/components/admin/RoleManager";
import AiPanel from "@/components/admin/AiPanel";

export default function AdminPage() {
  const { roles, cues, show, loaded, connected, error, configured, reload } = useShow();
  const [aiOpen, setAiOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  if (!configured || error) return <SetupNotice error={error} />;

  const empty = loaded && roles.length === 0 && cues.length === 0;

  return (
    <main className="mx-auto grid max-w-5xl gap-4 p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-black">Stage Manager</h1>
          {show && <ShowStatusBadge status={show.status} className="text-sm" />}
          <ConnectionBadge connected={connected} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn" href="/cue" target="_blank">Master display ↗</Link>
          <ThemeToggle />
          <button className="btn bg-violet-600 text-white" onClick={() => setAiOpen(true)}>✨ AI Assistant</button>
        </div>
      </header>

      {empty && (
        <div className="rounded-2xl border-2 border-dashed border-line p-6 text-center">
          <p className="mb-3 text-lg font-bold">Nothing here yet.</p>
          <button
            className="btn bg-sky-600 py-3 text-lg text-white"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await seedWms();
              } catch (e) {
                alert((e as Error).message);
              }
              await reload();
              setSeeding(false);
            }}
          >
            {seeding ? "Seeding…" : "Seed WMS Concert Data"}
          </button>
        </div>
      )}

      <ShowControls cues={cues} show={show} reload={reload} />
      <CueEditor cues={cues} roles={roles} reload={reload} />
      <RoleManager roles={roles} reload={reload} />

      <AiPanel open={aiOpen} onClose={() => setAiOpen(false)} roles={roles} cues={cues} show={show} reload={reload} />
    </main>
  );
}
