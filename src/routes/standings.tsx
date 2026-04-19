import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { SectionHeader } from "~/components/team-ui";
import { StandingsTableRow } from "./index";

export const Route = createFileRoute("/standings")({
  component: StandingsPage,
});

const SEASON_YEAR = 2026;

function StandingsPage() {
  const standings = useQuery(api.queries.listStandings, { seasonYear: SEASON_YEAR });

  return (
    <div className="space-y-6">
      <SectionHeader eyebrow={`IPL ${SEASON_YEAR}`} title="Standings">
        Top four advance to the playoffs.
      </SectionHeader>

      <Legend />

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-900/80 text-[10px] uppercase tracking-widest text-slate-400">
            <tr>
              <th className="w-10 px-3 py-3 text-center">#</th>
              <th className="px-3 py-3">Team</th>
              <th className="px-3 py-3 text-right">P</th>
              <th className="px-3 py-3 text-right">W</th>
              <th className="px-3 py-3 text-right">L</th>
              <th className="px-3 py-3 text-right">Pts</th>
              <th className="hidden px-3 py-3 text-right sm:table-cell">NRR</th>
            </tr>
          </thead>
          <tbody>
            {standings === undefined && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">
                  Loading standings…
                </td>
              </tr>
            )}
            {standings?.length === 0 && (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-500">
                  Standings will appear once the season opens.
                </td>
              </tr>
            )}
            {standings?.map((r) => (
              <StandingsTableRow key={r.teamId} row={r} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] uppercase tracking-widest text-slate-400">
      <span className="inline-flex items-center gap-2">
        <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
        Top 4 — playoffs
      </span>
      <span>P · played</span>
      <span>W · won</span>
      <span>L · lost</span>
      <span>Pts · points</span>
      <span>NRR · net run rate</span>
    </div>
  );
}
