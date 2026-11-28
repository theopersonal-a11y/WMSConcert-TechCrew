"use client";

import { useEffect, useRef, useState } from "react";
import { applyActions, describeAction, isStatusAction } from "@/lib/db";
import { normalizeProposal } from "@/lib/actions";
import type { Action, Cue, Role, ShowState } from "@/lib/types";

interface Msg {
  role: "user" | "assistant";
  text: string;
  images?: string[];
  actions?: Action[];
  state?: "pending" | "applied" | "dismissed" | "failed";
  error?: string;
}

// Downscale so several photos fit under Vercel's ~4.5 MB request limit.
async function fileToDataUrl(file: File): Promise<string> {
  const src = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });
  const max = 1600;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

export default function AiPanel({
  open,
  onClose,
  roles,
  cues,
  show,
  reload,
}: {
  open: boolean;
  onClose: () => void;
  roles: Role[];
  cues: Cue[];
  show: ShowState | null;
  reload: () => Promise<void>;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [auto, setAuto] = useState(false);
  const [drag, setDrag] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const cuesRef = useRef(cues);
  cuesRef.current = cues;

  useEffect(() => {
    try {
      setAuto(localStorage.getItem("aiAuto") === "1");
    } catch {}
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  const addFiles = async (files: FileList | File[]) => {
    const imgs = [...files].filter((f) => f.type.startsWith("image/"));
    const urls = await Promise.all(imgs.map(fileToDataUrl));
    setImages((x) => [...x, ...urls].slice(0, 4));
  };

  const update = (i: number, patch: Partial<Msg>) =>
    setMsgs((m) => m.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const apply = async (i: number, actions: Action[]) => {
    try {
      await applyActions(actions);
      await reload();
      update(i, { state: "applied", error: undefined });
    } catch (e) {
      update(i, { state: "failed", error: (e as Error).message });
    }
  };

  const send = async () => {
    if ((!text.trim() && !images.length) || busy) return;
    const userMsg: Msg = { role: "user", text: text.trim(), images };
    const history = [...msgs, userMsg];
    setMsgs(history);
    setText("");
    setImages([]);
    setBusy(true);
    try {
      const call = async () => {
        let pass = "";
        try {
          pass = localStorage.getItem("adminPass") ?? "";
        } catch {}
        return fetch("/api/ai-assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-admin-passcode": pass },
          body: JSON.stringify({
            // only the newest message carries images (keeps payload small)
            messages: history.map((m, i) => ({
              role: m.role,
              content: m.text,
              images: i === history.length - 1 ? m.images : undefined,
            })),
            context: { roles, cues: cuesRef.current, show },
          }),
        });
      };
      let res = await call();
      if (res.status === 401) {
        const p = window.prompt("Admin passcode:");
        if (p) {
          try {
            localStorage.setItem("adminPass", p);
          } catch {}
          res = await call();
        }
      }
      const data = await res.json().catch(() => ({ error: `Server error (${res.status})` }));
      if (!res.ok || data.error) throw new Error(data.error || "Request failed");
      const { reply, actions } = normalizeProposal(data);
      const idx = history.length; // index of the assistant message
      setMsgs([...history, { role: "assistant", text: reply, actions, state: actions.length ? "pending" : undefined }]);
      if (actions.length && auto && actions.every(isStatusAction)) await apply(idx, actions);
    } catch (e) {
      setMsgs([...history, { role: "assistant", text: `⚠ ${(e as Error).message}` }]);
    }
    setBusy(false);
  };

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/50" onClick={onClose} />}
      <aside
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-md flex-col border-l border-line bg-panel shadow-2xl transition-transform ${open ? "translate-x-0" : "translate-x-full"}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <div className="flex items-center justify-between border-b border-line p-3">
          <h2 className="text-lg font-black">✨ AI Stage Assistant</h2>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <label className="flex items-center gap-2 border-b border-line px-3 py-2 text-sm">
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked);
              try {
                localStorage.setItem("aiAuto", e.target.checked ? "1" : "0");
              } catch {}
            }}
          />
          Auto-apply status changes (jump / skip / HOLD…)
        </label>

        <div className="flex-1 space-y-3 overflow-y-auto p-3">
          {msgs.length === 0 && (
            <div className="space-y-1 text-sm text-muted">
              <p>Try:</p>
              <p>• “Put the show on HOLD — mic battery swap”</p>
              <p>• “Jump to Badinerie”</p>
              <p>• “Skip Flute Trio”</p>
              <p>• Snap or drop a photo of the printed program to build the cue list.</p>
            </div>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={m.role === "user" ? "text-right" : ""}>
              <div className={`inline-block max-w-full whitespace-pre-wrap rounded-2xl px-3 py-2 text-left text-sm ${m.role === "user" ? "bg-sky-600 text-white" : "bg-bg"}`}>
                {m.images?.map((src, k) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={k} src={src} alt="" className="mb-2 max-h-40 rounded-lg" />
                ))}
                {m.text}
              </div>
              {m.actions && m.actions.length > 0 && (
                <div className="mt-2 rounded-xl border border-line bg-bg p-3 text-left text-sm">
                  <div className="mb-1 font-bold">Preview of proposed changes</div>
                  <ul className="space-y-1">
                    {m.actions.flatMap((a) => describeAction(a, cues)).map((l, k) => (
                      <li key={k}>{l}</li>
                    ))}
                  </ul>
                  {m.state === "pending" && (
                    <div className="mt-2 flex gap-2">
                      <button className="btn bg-green-600 text-white" onClick={() => apply(i, m.actions!)}>
                        Apply to Supabase
                      </button>
                      <button className="btn" onClick={() => update(i, { state: "dismissed" })}>Dismiss</button>
                    </div>
                  )}
                  {m.state === "applied" && <p className="mt-2 font-bold text-green-500">✓ Applied</p>}
                  {m.state === "dismissed" && <p className="mt-2 text-muted">Dismissed</p>}
                  {m.state === "failed" && (
                    <div className="mt-2">
                      <p className="text-red-400">Failed: {m.error}</p>
                      <button className="btn mt-1" onClick={() => apply(i, m.actions!)}>Retry</button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
          {busy && <p className="go-pulse text-sm text-muted">Thinking…</p>}
          <div ref={endRef} />
        </div>

        <div className={`border-t border-line p-3 ${drag ? "bg-sky-500/20" : ""}`}>
          {images.length > 0 && (
            <div className="mb-2 flex gap-2">
              {images.map((src, k) => (
                <div key={k} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-16 rounded-lg" />
                  <button
                    className="absolute -right-1 -top-1 h-5 w-5 rounded-full bg-red-600 text-xs text-white"
                    onClick={() => setImages((x) => x.filter((_, j) => j !== k))}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          <textarea
            className="input min-h-[4rem]"
            placeholder={drag ? "Drop photo here…" : "Ask or instruct… (paste or drop photos)"}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={(e) => {
              const files = [...e.clipboardData.files];
              if (files.length) {
                e.preventDefault();
                addFiles(files);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="mt-2 flex items-center gap-2">
            <label className="btn cursor-pointer">
              📁 Photo
              <input type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
            </label>
            <label className="btn cursor-pointer">
              📷 Camera
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files && addFiles(e.target.files)} />
            </label>
            <button className="btn ml-auto bg-violet-600 text-white" disabled={busy} onClick={send}>
              Send
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
