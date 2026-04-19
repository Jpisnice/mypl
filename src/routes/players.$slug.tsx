import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { FavoriteToggle } from "~/components/FavoriteToggle";
import { api } from "../../convex/_generated/api";

export const Route = createFileRoute("/players/$slug")({
  component: PlayerPage,
});

function PlayerPage() {
  const { slug } = Route.useParams();
  const player = useQuery(api.queries.getPlayerBySlug, { slug });

  if (player === undefined) return <p className="text-slate-500">Loading…</p>;
  if (player === null) {
    return (
      <div>
        <p>Player not found.</p>
        <Link to="/" className="text-amber-400 underline">
          Home
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{player.fullName}</h1>
          <p className="text-slate-400">{player.primaryRole ?? player.slug}</p>
        </div>
        <FavoriteToggle kind="player" refCanonicalId={player.canonicalId} />
      </div>
      <pre className="rounded-lg bg-slate-900 p-4 text-xs">{JSON.stringify(player, null, 2)}</pre>
    </div>
  );
}
