import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { SectionHeader, StatusPill, TeamCrest } from "~/components/team-ui";
import {
  formatMatchDateIST,
  formatMatchTimeIST,
  type TeamLite,
} from "~/lib/team";

export const Route = createFileRoute("/fixtures")({
  component: FixturesPage,
});

const SEASON_YEAR = 2026;

type FixtureRow = {
  canonicalId: string;
  title: string;
  status: string;
  scheduledStartAt: number;
  home: TeamLite | null;
  away: TeamLite | null;
};

function FixturesPage() {
  const matches = useQuery(api.queries.listSeasonMatches, { seasonYear: SEASON_YEAR });

  const grouped = useMemo(() => {
    if (!matches) return null;
    const byDay = new Map<string, FixtureRow[]>();
    for (const m of matches) {
      const dayKey = new Date(m.scheduledStartAt).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
      });
      const arr = byDay.get(dayKey) ?? [];
      arr.push(m);
      byDay.set(dayKey, arr);
    }
    return Array.from(byDay.entries()).map(([key, rows]) => ({
      key,
      label: formatMatchDateIST(rows[0]!.scheduledStartAt),
      rows,
    }));
  }, [matches]);

  const todayMs = new Date().setHours(0, 0, 0, 0);

  return (
    <div className="space-y-8">
      <SectionHeader eyebrow={`IPL ${SEASON_YEAR}`} title="Season fixtures">
        Every match of the season — tap any fixture for live coverage.
      </SectionHeader>

      {matches === undefined && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-xl border border-slate-800 bg-slate-900/40" />
          ))}
        </div>
      )}

      {grouped?.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center text-slate-400">
          No fixtures scheduled yet.
        </p>
      )}

      {grouped?.map((day) => {
        const isToday = new Date(day.rows[0]!.scheduledStartAt).setHours(0, 0, 0, 0) === todayMs;
        return (
          <section key={day.key} className="space-y-2">
            <div className="flex items-center gap-3">
              <h3 className="font-display text-base uppercase tracking-[0.18em] text-amber-300">
                {day.label}
              </h3>
              {isToday && (
                <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  Today
                </span>
              )}
              <span className="ml-auto text-[10px] uppercase tracking-widest text-slate-500">
                {day.rows.length} match{day.rows.length === 1 ? "" : "es"}
              </span>
            </div>
            <ul className="space-y-2">
              {day.rows.map((m) => (
                <li key={m.canonicalId}>
                  <FixtureLink match={m} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function FixtureLink({ match }: { match: FixtureRow }) {
  return (
    <Link
      to="/matches/$canonicalId"
      params={{ canonicalId: match.canonicalId }}
      className="group flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 transition hover:-translate-y-0.5 hover:border-slate-600"
    >
      <span className="hidden w-16 shrink-0 font-mono text-[11px] uppercase tracking-widest text-slate-400 sm:inline">
        {formatMatchTimeIST(match.scheduledStartAt)}
      </span>
      <div className="flex flex-1 items-center gap-3">
        <TeamCrest team={match.home} size={32} />
        <span className="font-display text-base uppercase tracking-wider text-white">
          {match.home?.shortName ?? match.home?.name ?? "TBD"}
        </span>
        <span className="text-[10px] uppercase tracking-widest text-slate-500">vs</span>
        <span className="font-display text-base uppercase tracking-wider text-white">
          {match.away?.shortName ?? match.away?.name ?? "TBD"}
        </span>
        <TeamCrest team={match.away} size={32} />
      </div>
      <StatusPill status={match.status} dense />
    </Link>
  );
}
