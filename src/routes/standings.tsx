import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export const Route = createFileRoute("/standings")({
  component: StandingsPage,
});

function StandingsPage() {
  const standings = useQuery(api.queries.listStandings, { seasonYear: 2026 });
  return (
    <div>
      <h1 className="text-2xl font-bold">Standings</h1>
      <div className="mt-6 overflow-x-auto rounded-lg border border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900 text-slate-400">
            <tr>
              <th className="p-3">#</th>
              <th className="p-3">Team</th>
              <th className="p-3">Pts</th>
              <th className="p-3">NRR</th>
            </tr>
          </thead>
          <tbody>
            {standings?.map((r: { teamId: string; teamName: string; position: number; points: number; netRunRate: number }) => (
              <tr key={r.teamId} className="border-t border-slate-800">
                <td className="p-3">{r.position}</td>
                <td className="p-3">{r.teamName}</td>
                <td className="p-3">{r.points}</td>
                <td className="p-3">{r.netRunRate.toFixed(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
