import { Link } from "@tanstack/react-router";
import { useAuthActions } from "@convex-dev/auth/react";
import { useConvexAuth, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";

export function HeaderAuth() {
  // Avoid SSR/CSR mismatch: only render auth-dependent UI after the
  // component has mounted on the client. ConvexAuthProvider rehydrates
  // tokens from browser storage, which is unavailable on the server.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signOut } = useAuthActions();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");

  if (!mounted || isLoading) {
    return (
      <div className="h-7 w-24 animate-pulse rounded bg-slate-800" aria-hidden />
    );
  }

  if (!isAuthenticated) {
    return (
      <Link
        to="/auth/signin"
        search={{ redirect: undefined }}
        className="rounded bg-slate-800 px-3 py-1 hover:bg-slate-700"
      >
        Sign in
      </Link>
    );
  }

  const label = me?.displayName ?? me?.email ?? "Account";

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-slate-300 sm:inline" title={me?.email ?? undefined}>
        {label}
      </span>
      <button
        type="button"
        onClick={() => void signOut()}
        className="rounded bg-slate-800 px-3 py-1 text-slate-200 hover:bg-slate-700"
      >
        Sign out
      </button>
    </div>
  );
}
