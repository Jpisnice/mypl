import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useAuthActions } from "@convex-dev/auth/react";
import { useState } from "react";

export const Route = createFileRoute("/auth/signin")({
  validateSearch: (raw: Record<string, unknown>) => ({
    redirect: typeof raw.redirect === "string" ? raw.redirect : undefined,
  }),
  component: SignInPage,
});

function SignInPage() {
  const { signIn } = useAuthActions();
  const navigate = useNavigate();
  const search = useSearch({ from: "/auth/signin" }) as { redirect?: string };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await signIn("password", { email, password, flow: "signIn" });
      await navigate({ to: search.redirect ?? "/" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <h1 className="text-2xl font-bold">Sign in</h1>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <label className="block">
          <span className="text-sm text-slate-400">Email</span>
          <input
            type="email"
            required
            className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-3 py-2"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-sm text-slate-400">Password</span>
          <input
            type="password"
            required
            className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded bg-amber-500 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="text-sm text-slate-400">
        No account?{" "}
        <Link to="/auth/signup" className="text-amber-400 underline">
          Sign up
        </Link>
      </p>
    </div>
  );
}
