import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Trim whitespace and stray quotes that often sneak in when pasting env vars.
const clean = (v?: string) => (v ?? "").trim().replace(/^['"]|['"]$/g, "").trim();

const rawUrl = clean(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
const key = clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

function checkUrl(u: string): string | null {
  if (!u) return "NEXT_PUBLIC_SUPABASE_URL is not set.";
  try {
    const p = new URL(u);
    if (p.protocol !== "https:" && p.protocol !== "http:") return "NEXT_PUBLIC_SUPABASE_URL must start with https://";
    return null;
  } catch {
    return `NEXT_PUBLIC_SUPABASE_URL is not a valid URL ("${u.slice(0, 40)}"). It should look like https://abcd1234.supabase.co`;
  }
}

const urlProblem = checkUrl(rawUrl);
export const configError: string | null =
  urlProblem ?? (key ? null : "NEXT_PUBLIC_SUPABASE_ANON_KEY is not set.");
export const configured = configError === null;

let client: SupabaseClient;
try {
  client = createClient(configured ? rawUrl : "http://localhost:54321", configured ? key : "missing-key", {
    realtime: { params: { eventsPerSecond: 10 } },
  });
} catch {
  client = createClient("http://localhost:54321", "missing-key");
}
export const supabase = client;
