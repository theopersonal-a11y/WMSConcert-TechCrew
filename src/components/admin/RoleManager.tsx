"use client";

import { useState } from "react";
import { addRole, deleteRole, updateRole } from "@/lib/db";
import type { Role } from "@/lib/types";

function RoleRow({ role, run }: { role: Role; run: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [name, setName] = useState(role.name);
  const [slug, setSlug] = useState(role.slug);
  const [color, setColor] = useState(role.color);
  const [copied, setCopied] = useState(false);
  const dirty = name !== role.name || slug !== role.slug || color !== role.color;
  const link = () => `${window.location.origin}/cue/${role.slug}`;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-2">
      <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12" />
      <input className="input w-40" value={name} onChange={(e) => setName(e.target.value)} />
      <input className="input w-32 font-mono" value={slug} onChange={(e) => setSlug(e.target.value)} />
      {dirty && (
        <button className="btn bg-sky-600 text-white" onClick={() => run(() => updateRole(role.slug, { name, color, new_slug: slug }))}>
          Save
        </button>
      )}
      <button
        className="btn"
        onClick={async () => {
          await navigator.clipboard.writeText(link());
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "Copied ✓" : "Copy link"}
      </button>
      <a className="btn" href={`/cue/${role.slug}`} target="_blank" rel="noreferrer">Open</a>
      <button
        className="btn text-red-400"
        onClick={() => confirm(`Delete role "${role.name}"? It will be removed from all cues.`) && run(() => deleteRole(role.slug))}
      >
        Delete
      </button>
    </div>
  );
}

export default function RoleManager({ roles, reload }: { roles: Role[]; reload: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#7DD3FC");
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      alert((e as Error).message);
    }
    await reload();
  };
  return (
    <section className="rounded-2xl border border-line bg-panel p-4">
      <h2 className="mb-3 text-xl font-black">Roles</h2>
      <div className="grid gap-2">
        {roles.map((r) => (
          <RoleRow key={r.id + r.slug + r.name + r.color} role={r} run={run} />
        ))}
        {roles.length === 0 && <p className="text-muted">No roles yet.</p>}
      </div>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          await run(() => addRole({ name: name.trim(), color }));
          setName("");
        }}
      >
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12" />
        <input className="input w-48" placeholder="New role name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn bg-sky-600 text-white">Add role</button>
      </form>
    </section>
  );
}
