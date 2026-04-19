import { Link } from "@tanstack/react-router";
import {
  type TeamLite,
  formatMatchTimeIST,
  formatMatchDateIST,
  statusPill,
  teamAbbr,
  teamColors,
} from "~/lib/team";

/* ─────────────────────────── crest / logo ──────────────────────── */

export function TeamCrest({
  team,
  size = 56,
  className = "",
}: {
  team: TeamLite | null | undefined;
  size?: number;
  className?: string;
}) {
  const colors = teamColors(team);
  const abbr = teamAbbr(team);
  const dim = `${size}px`;
  return (
    <div
      className={`crest-ring grid place-items-center rounded-2xl p-[2px] ${className}`}
      style={
        {
          width: dim,
          height: dim,
          ["--team-c1" as string]: colors.primary,
          ["--team-c2" as string]: colors.secondary,
        } as React.CSSProperties
      }
    >
      <div
        className="grid h-full w-full place-items-center rounded-[14px]"
        style={{
          background: `radial-gradient(circle at 30% 25%, ${colors.primary}, color-mix(in srgb, ${colors.primary} 60%, #000))`,
          boxShadow: `inset 0 0 12px rgba(0,0,0,0.45), 0 6px 18px ${colors.primary}33`,
        }}
      >
        <span
          className="font-display leading-none tracking-wider text-white"
          style={{
            textShadow: "0 1px 2px rgba(0,0,0,0.6)",
            fontSize: `${Math.max(11, size * 0.36)}px`,
          }}
        >
          {abbr}
        </span>
      </div>
    </div>
  );
}

/* ─────────────────────────── status pill ───────────────────────── */

export function StatusPill({ status, dense = false }: { status: string; dense?: boolean }) {
  const pill = statusPill(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-bold uppercase tracking-[0.2em] ${pill.cls} ${
        dense ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-[11px]"
      }`}
    >
      {status === "live" && <span className="h-2 w-2 rounded-full bg-white" />}
      {pill.label}
    </span>
  );
}

/* ─────────────────────────── match card ────────────────────────── */

export type MatchInningsScore = {
  runs: number;
  wickets: number;
  oversDisplay: string;
  state?: string;
  battingTeamShortName?: string;
};

function findScoreFor(
  team: TeamLite | null,
  innings: MatchInningsScore[],
): MatchInningsScore | null {
  if (!team) return null;
  const abbr = teamAbbr(team);
  return (
    innings.find(
      (i) =>
        i.battingTeamShortName?.toUpperCase() === abbr ||
        i.battingTeamShortName?.toUpperCase() === team.shortName?.toUpperCase(),
    ) ?? null
  );
}

/**
 * Compact, polished card used on home / favorites for quickly scanning a match.
 * Styling intentionally mirrors the match-page hero so the experience feels
 * consistent across the app.
 */
export function MatchCard({
  canonicalId,
  title,
  status,
  scheduledStartAt,
  home,
  away,
  innings,
  scoreline,
  statusText,
}: {
  canonicalId: string;
  title: string;
  status: string;
  scheduledStartAt: number;
  home: TeamLite | null;
  away: TeamLite | null;
  innings: MatchInningsScore[];
  scoreline?: string;
  statusText?: string;
}) {
  const homeC = teamColors(home);
  const awayC = teamColors(away);
  const homeScore =
    findScoreFor(home, innings) ?? (innings.length === 1 ? null : innings[0] ?? null);
  const awayScore =
    findScoreFor(away, innings) ?? (innings.length === 1 ? innings[0] ?? null : innings[1] ?? null);

  const isLive = ["live", "toss", "innings_break"].includes(status);

  return (
    <Link
      to="/matches/$canonicalId"
      params={{ canonicalId }}
      className="group block focus:outline-none"
    >
      <article
        className="hero-field relative overflow-hidden rounded-2xl border border-slate-800/80 px-5 py-4 transition hover:-translate-y-0.5 hover:border-slate-600 hover:shadow-xl hover:shadow-slate-950/40"
        style={
          {
            ["--team-home" as string]: homeC.primary,
            ["--team-away" as string]: awayC.primary,
          } as React.CSSProperties
        }
      >
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StatusPill status={status} dense />
            {statusText && statusText !== "—" && (
              <span className="text-[10px] uppercase tracking-[0.18em] text-slate-300/80">
                {statusText}
              </span>
            )}
          </div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-slate-400">
            {isLive ? formatMatchTimeIST(scheduledStartAt) : formatMatchDateIST(scheduledStartAt)}
          </span>
        </header>

        <h3 className="mt-2 font-display text-lg uppercase tracking-wider text-white">
          {title}
        </h3>

        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <TeamRow team={home} score={homeScore} side="home" />
          <span className="font-display text-sm uppercase tracking-widest text-slate-500">vs</span>
          <TeamRow team={away} score={awayScore} side="away" />
        </div>

        {scoreline && scoreline !== "—" && (
          <p className="mt-3 truncate font-mono text-xs text-slate-300">{scoreline}</p>
        )}
      </article>
    </Link>
  );
}

function TeamRow({
  team,
  score,
  side,
}: {
  team: TeamLite | null;
  score: MatchInningsScore | null;
  side: "home" | "away";
}) {
  const colors = teamColors(team);
  const align = side === "away" ? "items-end text-right" : "items-start text-left";
  const flex = side === "away" ? "flex-row-reverse" : "";
  return (
    <div className={`flex flex-col gap-1.5 ${align}`}>
      <div className={`flex items-center gap-2 ${flex}`}>
        <TeamCrest team={team} size={36} />
        <span className="font-display text-base uppercase leading-none tracking-wider text-white">
          {teamAbbr(team)}
        </span>
      </div>
      {score ? (
        <div className={side === "away" ? "text-right" : "text-left"}>
          <span
            className="font-display text-2xl leading-none text-white"
            style={{ textShadow: `0 0 14px ${colors.primary}55` }}
          >
            {score.runs}
            <span className="text-base text-slate-400">/{score.wickets}</span>
          </span>
          <span className="ml-1 font-mono text-[11px] uppercase text-slate-400">
            ({score.oversDisplay})
          </span>
        </div>
      ) : (
        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
          {team?.name ?? "TBD"}
        </span>
      )}
    </div>
  );
}

/* ─────────────────────────── player avatar ─────────────────────── */

export function PlayerAvatar({
  player,
  size = 40,
  className = "",
}: {
  player: { fullName?: string; displayName?: string; profileImageUrl?: string } | null | undefined;
  size?: number;
  className?: string;
}) {
  const dim = `${size}px`;
  if (player?.profileImageUrl) {
    return (
      <img
        src={player.profileImageUrl}
        alt={player.fullName ?? "Player"}
        loading="lazy"
        className={`rounded-full border-2 border-slate-700 object-cover ${className}`}
        style={{ width: dim, height: dim }}
      />
    );
  }
  const source = player?.displayName ?? player?.fullName ?? "?";
  const initials =
    source
      .split(" ")
      .map((s) => s[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  return (
    <div
      className={`grid place-items-center rounded-full border-2 border-slate-700 bg-gradient-to-br from-slate-700 to-slate-900 font-display text-white ${className}`}
      style={{ width: dim, height: dim, fontSize: size * 0.42 }}
    >
      {initials}
    </div>
  );
}

/* ─────────────────────────── section header ────────────────────── */

export function SectionHeader({
  eyebrow,
  title,
  children,
  action,
}: {
  eyebrow?: string;
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-amber-400/80">
            {eyebrow}
          </p>
        )}
        <h2 className="font-display text-2xl uppercase tracking-wider text-white sm:text-3xl">
          {title}
        </h2>
        {children && <p className="mt-1 text-sm text-slate-400">{children}</p>}
      </div>
      {action}
    </div>
  );
}
