import { redirect } from "next/navigation";
import { AuthError } from "next-auth";

import { signIn } from "@/lib/auth/auth";

async function loginAction(formData: FormData): Promise<void> {
  "use server";

  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  try {
    await signIn("credentials", {
      email,
      password,
      redirectTo: "/contacts",
    });
  } catch (error) {
    if (error instanceof AuthError) {
      redirect(`/login?error=${encodeURIComponent(error.type)}`);
    }
    throw error;
  }
}

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { error } = await searchParams;

  return (
    <main className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-100 px-4">
      <div className="w-full max-w-sm space-y-6">
        <header className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold">Entrar</h1>
          <p className="text-sm text-zinc-400">Workshop Challenge — Contacts</p>
        </header>

        <form action={loginAction} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="email" className="text-sm text-zinc-300">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              className="w-full rounded-md bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="password" className="text-sm text-zinc-300">
              Senha
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              className="w-full rounded-md bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/60"
            />
          </div>

          {error ? (
            <p className="text-sm text-red-400">
              Credenciais inválidas. Tente novamente.
            </p>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-md bg-amber-500 text-zinc-950 font-medium py-2 text-sm hover:bg-amber-400 transition"
          >
            Entrar
          </button>
        </form>

        <div className="rounded-md border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-xs text-zinc-400">
          <p className="font-medium text-zinc-300 mb-1">Credenciais de teste</p>
          <code className="block">alice@workshop.dev / workshop123</code>
        </div>
      </div>
    </main>
  );
}
