import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "convex/react";
import { FavoriteToggle } from "~/components/FavoriteToggle";
import { PlayerAvatar, TeamCrest } from "~/components/team-ui";
import { type TeamLite, teamAbbr, teamColors } from "~/lib/team";
import { api } from "../../convex/_generated/api";

export const Route = createFileRoute("/teams/$slug")({
  component: TeamPage,
});

const SEASON_YEAR = 2026;

type Team = TeamLite & {
  officialSiteUrl?: string;
};

type StandingRow = {
  position: number;
  played: number;
  won: number;
  lost: number;
  noResult: number;
  points: number;
  netRunRate: number;
  qualifiedStatus?: string;
};

type SquadPlayer = {
  canonicalId: string;
  fullName: string;
  displayName?: string;
  slug: string;
  primaryRole?: string;
  isOverseas?: boolean;
  profileImageUrl?: string;
  shirtNumber?: number;
};

function TeamPage() {
  const { slug } = Route.useParams();
  const team = useQuery(api.queries.getTeamBySlug, { slug }) as Team | null | undefined;
  const standing = useQuery(
    api.queries.getTeamStandingForSeason,
    team ? { teamCanonicalId: team.canonicalId, seasonYear: SEASON_YEAR } : "skip",
  ) as StandingRow | null | undefined;
  const squad = useQuery(
    api.queries.listTeamSquad,
    team ? { teamCanonicalId: team.canonicalId, seasonYear: SEASON_YEAR } : "skip",
  ) as SquadPlayer[] | undefined;

  if (team === undefined) return <PageSkeleton />;
  if (team === null) return <NotFoundPanel kind="team" />;

  return (
    <div className="space-y-8">
      <TeamHero team={team} standing={standing ?? null} />
      <SquadSection players={squad} />
    </div>
  );
}

/* ───────────────────────────── hero ────────────────────────────── */

function TeamHero({ team, standing }: { team: Team; standing: StandingRow | null }) {
  const colors = teamColors(team);

  return (
    <section
      className="hero-field match-grain relative overflow-hidden rounded-3xl border border-slate-800/80 px-6 py-8 sm:px-10 sm:py-10"
      style={
        {
          ["--team-home" as string]: colors.primary,
          ["--team-away" as string]: colors.secondary,
        } as React.CSSProperties
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-5">
          <TeamCrest team={team} size={88} />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-400/80">
              IPL {SEASON_YEAR}
            </div>
            <h1 className="mt-1 font-display text-4xl uppercase tracking-[0.04em] text-white sm:text-5xl">
              {team.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-slate-300/80">
              <span>{teamAbbr(team)}</span>
              {team.shortName && team.shortName !== teamAbbr(team) && (
                <span className="text-slate-500">· {team.shortName}</span>
              )}
              {team.officialSiteUrl && (
                <a
                  href={team.officialSiteUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="text-amber-300 hover:text-amber-200"
                >
                  · Official site ↗
                </a>
              )}
            </div>
          </div>
        </div>
        <FavoriteToggle kind="team" refCanonicalId={team.canonicalId} />
      </div>

      {standing && (
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-6">
          <StatTile label="Position" value={`#${standing.position}`} accent={colors.primary} />
          <StatTile label="Played" value={String(standing.played)} />
          <StatTile label="Won" value={String(standing.won)} accent="#34d399" />
          <StatTile label="Lost" value={String(standing.lost)} accent="#fb7185" />
          <StatTile label="Points" value={String(standing.points)} accent="#fbbf24" />
          <StatTile label="NRR" value={standing.netRunRate.toFixed(3)} mono />
        </div>
      )}
      {standing?.qualifiedStatus && (
        <p className="mt-4 inline-flex rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold uppercase tracking-widest text-emerald-300 ring-1 ring-emerald-500/40">
          {standing.qualifiedStatus}
        </p>
      )}
    </section>
  );
}

function StatTile({
  label,
  value,
  accent,
  mono = false,
}: {
  label: string;
  value: string;
  accent?: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5">
      <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        {label}
      </div>
      <div
        className={`mt-0.5 text-2xl text-white ${mono ? "font-mono" : "font-display tracking-wider"}`}
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

/* ───────────────────────────── squad ───────────────────────────── */

function SquadSection({ players }: { players: SquadPlayer[] | undefined }) {
  if (players === undefined) {
    return (
      <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
        <p className="text-slate-500">Loading squad…</p>
      </section>
    );
  }
  if (players.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/30 p-8 text-center text-slate-400">
        Squad list not yet published for IPL {SEASON_YEAR}.
      </section>
    );
  }

  const grouped = groupByRole(players);

  return (
    <section className="space-y-5">
      <h2 className="font-display text-2xl uppercase tracking-wider text-white">Squad</h2>
      {grouped.map(({ role, players: rolePlayers }) => (
        <div key={role} className="space-y-2">
          <h3 className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-400/80">
            {role} · {rolePlayers.length}
          </h3>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {rolePlayers.map((p) => (
              <li key={p.canonicalId}>
                <Link
                  to="/players/$slug"
                  params={{ slug: p.slug }}
                  className="group flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-3 transition hover:-translate-y-0.5 hover:border-amber-500/40"
                >
                  <PlayerAvatar player={p} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-semibold text-white group-hover:text-amber-200">
                        {p.displayName ?? p.fullName}
                      </span>
                      {p.isOverseas && (
                        <span title="Overseas player" className="text-xs">
                          ✈︎
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] uppercase tracking-widest text-slate-500">
                      {p.primaryRole ?? "Player"}
                    </div>
                  </div>
                  {typeof p.shirtNumber === "number" && (
                    <span className="font-display text-xl text-slate-400">#{p.shirtNumber}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function groupByRole(players: SquadPlayer[]) {
  const order = ["Batter", "All-rounder", "Wicket-keeper", "Bowler", "Other"] as const;
  const norm = (r?: string): (typeof order)[number] => {
    if (!r) return "Other";
    const s = r.toLowerCase();
    if (s.includes("keeper")) return "Wicket-keeper";
    if (s.includes("all")) return "All-rounder";
    if (s.includes("bowl")) return "Bowler";
    if (s.includes("bat")) return "Batter";
    return "Other";
  };
  const map = new Map<string, SquadPlayer[]>();
  for (const p of players) {
    const role = norm(p.primaryRole);
    const arr = map.get(role) ?? [];
    arr.push(p);
    map.set(role, arr);
  }
  return order
    .filter((r) => (map.get(r) ?? []).length > 0)
    .map((r) => ({ role: r, players: map.get(r) ?? [] }));
}

/* ───────────────────────── shared atoms ────────────────────────── */

function PageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-56 animate-pulse rounded-3xl border border-slate-800 bg-slate-900/40" />
      <div className="h-72 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/40" />
    </div>
  );
}

export function NotFoundPanel({ kind }: { kind: "team" | "player" }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center">
      <p className="font-display text-xl uppercase tracking-wider text-slate-300">
        {kind === "team" ? "Team not found" : "Player not found"}
      </p>
      <Link to="/" className="mt-3 inline-block text-amber-400 hover:text-amber-300">
        ← Back to home
      </Link>
    </div>
  );
}
