import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useAuthActions } from "@convex-dev/auth/react";
import { useState } from "react";
import { AuthCard, AuthField } from "~/components/AuthCard";

export const Route = createFileRoute("/auth/signup")({
  component: SignUpPage,
});

function SignUpPage() {
  const { signIn } = useAuthActions();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await signIn("password", { email, password, flow: "signUp" });
      await navigate({ to: "/" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign up failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Get started"
      title="Create account"
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/auth/signin"
            search={{ redirect: undefined }}
            className="font-semibold text-amber-300 hover:text-amber-200"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <AuthField
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          autoComplete="email"
          required
        />
        <AuthField
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          minLength={8}
          required
          hint="Use at least 8 characters."
        />
        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-gradient-to-b from-amber-400 to-amber-500 px-4 py-2.5 font-display text-base uppercase tracking-wider text-slate-950 shadow-md shadow-amber-900/30 transition hover:from-amber-300 hover:to-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? "Creating…" : "Sign up"}
        </button>
      </form>
    </AuthCard>
  );
}
