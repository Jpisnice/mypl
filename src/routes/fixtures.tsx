import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export const Route = createFileRoute("/fixtures")({
  component: FixturesPage,
});

function FixturesPage() {
  const matches = useQuery(api.queries.listSeasonMatches, { seasonYear: 2026 });
  return (
    <div>
      <h1 className="text-2xl font-bold">IPL 2026 fixtures</h1>
      <ul className="mt-6 space-y-2">
        {matches === undefined && <li className="text-slate-500">Loading…</li>}
        {matches?.map((m: { canonicalId: string; title: string; scheduledStartAt: number }) => (
          <li key={m.canonicalId}>
            <Link
              to="/matches/$canonicalId"
              params={{ canonicalId: m.canonicalId }}
              className="text-amber-400 hover:underline"
            >
              {m.title} — {new Date(m.scheduledStartAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
