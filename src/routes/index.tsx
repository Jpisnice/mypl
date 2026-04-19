import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { MatchCard, SectionHeader, StatusPill, TeamCrest } from "~/components/team-ui";
import {
  formatMatchDateIST,
  formatMatchTimeIST,
  type TeamLite,
} from "~/lib/team";

export const Route = createFileRoute("/")({
  component: HomePage,
});

const SEASON_YEAR = 2026;

function HomePage() {
  const live = useQuery(api.queries.listLiveMatches, {});
  const standings = useQuery(api.queries.listStandings, { seasonYear: SEASON_YEAR });
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const fixtures = useQuery(api.queries.listFixturesForDay, {
    seasonYear: SEASON_YEAR,
    dayStartMs: startOfDay,
  });

  return (
    <div className="space-y-12">
      <LiveSection matches={live} />
      <FixturesSection matches={fixtures} />
      <StandingsPreviewSection standings={standings} />
    </div>
  );
}

/* ─────────────────────────── live section ──────────────────────── */

type LiveMatchRow = {
  canonicalId: string;
  title: string;
  status: string;
  scheduledStartAt: number;
  scoreline?: string;
  statusText?: string;
  home: TeamLite | null;
  away: TeamLite | null;
  inningsScores: Array<{
    runs: number;
    wickets: number;
    oversDisplay: string;
    state?: string;
    battingTeamShortName?: string;
  }>;
};

function LiveSection({ matches }: { matches: LiveMatchRow[] | undefined }) {
  return (
    <section>
      <SectionHeader eyebrow="On air" title="Live now">
        Matches currently in progress.
      </SectionHeader>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {matches === undefined && <CardSkeleton count={2} />}
        {matches?.length === 0 && (
          <EmptyState
            title="No live matches"
            body="Catch the action when the next IPL game tips off."
          />
        )}
        {matches?.map((m) => (
          <MatchCard
            key={m.canonicalId}
            canonicalId={m.canonicalId}
            title={m.title}
            status={m.status}
            scheduledStartAt={m.scheduledStartAt}
            home={m.home}
            away={m.away}
            innings={m.inningsScores}
            scoreline={m.scoreline}
            statusText={m.statusText}
          />
        ))}
      </div>
    </section>
  );
}

/* ─────────────────────────── fixtures section ──────────────────── */

type FixtureRow = {
  canonicalId: string;
  title: string;
  status: string;
  scheduledStartAt: number;
  home: TeamLite | null;
  away: TeamLite | null;
};

function FixturesSection({ matches }: { matches: FixtureRow[] | undefined }) {
  return (
    <section>
      <SectionHeader
        eyebrow="Today"
        title="Today’s fixtures"
        action={
          <Link
            to="/fixtures"
            className="text-xs font-semibold uppercase tracking-widest text-amber-300 hover:text-amber-200"
          >
            See all →
          </Link>
        }
      >
        {formatMatchDateIST(Date.now())}
      </SectionHeader>

      <div className="mt-5 space-y-2">
        {matches === undefined && <CardSkeleton count={2} dense />}
        {matches?.length === 0 && (
          <EmptyState title="Rest day" body="No fixtures scheduled today. Check back tomorrow." />
        )}
        {matches?.map((m) => (
          <FixtureRowCard key={m.canonicalId} match={m} />
        ))}
      </div>
    </section>
  );
}

function FixtureRowCard({ match }: { match: FixtureRow }) {
  return (
    <Link
      to="/matches/$canonicalId"
      params={{ canonicalId: match.canonicalId }}
      className="group flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-900/40 px-4 py-3 transition hover:-translate-y-0.5 hover:border-slate-600"
    >
      <span className="hidden font-mono text-[11px] uppercase tracking-widest text-slate-400 sm:inline">
        {formatMatchTimeIST(match.scheduledStartAt)}
      </span>
      <div className="flex flex-1 items-center gap-3">
        <TeamCrest team={match.home} size={28} />
        <span className="font-display text-sm uppercase tracking-wider text-white">
          {match.home?.shortName ?? match.home?.name ?? "TBD"}
        </span>
        <span className="text-[10px] uppercase tracking-widest text-slate-500">vs</span>
        <span className="font-display text-sm uppercase tracking-wider text-white">
          {match.away?.shortName ?? match.away?.name ?? "TBD"}
        </span>
        <TeamCrest team={match.away} size={28} />
      </div>
      <StatusPill status={match.status} dense />
    </Link>
  );
}

/* ─────────────────────────── standings preview ─────────────────── */

type StandingsRow = {
  teamId: string;
  teamName: string;
  teamSlug?: string;
  teamShortName?: string;
  teamAbbr?: string;
  primaryColor?: string;
  secondaryColor?: string;
  position: number;
  played: number;
  won: number;
  lost: number;
  noResult: number;
  points: number;
  netRunRate: number;
  qualifiedStatus?: string;
};

function StandingsPreviewSection({ standings }: { standings: StandingsRow[] | undefined }) {
  return (
    <section>
      <SectionHeader
        eyebrow="Form"
        title="Points table"
        action={
          <Link
            to="/standings"
            className="text-xs font-semibold uppercase tracking-widest text-amber-300 hover:text-amber-200"
          >
            Full table →
          </Link>
        }
      />

      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/40">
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
                  Standings will appear once matches start.
                </td>
              </tr>
            )}
            {standings?.slice(0, 6).map((r) => (
              <StandingsTableRow key={r.teamId} row={r} compact />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function StandingsTableRow({
  row,
  compact = false,
}: {
  row: StandingsRow;
  compact?: boolean;
}) {
  const top4 = row.position <= 4;
  const teamLite: TeamLite = {
    canonicalId: row.teamId,
    name: row.teamName,
    shortName: row.teamShortName,
    abbr: row.teamAbbr,
    slug: row.teamSlug ?? row.teamId,
    primaryColor: row.primaryColor,
    secondaryColor: row.secondaryColor,
  };
  const accent = row.primaryColor ?? "#1e293b";
  return (
    <tr className="border-t border-slate-800/80 transition hover:bg-slate-900/60">
      <td className="px-3 py-3 text-center">
        <span
          className={`inline-grid h-7 w-7 place-items-center rounded-full font-display text-sm ${
            top4
              ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
              : "bg-slate-800 text-slate-300"
          }`}
        >
          {row.position}
        </span>
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="h-6 w-1 rounded-full"
            style={{ background: accent, boxShadow: `0 0 8px ${accent}99` }}
          />
          <TeamCrest team={teamLite} size={28} />
          <div className="min-w-0">
            {row.teamSlug ? (
              <Link
                to="/teams/$slug"
                params={{ slug: row.teamSlug }}
                className="block truncate font-semibold text-white hover:text-amber-200"
              >
                {compact ? row.teamShortName ?? row.teamName : row.teamName}
              </Link>
            ) : (
              <span className="block truncate font-semibold text-white">
                {row.teamShortName ?? row.teamName}
              </span>
            )}
            {row.qualifiedStatus && (
              <span className="text-[10px] uppercase tracking-widest text-emerald-300">
                {row.qualifiedStatus}
              </span>
            )}
          </div>
        </div>
      </td>
      <td className="px-3 py-3 text-right font-mono">{row.played}</td>
      <td className="px-3 py-3 text-right font-mono text-emerald-300">{row.won}</td>
      <td className="px-3 py-3 text-right font-mono text-rose-300">{row.lost}</td>
      <td className="px-3 py-3 text-right font-display text-lg text-amber-300">
        {row.points}
      </td>
      <td className="hidden px-3 py-3 text-right font-mono text-slate-300 sm:table-cell">
        {row.netRunRate.toFixed(3)}
      </td>
    </tr>
  );
}

/* ─────────────────────────── helpers ───────────────────────────── */

function CardSkeleton({ count, dense = false }: { count: number; dense?: boolean }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={`animate-pulse rounded-2xl border border-slate-800 bg-slate-900/40 ${
            dense ? "h-12" : "h-44"
          }`}
        />
      ))}
    </>
  );
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 px-5 py-8 text-center">
      <p className="font-display text-lg uppercase tracking-wider text-slate-300">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{body}</p>
    </div>
  );
}
