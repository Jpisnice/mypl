import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";

export const Route = createFileRoute("/favorites")({
  component: FavoritesPage,
});

function FavoritesPage() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const list = useQuery(api.favorites.list, isAuthenticated ? {} : "skip");

  // Avoid redirecting during SSR or before ConvexAuthProvider has had a
  // chance to rehydrate tokens from browser storage. Without this guard
  // the page can briefly observe `isAuthenticated === false` right after
  // a successful sign-in and bounce the user back to /auth/signin.
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (mounted && !isLoading && !isAuthenticated) {
      void navigate({ to: "/auth/signin", search: { redirect: "/favorites" } });
    }
  }, [mounted, isAuthenticated, isLoading, navigate]);

  if (!mounted || isLoading) return <p className="text-slate-500">Loading…</p>;
  if (!isAuthenticated) {
    return (
      <p className="text-slate-500">
        Redirecting to sign in… or{" "}
        <Link to="/auth/signin" search={{ redirect: "/favorites" }} className="text-amber-400 underline">
          click here
        </Link>
        .
      </p>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Your favorites</h1>
      <ul className="mt-4 space-y-2">
        {list === undefined && <li className="text-slate-500">Loading…</li>}
        {list?.length === 0 && <li className="text-slate-500">No favorites yet.</li>}
        {list?.map((f: { _id: string; kind: string; refCanonicalId: string }) => (
          <li key={`${f.kind}-${f.refCanonicalId}`} className="text-slate-300">
            <span className="uppercase text-slate-500">{f.kind}</span>: {f.refCanonicalId}
          </li>
        ))}
      </ul>
    </div>
  );
}
