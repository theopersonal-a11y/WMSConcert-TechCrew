import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6 text-center">
      <h1 className="text-3xl font-black">Stage Crew Cues</h1>
      <Link className="btn py-4 text-lg" href="/cue">Master display · /cue</Link>
      <Link className="btn py-4 text-lg" href="/admin">Stage Manager · /admin</Link>
      <p className="text-sm text-muted">Role screens live at /cue/&lt;role&gt; (e.g. /cue/curtain). Copy links from /admin.</p>
    </main>
  );
}
