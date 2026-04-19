import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useConvexAuth } from "convex/react";

export function FavoriteToggle({
  kind,
  refCanonicalId,
}: {
  kind: "team" | "player" | "match";
  refCanonicalId: string;
}) {
  const { isAuthenticated } = useConvexAuth();
  const toggle = useMutation(api.favorites.toggle);

  if (!isAuthenticated) {
    return (
      <span className="text-xs text-slate-500">
        Sign in to favorite
      </span>
    );
  }

  return (
    <button
      type="button"
      className="rounded border border-amber-600/50 px-3 py-1 text-sm text-amber-400 hover:bg-amber-600/10"
      onClick={() => void toggle({ kind, refCanonicalId })}
    >
      Favorite
    </button>
  );
}
