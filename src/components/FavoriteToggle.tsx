import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Link } from "@tanstack/react-router";
import { api } from "../../convex/_generated/api";

type FavoriteKind = "team" | "player" | "match";

export function FavoriteToggle({
  kind,
  refCanonicalId,
}: {
  kind: FavoriteKind;
  refCanonicalId: string;
}) {
  const { isAuthenticated } = useConvexAuth();
  const toggle = useMutation(api.favorites.toggle);
  const favorited = useQuery(
    api.favorites.isFavorited,
    isAuthenticated ? { kind, refCanonicalId } : "skip",
  );

  if (!isAuthenticated) {
    return (
      <Link
        to="/auth/signin"
        search={{ redirect: undefined }}
        className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/60 px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-slate-400 hover:border-amber-500/40 hover:text-amber-200"
      >
        <StarIcon filled={false} className="h-3.5 w-3.5" />
        Sign in to favorite
      </Link>
    );
  }

  const isFav = favorited === true;
  const label = isFav ? "Favorited" : "Favorite";

  return (
    <button
      type="button"
      aria-pressed={isFav}
      onClick={() => void toggle({ kind, refCanonicalId })}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-widest transition ${
        isFav
          ? "border-amber-400/70 bg-amber-400/15 text-amber-200 hover:bg-amber-400/25"
          : "border-amber-600/40 bg-slate-900/60 text-amber-300 hover:bg-amber-500/10"
      }`}
    >
      <StarIcon filled={isFav} className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

function StarIcon({ filled, className = "" }: { filled: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinejoin="round"
    >
      <path d="M10 2.5l2.4 4.85 5.35.78-3.87 3.77.91 5.34L10 14.93l-4.79 2.31.91-5.34L2.25 8.13l5.35-.78L10 2.5z" />
    </svg>
  );
}
