import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const live = useQuery(api.queries.listLiveMatches, {});
  const standings = useQuery(api.queries.listStandings, { seasonYear: 2026 });
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const fixtures = useQuery(api.queries.listFixturesForDay, {
    seasonYear: 2026,
    dayStartMs: startOfDay,
  });

  return (
    <div className="space-y-10">
      <section>
        <h1 className="text-2xl font-bold text-white">Live now</h1>
        <p className="text-slate-400">Matches currently in progress.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {live === undefined && <p className="text-slate-500">Loading…</p>}
          {live?.length === 0 && <p className="text-slate-500">No live matches.</p>}
          {live?.map((m: { canonicalId: string; title: string; status: string; scoreline?: string }) => (
            <Link
              key={m.canonicalId}
              to="/matches/$canonicalId"
              params={{ canonicalId: m.canonicalId }}
              className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 hover:border-amber-600/50"
            >
              <div className="font-semibold text-white">{m.title}</div>
              <div className="mt-1 text-sm text-amber-300">{m.status}</div>
              <div className="mt-2 font-mono text-slate-300">{m.scoreline ?? "—"}</div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold text-white">Today&apos;s fixtures</h2>
        <div className="mt-4 space-y-2">
          {fixtures === undefined && <p className="text-slate-500">Loading…</p>}
          {fixtures?.length === 0 && <p className="text-slate-500">No fixtures today.</p>}
          {fixtures?.map((m: { canonicalId: string; title: string; status: string }) => (
            <Link
              key={m.canonicalId}
              to="/matches/$canonicalId"
              params={{ canonicalId: m.canonicalId }}
              className="flex items-center justify-between rounded-lg border border-slate-800 px-4 py-3 hover:bg-slate-900"
            >
              <span>{m.title}</span>
              <span className="text-sm text-slate-400">{m.status}</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-xl font-bold text-white">Points table</h2>
        <div className="mt-4 overflow-x-auto rounded-lg border border-slate-800">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-900 text-slate-400">
              <tr>
                <th className="p-3">#</th>
                <th className="p-3">Team</th>
                <th className="p-3">P</th>
                <th className="p-3">W</th>
                <th className="p-3">L</th>
                <th className="p-3">Pts</th>
                <th className="p-3">NRR</th>
              </tr>
            </thead>
            <tbody>
              {standings === undefined && (
                <tr>
                  <td colSpan={7} className="p-4 text-slate-500">
                    Loading…
                  </td>
                </tr>
              )}
              {standings?.map((r: { teamId: string; teamName: string; position: number; played: number; won: number; lost: number; points: number; netRunRate: number }) => (
                <tr key={r.teamId} className="border-t border-slate-800">
                  <td className="p-3">{r.position}</td>
                  <td className="p-3 font-medium">{r.teamName}</td>
                  <td className="p-3">{r.played}</td>
                  <td className="p-3">{r.won}</td>
                  <td className="p-3">{r.lost}</td>
                  <td className="p-3 text-amber-300">{r.points}</td>
                  <td className="p-3 font-mono text-slate-400">{r.netRunRate.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
