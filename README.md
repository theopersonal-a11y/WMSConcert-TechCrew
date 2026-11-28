# Stage Crew Concert Cues

Next.js (App Router) + Tailwind + Supabase Realtime + Claude vision assistant.

- `/cue` master display · `/cue/<role>` role display · `/admin` stage manager + AI assistant

## Setup
1. Create a Supabase project, run `supabase/schema.sql` in the SQL editor (creates tables, open RLS policies, enables Realtime).
2. Copy `.env.example` to `.env.local` and fill it in.
3. `npm install` then `npm run dev`. Open `/admin` and click **Seed WMS Concert Data**.

## Deploy on Vercel
1. Push to GitHub, import the repo in Vercel (framework auto-detected).
2. Add env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ANTHROPIC_API_KEY`, optionally `ANTHROPIC_MODEL` and `ADMIN_PASSCODE`.
3. Deploy. Photos are downscaled in the browser to stay under Vercel's 4.5 MB request limit; the AI route has `maxDuration = 60`.

## Security note
The schema allows anonymous read/write so the display screens need no login. Anyone with the URL can edit cues. `ADMIN_PASSCODE` only protects the AI endpoint (which spends API credits). Add Supabase Auth if you need more.
