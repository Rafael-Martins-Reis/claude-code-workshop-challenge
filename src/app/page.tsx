import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen flex items-center justify-center px-6">
      <div className="max-w-xl w-full">
        <p className="text-xs uppercase tracking-widest text-amber-500 mb-4">
          Claude Code · Workshop
        </p>
        <h1 className="text-5xl font-bold tracking-tight mb-3">
          Workshop Challenge
        </h1>
        <p className="text-lg text-zinc-400 mb-10">
          Clone, configure, build.
        </p>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            href="/contacts"
            className="inline-flex items-center justify-center rounded-md bg-amber-500 px-5 py-2.5 text-sm font-medium text-zinc-950 hover:bg-amber-400 transition"
          >
            Ir para /contacts
          </Link>
          <a
            href="https://github.com/your-org/claude-code-workshop-challenge"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center rounded-md border border-zinc-800 px-5 py-2.5 text-sm font-medium text-zinc-200 hover:bg-zinc-900 transition"
          >
            GitHub
          </a>
        </div>

        <footer className="mt-16 text-xs text-zinc-500">
          Desafio: Import de CSV com dry-run · DDD · Next 16
        </footer>
      </div>
    </main>
  );
}
