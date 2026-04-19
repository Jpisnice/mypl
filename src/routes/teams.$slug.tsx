import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { FavoriteToggle } from "~/components/FavoriteToggle";
import { api } from "../../convex/_generated/api";

export const Route = createFileRoute("/teams/$slug")({
  component: TeamPage,
});

function TeamPage() {
  const { slug } = Route.useParams();
  const team = useQuery(api.queries.getTeamBySlug, { slug });

  if (team === undefined) return <p className="text-slate-500">Loading…</p>;
  if (team === null) {
    return (
      <div>
        <p>Team not found.</p>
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
          <h1 className="text-2xl font-bold">{team.name}</h1>
          <p className="text-slate-400">{team.shortName ?? team.slug}</p>
        </div>
        <FavoriteToggle kind="team" refCanonicalId={team.canonicalId} />
      </div>
      <pre className="rounded-lg bg-slate-900 p-4 text-xs">{JSON.stringify(team, null, 2)}</pre>
    </div>
  );
}
