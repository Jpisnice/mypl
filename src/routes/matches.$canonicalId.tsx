import { createFileRoute, Link } from "@tanstack/react-router";
import { usePaginatedQuery, useQuery } from "convex/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import {
  eventTypeBadgeClass,
  formatEventTime,
  useLiveMatchEvents,
} from "~/hooks/useLiveMatchEvents";
import { FavoriteToggle } from "~/components/FavoriteToggle";

export const Route = createFileRoute("/matches/$canonicalId")({
  component: MatchPage,
});

/* ───────────────────────────── types ───────────────────────────── */

type TeamLite = {
  canonicalId: string;
  name: string;
  shortName?: string;
  abbr?: string;
  slug: string;
  primaryColor?: string;
  secondaryColor?: string;
};

type PlayerLite = {
  canonicalId: string;
  fullName: string;
  displayName?: string;
  slug: string;
  primaryRole?: string;
  isOverseas?: boolean;
  profileImageUrl?: string;
};

type CricbuzzInningsScore = {
  runs: number;
  wickets: number;
  oversDisplay: string;
  state?: string;
  inningsId?: number;
  battingTeamShortName?: string;
};

type ProjectionPayload = {
  scoreline?: string;
  statusText?: string;
  inningsLine?: string;
  cricbuzzMini?: {
    inningsScores?: CricbuzzInningsScore[];
    matchStatus?: string;
  } | null;
};

type BallEventDoc = {
  _id: string;
  matchId: string;
  inningsNumber: number;
  seq: number;
  overNumber: number;
  ballInOver: number;
  totalRuns: number;
  batRuns: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  isWicket: boolean;
  dismissalType?: string;
  shortText?: string;
  strikerPlayerId?: string;
  bowlerPlayerId?: string;
};

type InningsDoc = {
  _id: string;
  matchId: string;
  number: number;
  battingTeamId: string;
  bowlingTeamId: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: number;
  runRate?: number;
  requiredRunRate?: number;
  targetRuns?: number;
  state?: string;
};

/* ───────────────────────── helpers / styling ───────────────────── */

const TEAM_FALLBACK = "#1e293b";

function teamAbbr(t?: TeamLite | null) {
  if (!t) return "—";
  return t.abbr || t.shortName?.slice(0, 3).toUpperCase() || t.name.slice(0, 3).toUpperCase();
}

function teamColors(t?: TeamLite | null) {
  return {
    primary: t?.primaryColor || TEAM_FALLBACK,
    secondary: t?.secondaryColor || "#ffffff",
  };
}

function oversDisplayFromBalls(legalBalls: number) {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

/**
 * Per-ball runs delivered. The ingested `totalRuns` field is actually the
 * cumulative team total at that ball (IPLT20 feed quirk), so compute the real
 * per-delivery value from the constituent parts.
 */
function perBallRuns(b: BallEventDoc): number {
  return b.batRuns + b.wides + b.noBalls + b.byes + b.legByes;
}

function isLegalDelivery(b: BallEventDoc): boolean {
  return b.wides === 0 && b.noBalls === 0;
}

/** Color a ball-strip cell by its outcome. */
function ballCellClass(b: BallEventDoc | null | undefined) {
  if (!b) return "border-slate-700/40 bg-slate-900/40 text-slate-600";
  if (b.isWicket) return "border-rose-400/70 bg-rose-600 text-white shadow-lg shadow-rose-900/40";
  if (b.batRuns === 6) return "border-violet-300/70 bg-violet-600 text-white shadow-lg shadow-violet-900/40";
  if (b.batRuns === 4) return "border-emerald-300/70 bg-emerald-600 text-white shadow-lg shadow-emerald-900/40";
  if (b.wides > 0) return "border-amber-300/70 bg-amber-500/90 text-slate-900";
  if (b.noBalls > 0) return "border-orange-300/70 bg-orange-500/90 text-slate-900";
  if (perBallRuns(b) === 0) return "border-slate-600 bg-slate-800 text-slate-300";
  return "border-sky-300/60 bg-sky-700/80 text-white";
}

function ballGlyph(b: BallEventDoc | null | undefined) {
  if (!b) return "";
  if (b.isWicket) return "W";
  if (b.batRuns === 6) return "6";
  if (b.batRuns === 4) return "4";
  if (b.wides > 0) return b.wides > 1 ? `${b.wides}wd` : "wd";
  if (b.noBalls > 0) return "nb";
  if (b.byes > 0 || b.legByes > 0) return `${perBallRuns(b)}${b.legByes > 0 ? "lb" : "b"}`;
  return String(perBallRuns(b));
}

function statusPill(status: string) {
  const s = status.toLowerCase();
  if (s === "live") return { label: "LIVE", cls: "bg-rose-600 text-white live-halo" };
  if (s === "toss") return { label: "TOSS", cls: "bg-amber-500 text-slate-950" };
  if (s === "innings_break")
    return { label: "INNINGS BREAK", cls: "bg-indigo-600 text-white" };
  if (s === "completed") return { label: "RESULT", cls: "bg-emerald-600 text-white" };
  if (s === "scheduled") return { label: "UPCOMING", cls: "bg-slate-700 text-slate-100" };
  if (s === "delayed") return { label: "DELAYED", cls: "bg-orange-600 text-white" };
  if (s === "abandoned") return { label: "ABANDONED", cls: "bg-slate-600 text-white" };
  return { label: status.toUpperCase(), cls: "bg-slate-700 text-white" };
}

/** Animate a value when it changes (for run/wicket pulses). */
function usePulseOnChange<T>(value: T) {
  const [pulse, setPulse] = useState(false);
  const last = useRef(value);
  useEffect(() => {
    if (last.current !== value) {
      last.current = value;
      setPulse(true);
      const t = setTimeout(() => setPulse(false), 600);
      return () => clearTimeout(t);
    }
  }, [value]);
  return pulse;
}

function useCountdown(toMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const diff = Math.max(0, toMs - now);
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return { d, h, m, s, done: diff === 0 };
}

/* ─────────────────────────── page root ─────────────────────────── */

function MatchPage() {
  const { canonicalId } = Route.useParams();
  const match = useQuery(api.queries.getMatchByCanonicalId, { canonicalId });
  const teams = useQuery(api.queries.getMatchTeams, { canonicalId });
  const projection = useQuery(api.queries.getLiveProjection, { canonicalId });
  const liveEvents = useLiveMatchEvents(canonicalId, 60);

  const [tab, setTab] = useState<"summary" | "scorecard" | "commentary" | "events">("summary");
  const [innings, setInnings] = useState(1);

  const paginated = usePaginatedQuery(
    api.queries.listCommentary,
    match ? { matchId: match.canonicalId } : "skip",
    { initialNumItems: 30 },
  );

  if (match === undefined || teams === undefined) {
    return <SkeletonHero />;
  }
  if (match === null) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8">
        <p className="text-slate-300">Match not found.</p>
        <Link to="/" className="mt-2 inline-block text-amber-400 underline">
          ← Back home
        </Link>
      </div>
    );
  }

  const home = teams?.home ?? null;
  const away = teams?.away ?? null;
  const payload = (projection?.payload ?? null) as ProjectionPayload | null;

  return (
    <div className="space-y-6">
      <Link to="/" className="text-sm text-slate-400 hover:text-amber-300">
        ← Back
      </Link>

      <MatchHero
        match={match}
        home={home}
        away={away}
        projection={payload}
      />

      {/* Tabs */}
      <nav className="flex gap-1 overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/40 p-1">
        {(["summary", "scorecard", "commentary", "events"] as const).map((t) => {
          const active = tab === t;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`relative flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold uppercase tracking-wider transition ${
                active
                  ? "bg-gradient-to-b from-amber-400/95 to-amber-500/95 text-slate-950 shadow-md shadow-amber-900/30"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
              }`}
            >
              {t === "events" ? "Live feed" : t}
              {t === "events" && liveEvents && liveEvents.length > 0 && (
                <span className="ml-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-950/30 px-1.5 text-[10px] font-bold">
                  {liveEvents.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {tab === "summary" && (
        <SummaryTab
          matchId={match.canonicalId}
          home={home}
          away={away}
          projection={payload}
          status={match.status}
          scheduledStartAt={match.scheduledStartAt}
        />
      )}

      {tab === "scorecard" && (
        <ScorecardTab
          matchId={match.canonicalId}
          innings={innings}
          onInningsChange={setInnings}
          home={home}
          away={away}
        />
      )}

      {tab === "commentary" && (
        <CommentaryTab
          matchId={match.canonicalId}
          paginated={paginated}
        />
      )}

      {tab === "events" && (
        <EventsTab events={liveEvents ?? null} />
      )}
    </div>
  );
}

/* ────────────────────────── HERO BANNER ────────────────────────── */

function MatchHero({
  match,
  home,
  away,
  projection,
}: {
  match: { canonicalId: string; displayTitle?: string; status: string; scheduledStartAt: number };
  home: TeamLite | null;
  away: TeamLite | null;
  projection: ProjectionPayload | null;
}) {
  const homeC = teamColors(home);
  const awayC = teamColors(away);
  const pill = statusPill(match.status);
  const innings = projection?.cricbuzzMini?.inningsScores ?? [];

  // Try to map innings to home/away by short name match.
  const findScoreFor = (t: TeamLite | null): CricbuzzInningsScore | null => {
    if (!t) return null;
    const abbr = teamAbbr(t);
    return (
      innings.find(
        (i) =>
          i.battingTeamShortName?.toUpperCase() === abbr ||
          i.battingTeamShortName?.toUpperCase() === t.shortName?.toUpperCase(),
      ) ?? null
    );
  };
  const homeScore = findScoreFor(home);
  const awayScore = findScoreFor(away);

  // Fallbacks: if mapping fails but we have N innings, assign by order
  const fallback = (idx: number) => innings[idx] ?? null;
  const hScore = homeScore ?? (innings.length === 1 ? null : fallback(0));
  const aScore = awayScore ?? (innings.length === 1 ? fallback(0) : fallback(1));

  return (
    <section
      className="hero-field match-grain relative overflow-hidden rounded-3xl border border-slate-800/80 px-6 py-8 sm:px-10 sm:py-10"
      style={
        {
          ["--team-home" as string]: homeC.primary,
          ["--team-away" as string]: awayC.primary,
        } as React.CSSProperties
      }
    >
      {/* Top row: status + favorite */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] ${pill.cls}`}
          >
            {match.status === "live" && (
              <span className="h-2 w-2 rounded-full bg-white" />
            )}
            {pill.label}
          </span>
          {projection?.statusText && projection.statusText !== "—" && (
            <span className="text-xs uppercase tracking-wider text-slate-300/80">
              {projection.statusText}
            </span>
          )}
        </div>
        <FavoriteToggle kind="match" refCanonicalId={match.canonicalId} />
      </div>

      {/* Title */}
      <h1 className="mt-3 font-display text-3xl uppercase tracking-[0.04em] text-white sm:text-4xl">
        {match.displayTitle ?? "Match"}
      </h1>
      <p className="mt-1 text-xs uppercase tracking-[0.18em] text-slate-400">
        {new Date(match.scheduledStartAt).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        })}{" "}
        IST
      </p>

      {/* Versus block */}
      <div className="mt-8 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-6">
        <TeamColumn team={home} score={hScore} side="home" />
        <div className="flex flex-col items-center gap-1">
          <span className="font-display text-3xl uppercase tracking-widest text-slate-500 sm:text-5xl">
            vs
          </span>
          <div
            className="h-px w-12 sm:w-16"
            style={{
              background: `linear-gradient(90deg, ${homeC.primary}, ${awayC.primary})`,
            }}
          />
        </div>
        <TeamColumn team={away} score={aScore} side="away" />
      </div>

      {/* Scoreline strip */}
      {projection?.scoreline && projection.scoreline !== "—" && (
        <div className="mt-8 rounded-xl border border-slate-700/60 bg-slate-950/60 px-4 py-3 backdrop-blur">
          <p className="font-mono text-sm text-slate-300 sm:text-base">
            <span className="mr-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-400/80">
              Scoreline
            </span>
            {projection.scoreline}
          </p>
        </div>
      )}
    </section>
  );
}

function TeamColumn({
  team,
  score,
  side,
}: {
  team: TeamLite | null;
  score: CricbuzzInningsScore | null;
  side: "home" | "away";
}) {
  const colors = teamColors(team);
  const runsPulse = usePulseOnChange(score?.runs ?? null);
  const wicketPulse = usePulseOnChange(score?.wickets ?? null);

  return (
    <div
      className={`flex flex-col gap-3 ${side === "away" ? "items-end text-right" : "items-start text-left"}`}
      style={{ ["--team-accent" as string]: colors.primary } as React.CSSProperties}
    >
      <div className={`flex items-center gap-3 ${side === "away" ? "flex-row-reverse" : ""}`}>
        <TeamCrest team={team} size={64} />
        <div>
          <div className="font-display text-2xl uppercase leading-none tracking-wider text-white sm:text-3xl">
            {teamAbbr(team)}
          </div>
          <div className="text-[11px] uppercase tracking-[0.18em] text-slate-400">
            {team?.name ?? "TBD"}
          </div>
        </div>
      </div>

      {score ? (
        <div className={`${side === "away" ? "text-right" : "text-left"}`}>
          <div className="flex items-baseline gap-2">
            <span
              className={`font-display text-5xl leading-none text-white sm:text-6xl ${runsPulse ? "score-digit-pulse" : ""}`}
              style={{ textShadow: `0 0 24px ${colors.primary}55` }}
            >
              {score.runs}
            </span>
            <span
              className={`font-display text-2xl text-slate-400 sm:text-3xl ${wicketPulse ? "score-digit-pulse" : ""}`}
            >
              /{score.wickets}
            </span>
          </div>
          <div className="mt-1 font-mono text-xs uppercase tracking-wider text-slate-400">
            {score.oversDisplay} ov{score.state ? ` · ${score.state}` : ""}
          </div>
        </div>
      ) : (
        <div className="font-mono text-xs uppercase tracking-wider text-slate-500">
          Yet to bat
        </div>
      )}
    </div>
  );
}

/** Distinctive colored crest using team primaryColor + initials. */
function TeamCrest({ team, size = 56 }: { team: TeamLite | null; size?: number }) {
  const colors = teamColors(team);
  const abbr = teamAbbr(team);
  const dim = `${size}px`;
  return (
    <div
      className="crest-ring grid place-items-center rounded-2xl p-[2px]"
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
          className="font-display text-lg leading-none tracking-wider text-white"
          style={{ textShadow: "0 1px 2px rgba(0,0,0,0.6)" }}
        >
          {abbr}
        </span>
      </div>
    </div>
  );
}

/* ───────────────────────────── SUMMARY ─────────────────────────── */

function SummaryTab({
  matchId,
  home,
  away,
  projection,
  status,
  scheduledStartAt,
}: {
  matchId: string;
  home: TeamLite | null;
  away: TeamLite | null;
  projection: ProjectionPayload | null;
  status: string;
  scheduledStartAt: number;
}) {
  const cur = useQuery(api.queries.listScorecard, {
    matchId,
    inningsNumber: detectCurrentInnings(projection),
  });

  const innings = (cur?.innings?.[0] ?? null) as InningsDoc | null;
  const recentBalls = ((cur?.recentBalls ?? []) as BallEventDoc[]).slice().sort(
    (a, b) => a.seq - b.seq,
  );
  const battingTeam = innings
    ? home && innings.battingTeamId === home.canonicalId
      ? home
      : away && innings.battingTeamId === away.canonicalId
        ? away
        : null
    : null;
  const bowlingTeam = innings
    ? battingTeam === home
      ? away
      : home
    : null;

  if (status === "scheduled") {
    return (
      <UpcomingPanel
        scheduledStartAt={scheduledStartAt}
        home={home}
        away={away}
      />
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* Left + center: Live score */}
      <div className="space-y-4 lg:col-span-2">
        <LiveScorePanel
          innings={innings}
          battingTeam={battingTeam}
          bowlingTeam={bowlingTeam}
        />
        <CurrentOverTracker
          balls={recentBalls}
          battingTeam={battingTeam}
          bowlingTeam={bowlingTeam}
        />
        <RecentBalls balls={recentBalls} excludeOver={currentOverNumber(recentBalls)} />
      </div>

      {/* Right: side panel */}
      <aside className="space-y-4">
        <AtCreasePanel
          matchId={matchId}
          balls={recentBalls}
        />
        <KeyStatsPanel innings={innings} />
      </aside>
    </div>
  );
}

function detectCurrentInnings(projection: ProjectionPayload | null): number {
  const innings = projection?.cricbuzzMini?.inningsScores;
  if (!innings || innings.length === 0) return 1;
  return innings.length >= 2 ? 2 : 1;
}

function UpcomingPanel({
  scheduledStartAt,
  home,
  away,
}: {
  scheduledStartAt: number;
  home: TeamLite | null;
  away: TeamLite | null;
}) {
  const c = useCountdown(scheduledStartAt);
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-8 text-center">
      <p className="text-xs uppercase tracking-[0.25em] text-slate-400">First ball in</p>
      <div className="mt-4 grid grid-cols-4 gap-3 sm:gap-6">
        {[
          { label: "Days", value: c.d },
          { label: "Hrs", value: c.h },
          { label: "Min", value: c.m },
          { label: "Sec", value: c.s },
        ].map((b) => (
          <div
            key={b.label}
            className="rounded-xl border border-slate-800 bg-slate-950/60 px-2 py-3"
          >
            <div className="font-display text-4xl text-white sm:text-5xl">
              {String(b.value).padStart(2, "0")}
            </div>
            <div className="mt-1 text-[10px] uppercase tracking-widest text-slate-400">
              {b.label}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-6 flex items-center justify-center gap-4 text-slate-400">
        <TeamCrest team={home} size={40} />
        <span className="font-display text-xl tracking-widest text-slate-500">VS</span>
        <TeamCrest team={away} size={40} />
      </div>
    </div>
  );
}

/* ───────────────────────── live score panel ────────────────────── */

function LiveScorePanel({
  innings,
  battingTeam,
  bowlingTeam,
}: {
  innings: InningsDoc | null;
  battingTeam: TeamLite | null;
  bowlingTeam: TeamLite | null;
}) {
  const colors = teamColors(battingTeam);
  const runsPulse = usePulseOnChange(innings?.runs ?? null);
  const wicketsPulse = usePulseOnChange(innings?.wickets ?? null);

  if (!innings) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
        <p className="text-slate-400">Live score will appear once play begins.</p>
      </div>
    );
  }

  const overs = oversDisplayFromBalls(innings.legalBalls);
  const totalLegalBalls = innings.legalBalls;
  const innings1Total = 120; // T20
  const ballsPct = Math.min(100, (totalLegalBalls / innings1Total) * 100);
  const wicketPct = Math.min(100, (innings.wickets / 10) * 100);

  return (
    <div
      className="match-grain relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 to-slate-950 p-6"
      style={{ ["--team-accent" as string]: colors.primary } as React.CSSProperties}
    >
      <div
        aria-hidden
        className="absolute -top-16 -right-10 h-48 w-48 rounded-full opacity-30 blur-3xl"
        style={{ background: colors.primary }}
      />
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <TeamCrest team={battingTeam} size={48} />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-400/80">
              Batting
            </div>
            <div className="font-display text-2xl uppercase tracking-wider text-white">
              {battingTeam?.name ?? "—"}
            </div>
          </div>
        </div>
        {bowlingTeam && (
          <div className="text-right">
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
              Bowling
            </div>
            <div className="flex items-center justify-end gap-2 text-slate-200">
              <span className="font-display text-lg tracking-wider">
                {bowlingTeam.name}
              </span>
              <TeamCrest team={bowlingTeam} size={28} />
            </div>
          </div>
        )}
      </div>

      {/* Big score */}
      <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span
          className={`font-display text-7xl leading-none text-white sm:text-8xl ${runsPulse ? "score-digit-pulse" : ""}`}
          style={{ textShadow: `0 0 30px ${colors.primary}66` }}
        >
          {innings.runs}
        </span>
        <span
          className={`font-display text-4xl text-slate-400 sm:text-5xl ${wicketsPulse ? "score-digit-pulse" : ""}`}
        >
          /{innings.wickets}
        </span>
        <span className="ml-2 font-mono text-lg text-slate-300">
          ({overs} ov)
        </span>
      </div>

      {/* Inline mini-stats */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Run rate" value={(innings.runRate ?? 0).toFixed(2)} accent={colors.primary} />
        {innings.requiredRunRate !== undefined && innings.requiredRunRate > 0 && (
          <Stat
            label="Req. RR"
            value={innings.requiredRunRate.toFixed(2)}
            accent="#fb7185"
          />
        )}
        {innings.targetRuns !== undefined && innings.targetRuns > 0 && (
          <Stat label="Target" value={String(innings.targetRuns)} accent="#fbbf24" />
        )}
        <Stat label="Extras" value={String(innings.extras)} />
      </div>

      {/* Overs progress bar */}
      <div className="mt-6">
        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          <span>Innings progress</span>
          <span className="font-mono text-slate-300">
            {overs} / 20.0
          </span>
        </div>
        <div className="pitch-stripes mt-2 h-3 w-full overflow-hidden rounded-full border border-slate-800 bg-slate-950">
          <div
            className="relative h-full rounded-full transition-all duration-700"
            style={{
              width: `${ballsPct}%`,
              background: `linear-gradient(90deg, ${colors.primary}, color-mix(in srgb, ${colors.primary} 60%, #fff))`,
              boxShadow: `0 0 14px ${colors.primary}88`,
            }}
          >
            <span className="absolute right-0 top-1/2 h-3 w-1 -translate-y-1/2 rounded-full bg-white/90" />
          </div>
        </div>

        {/* Wickets dots */}
        <div className="mt-3 flex items-center gap-1.5">
          <span className="mr-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            Wickets
          </span>
          {Array.from({ length: 10 }).map((_, i) => {
            const fallen = i < innings.wickets;
            return (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full transition ${
                  fallen
                    ? "bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.7)]"
                    : "bg-slate-700"
                }`}
                aria-label={fallen ? "wicket fallen" : "wicket remaining"}
              />
            );
          })}
          <span className="ml-2 font-mono text-xs text-slate-400">
            {10 - innings.wickets} left
          </span>
        </div>

        {/* Wicket bar */}
        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-rose-500 to-rose-600 transition-all duration-700"
            style={{ width: `${wicketPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
      <div className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        {label}
      </div>
      <div
        className="mt-0.5 font-display text-2xl tracking-wider text-white"
        style={accent ? { color: accent } : undefined}
      >
        {value}
      </div>
    </div>
  );
}

/* ─────────────────────────── current over ──────────────────────── */

function currentOverNumber(balls: BallEventDoc[]): number | null {
  if (!balls.length) return null;
  return Math.max(...balls.map((b) => b.overNumber));
}

/**
 * The marquee "Current over" tracker — six cricket-ball pips that fill in as
 * the over progresses, with running over total, bowler, and outcome glyphs.
 */
function CurrentOverTracker({
  balls,
  battingTeam,
  bowlingTeam,
}: {
  balls: BallEventDoc[];
  battingTeam: TeamLite | null;
  bowlingTeam: TeamLite | null;
}) {
  const overNum = currentOverNumber(balls);
  const overBalls = useMemo(
    () =>
      overNum !== null
        ? balls
            .filter((b) => b.overNumber === overNum)
            .sort((a, b) => a.seq - b.seq)
        : [],
    [balls, overNum],
  );
  const overTotal = overBalls.reduce((a, b) => a + perBallRuns(b), 0);
  const wkts = overBalls.filter((b) => b.isWicket).length;
  const legalBowled = overBalls.filter(isLegalDelivery).length;
  const ballsPulse = usePulseOnChange(overBalls.length);
  const totalPulse = usePulseOnChange(overTotal);

  // Bowler name from latest ball's payload (we already pass strikerName etc. in
  // matchEventLog, but on the ball doc we only have the ID — fetch real name).
  const lastBowlerId = overBalls[overBalls.length - 1]?.bowlerPlayerId;
  const players = useQuery(
    api.queries.getPlayersByIds,
    lastBowlerId ? { canonicalIds: [lastBowlerId] } : "skip",
  );
  const bowler = (players?.[0] as PlayerLite | undefined) ?? null;

  // Build a 6-slot view with placeholders padded for upcoming legal deliveries
  // that haven't been bowled yet. Wides/no-balls don't consume a legal slot.
  const slots: Array<BallEventDoc | null> = [];
  let legalIdx = 0;
  for (const b of overBalls) {
    if (isLegalDelivery(b)) {
      slots[legalIdx] = b;
      legalIdx += 1;
    }
  }
  const extras = overBalls.filter((b) => !isLegalDelivery(b));
  while (slots.length < 6) slots.push(null);

  if (overNum === null) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 text-slate-400">
        Awaiting first over…
      </div>
    );
  }

  const accent = teamColors(bowlingTeam).primary;

  return (
    <div
      className="match-grain relative overflow-hidden rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-5"
      style={{ ["--team-accent" as string]: accent } as React.CSSProperties}
    >
      <div
        aria-hidden
        className="absolute -top-20 -left-10 h-48 w-48 rounded-full opacity-20 blur-3xl"
        style={{ background: accent }}
      />

      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-full border border-amber-400/40 bg-amber-400/10 font-display text-lg text-amber-300">
            {overNum}
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-400/80">
              Current over
            </div>
            <div className="text-sm text-slate-200">
              {bowler ? (
                <>
                  <span className="text-slate-500">to bowl ·</span>{" "}
                  <Link
                    to="/players/$slug"
                    params={{ slug: bowler.slug }}
                    className="font-semibold text-white hover:text-amber-200"
                  >
                    {bowler.displayName ?? bowler.fullName}
                  </Link>
                </>
              ) : (
                <span className="text-slate-500">Bowler —</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`rounded-lg border border-amber-400/30 bg-slate-950/60 px-3 py-1 ${totalPulse ? "score-digit-pulse" : ""}`}>
            <span className="font-display text-xl tracking-wider text-amber-300">{overTotal}</span>
            <span className="ml-1 text-[10px] uppercase tracking-widest text-slate-400">runs</span>
          </span>
          {wkts > 0 && (
            <span className="rounded-lg border border-rose-500/40 bg-rose-600/20 px-3 py-1">
              <span className="font-display text-xl text-rose-300">{wkts}</span>
              <span className="ml-1 text-[10px] uppercase tracking-widest text-rose-200/80">wkt</span>
            </span>
          )}
          {extras.length > 0 && (
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-amber-300">
              +{extras.length} extra
            </span>
          )}
        </div>
      </div>

      {/* Cricket-ball strip */}
      <div className="mt-5">
        <div className="flex flex-wrap items-end gap-2 sm:gap-3">
          {slots.map((b, i) => (
            <CricketBallPip
              key={`${overNum}-${i}-${b?._id ?? "empty"}`}
              ball={b}
              index={i}
              justArrived={ballsPulse && i === legalBowled - 1}
            />
          ))}
        </div>

        {/* Extras lane — wides / no-balls don't sit in the 6 legal slots */}
        {extras.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-dashed border-slate-800 pt-3">
            <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
              Extras this over
            </span>
            {extras.map((b) => (
              <CricketBallPip key={b._id} ball={b} index={-1} small />
            ))}
          </div>
        )}

        {/* Footer: legal-balls progress */}
        <div className="mt-4 flex items-center gap-3">
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400">
            Legal balls
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${(legalBowled / 6) * 100}%`,
                background: `linear-gradient(90deg, ${accent}, color-mix(in srgb, ${accent} 50%, #fff))`,
                boxShadow: `0 0 12px ${accent}77`,
              }}
            />
          </div>
          <span className="font-mono text-xs text-slate-300">{legalBowled}/6</span>
        </div>

        {/* Tiny batting/bowling crest stamp */}
        {(battingTeam || bowlingTeam) && (
          <div className="mt-4 flex items-center justify-between text-[10px] uppercase tracking-widest text-slate-500">
            <div className="flex items-center gap-2">
              {battingTeam && <TeamCrest team={battingTeam} size={20} />}
              <span>{battingTeam?.name ?? ""} batting</span>
            </div>
            {bowlingTeam && (
              <div className="flex items-center gap-2">
                <span>{bowlingTeam.name} bowling</span>
                <TeamCrest team={bowlingTeam} size={20} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * A single ball pip styled like a cricket ball — leather red/sky/violet/etc.
 * with a subtle stitched seam (CSS) and outcome glyph.
 */
function CricketBallPip({
  ball,
  index,
  small,
  justArrived,
}: {
  ball: BallEventDoc | null;
  index: number;
  small?: boolean;
  justArrived?: boolean;
}) {
  const size = small ? "h-9 w-9 text-xs" : "h-14 w-14 text-base";
  if (!ball) {
    return (
      <div className={`relative ${size} rounded-full border border-dashed border-slate-700 bg-slate-900/40`}>
        <span className="absolute inset-0 grid place-items-center font-mono text-xs text-slate-600">
          {index + 1}
        </span>
      </div>
    );
  }
  const cls = ballCellClass(ball);
  const glyph = ballGlyph(ball);
  return (
    <div
      title={ball.shortText ?? `${perBallRuns(ball)} run${perBallRuns(ball) === 1 ? "" : "s"}`}
      className={`relative ${size} ${cls} grid place-items-center overflow-hidden rounded-full border-2 font-display tracking-wider transition-transform hover:-translate-y-0.5 hover:scale-105 ${
        justArrived ? "score-digit-pulse" : ""
      }`}
      style={{ animation: justArrived ? undefined : "tick-in 0.45s ease both" }}
    >
      {/* Stitched seam */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-1 left-1/2 -translate-x-1/2 border-l border-dashed border-white/35"
      />
      {/* Highlight gloss */}
      <span
        aria-hidden
        className="pointer-events-none absolute -top-1 left-1.5 h-3 w-3 rounded-full bg-white/30 blur-[3px]"
      />
      <span className="relative leading-none">{glyph}</span>
      {ball.isWicket && (
        <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-rose-700 text-[8px] font-bold text-white ring-2 ring-slate-950">
          !
        </span>
      )}
    </div>
  );
}

/* ─────────────────────────── recent balls ──────────────────────── */

function RecentBalls({
  balls,
  excludeOver,
}: {
  balls: BallEventDoc[];
  excludeOver?: number | null;
}) {
  const previous = balls.filter((b) =>
    excludeOver == null ? true : b.overNumber !== excludeOver,
  );
  if (!previous.length) return null;
  // Group by over
  const byOver = new Map<number, BallEventDoc[]>();
  for (const b of previous) {
    const arr = byOver.get(b.overNumber) ?? [];
    arr.push(b);
    byOver.set(b.overNumber, arr);
  }
  const overs = Array.from(byOver.entries()).sort((a, b) => b[0] - a[0]);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
      <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        Previous overs
      </h3>
      <div className="space-y-3">
        {overs.map(([overNum, arr]) => {
          const overTotal = arr.reduce((a, b) => a + perBallRuns(b), 0);
          const wickets = arr.filter((b) => b.isWicket).length;
          return (
            <div
              key={overNum}
              className="flex items-center gap-3 rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2"
            >
              <span className="w-12 shrink-0 font-mono text-xs text-slate-500">
                Ov {overNum}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {arr.map((b) => (
                  <span
                    key={b._id}
                    title={b.shortText ?? `${perBallRuns(b)} run${perBallRuns(b) === 1 ? "" : "s"}`}
                    className={`grid h-8 min-w-8 place-items-center rounded-full border px-2 font-display text-sm leading-none transition hover:scale-110 ${ballCellClass(b)}`}
                  >
                    {ballGlyph(b)}
                  </span>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2 text-[11px] uppercase tracking-widest text-slate-400">
                <span className="font-mono text-amber-300">{overTotal} runs</span>
                {wickets > 0 && (
                  <span className="rounded bg-rose-600/80 px-1.5 py-0.5 font-bold text-white">
                    {wickets}W
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────────────────── at-the-crease panel ─────────────────── */

function AtCreasePanel({
  matchId: _matchId,
  balls,
}: {
  matchId: string;
  balls: BallEventDoc[];
}) {
  const last = balls[balls.length - 1];
  const playerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of balls.slice(-12)) {
      if (b.strikerPlayerId) ids.add(b.strikerPlayerId);
      if (b.bowlerPlayerId) ids.add(b.bowlerPlayerId);
    }
    return Array.from(ids);
  }, [balls]);
  const players = useQuery(
    api.queries.getPlayersByIds,
    playerIds.length > 0 ? { canonicalIds: playerIds } : "skip",
  );
  const playerById = new Map<string, PlayerLite>(
    (players ?? []).map((p: PlayerLite) => [p.canonicalId, p] as const),
  );

  const striker = last?.strikerPlayerId ? playerById.get(last.strikerPlayerId) : null;
  const bowler = last?.bowlerPlayerId ? playerById.get(last.bowlerPlayerId) : null;

  if (!striker && !bowler) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
          At the crease
        </h3>
        <p className="text-sm text-slate-500">Awaiting first delivery…</p>
      </div>
    );
  }
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
      <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        At the crease
      </h3>
      <div className="space-y-3">
        {striker && (
          <PlayerRow
            player={striker}
            tag="On strike"
            tagColor="bg-amber-400 text-slate-950"
          />
        )}
        {bowler && (
          <PlayerRow
            player={bowler}
            tag="Bowling"
            tagColor="bg-rose-500 text-white"
          />
        )}
      </div>
    </div>
  );
}

function PlayerRow({
  player,
  tag,
  tagColor,
}: {
  player: PlayerLite;
  tag: string;
  tagColor: string;
}) {
  return (
    <Link
      to="/players/$slug"
      params={{ slug: player.slug }}
      className="group flex items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-950/40 p-2 transition hover:border-amber-500/40 hover:bg-slate-900"
    >
      <PlayerAvatar player={player} size={48} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold text-white group-hover:text-amber-200">
            {player.displayName ?? player.fullName}
          </span>
          {player.isOverseas && (
            <span title="Overseas player" className="text-xs">✈︎</span>
          )}
        </div>
        <div className="text-[11px] uppercase tracking-widest text-slate-500">
          {player.primaryRole ?? "Player"}
        </div>
      </div>
      <span
        className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-widest ${tagColor}`}
      >
        {tag}
      </span>
    </Link>
  );
}

function PlayerAvatar({ player, size = 40 }: { player: PlayerLite | null; size?: number }) {
  const dim = `${size}px`;
  if (player?.profileImageUrl) {
    return (
      <img
        src={player.profileImageUrl}
        alt={player.fullName}
        loading="lazy"
        className="rounded-full border-2 border-slate-700 object-cover"
        style={{ width: dim, height: dim }}
      />
    );
  }
  const initials =
    player?.fullName
      ?.split(" ")
      .map((s) => s[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() ?? "?";
  return (
    <div
      className="grid place-items-center rounded-full border-2 border-slate-700 bg-gradient-to-br from-slate-700 to-slate-900 font-display text-white"
      style={{ width: dim, height: dim, fontSize: size * 0.42 }}
    >
      {initials}
    </div>
  );
}

/* ───────────────────────── key stats panel ─────────────────────── */

function KeyStatsPanel({ innings }: { innings: InningsDoc | null }) {
  if (!innings) return null;
  const ballsRemaining = Math.max(0, 120 - innings.legalBalls);
  const oversRemaining = oversDisplayFromBalls(ballsRemaining);
  const projection =
    innings.legalBalls > 0
      ? Math.round((innings.runs / innings.legalBalls) * 120)
      : null;
  const required = (innings.targetRuns ?? 0) - innings.runs;
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
      <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        Key stats
      </h3>
      <ul className="space-y-2 text-sm">
        <li className="flex justify-between border-b border-slate-800/60 pb-2">
          <span className="text-slate-400">Overs left</span>
          <span className="font-mono text-slate-100">{oversRemaining}</span>
        </li>
        {projection !== null && innings.targetRuns === undefined && (
          <li className="flex justify-between border-b border-slate-800/60 pb-2">
            <span className="text-slate-400">Projected (20 ov)</span>
            <span className="font-mono text-amber-300">{projection}</span>
          </li>
        )}
        {required > 0 && (
          <li className="flex justify-between border-b border-slate-800/60 pb-2">
            <span className="text-slate-400">Need to win</span>
            <span className="font-mono text-rose-300">{required}</span>
          </li>
        )}
        <li className="flex justify-between border-b border-slate-800/60 pb-2">
          <span className="text-slate-400">Balls bowled</span>
          <span className="font-mono text-slate-100">{innings.legalBalls}</span>
        </li>
        <li className="flex justify-between">
          <span className="text-slate-400">Innings state</span>
          <span className="font-mono text-slate-100">{innings.state ?? "—"}</span>
        </li>
      </ul>
    </div>
  );
}

/* ─────────────────────────── scorecard tab ─────────────────────── */

function ScorecardTab({
  matchId,
  innings,
  onInningsChange,
  home,
  away,
}: {
  matchId: string;
  innings: number;
  onInningsChange: (n: number) => void;
  home: TeamLite | null;
  away: TeamLite | null;
}) {
  const data = useQuery(api.queries.listScorecard, { matchId, inningsNumber: innings });
  const inn = (data?.innings?.[0] ?? null) as InningsDoc | null;
  const balls = (data?.recentBalls ?? []) as BallEventDoc[];
  const battingTeam = inn
    ? home && inn.battingTeamId === home.canonicalId
      ? home
      : away
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[1, 2].map((n) => {
          const active = innings === n;
          const t = n === 1 ? home : away;
          const colors = teamColors(t);
          return (
            <button
              key={n}
              type="button"
              onClick={() => onInningsChange(n)}
              className={`flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition ${
                active
                  ? "border-transparent text-white"
                  : "border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-100"
              }`}
              style={
                active
                  ? {
                      background: `linear-gradient(135deg, ${colors.primary}, color-mix(in srgb, ${colors.primary} 50%, #000))`,
                      boxShadow: `0 4px 14px ${colors.primary}55`,
                    }
                  : undefined
              }
            >
              <TeamCrest team={t} size={20} />
              <span className="font-display tracking-wider">Innings {n}</span>
            </button>
          );
        })}
      </div>

      {data === undefined && (
        <p className="text-slate-500">Loading scorecard…</p>
      )}

      {data && !inn && (
        <p className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 text-slate-400">
          No data for this innings yet.
        </p>
      )}

      {inn && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <LiveScorePanel
              innings={inn}
              battingTeam={battingTeam}
              bowlingTeam={battingTeam === home ? away : home}
            />
            <CurrentOverTracker
              balls={balls.slice().sort((a, b) => a.seq - b.seq)}
              battingTeam={battingTeam}
              bowlingTeam={battingTeam === home ? away : home}
            />
            <RecentBalls
              balls={balls.slice().sort((a, b) => a.seq - b.seq)}
              excludeOver={currentOverNumber(balls)}
            />
          </div>
          <aside className="space-y-4">
            <KeyStatsPanel innings={inn} />
            <BreakdownPanel innings={inn} />
          </aside>
        </div>
      )}
    </div>
  );
}

function BreakdownPanel({ innings }: { innings: InningsDoc }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
      <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">
        Run breakdown
      </h3>
      <ul className="space-y-2 text-sm">
        <li className="flex items-center justify-between">
          <span className="text-slate-400">Off the bat</span>
          <span className="font-mono">{innings.runs - innings.extras}</span>
        </li>
        <li className="flex items-center justify-between">
          <span className="text-slate-400">Extras</span>
          <span className="font-mono text-amber-300">{innings.extras}</span>
        </li>
        <li className="flex items-center justify-between border-t border-slate-800 pt-2">
          <span className="text-slate-300">Total</span>
          <span className="font-display text-2xl text-white">{innings.runs}</span>
        </li>
      </ul>
    </div>
  );
}

/* ─────────────────────────── commentary tab ────────────────────── */

function CommentaryTab({
  matchId: _matchId,
  paginated,
}: {
  matchId: string;
  paginated: ReturnType<typeof usePaginatedQuery<typeof api.queries.listCommentary>>;
}) {
  const balls = paginated.results as BallEventDoc[];
  const playerIds = useMemo(() => {
    const ids = new Set<string>();
    for (const b of balls.slice(0, 60)) {
      if (b.strikerPlayerId) ids.add(b.strikerPlayerId);
      if (b.bowlerPlayerId) ids.add(b.bowlerPlayerId);
    }
    return Array.from(ids);
  }, [balls]);
  const players = useQuery(
    api.queries.getPlayersByIds,
    playerIds.length > 0 ? { canonicalIds: playerIds } : "skip",
  );
  const byId = new Map<string, PlayerLite>(
    (players ?? []).map((p: PlayerLite) => [p.canonicalId, p] as const),
  );

  if (paginated.status === "LoadingFirstPage") {
    return <p className="text-slate-500">Loading commentary…</p>;
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2">
        {balls.map((b) => {
          const striker = b.strikerPlayerId ? byId.get(b.strikerPlayerId) : null;
          const bowler = b.bowlerPlayerId ? byId.get(b.bowlerPlayerId) : null;
          return (
            <li
              key={b._id}
              className="tick-in flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-3"
            >
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border font-display text-base ${ballCellClass(b)}`}
              >
                {ballGlyph(b)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 text-[11px] uppercase tracking-widest text-slate-400">
                  <span className="font-mono text-amber-300">
                    {b.overNumber}.{b.ballInOver}
                  </span>
                  {bowler && (
                    <Link
                      to="/players/$slug"
                      params={{ slug: bowler.slug }}
                      className="hover:text-amber-200"
                    >
                      {bowler.displayName ?? bowler.fullName} →
                    </Link>
                  )}
                  {striker && (
                    <Link
                      to="/players/$slug"
                      params={{ slug: striker.slug }}
                      className="text-slate-300 hover:text-amber-200"
                    >
                      {striker.displayName ?? striker.fullName}
                    </Link>
                  )}
                </div>
                <p className="mt-1 text-sm text-slate-200">
                  {b.shortText ?? `${b.totalRuns} run${b.totalRuns === 1 ? "" : "s"}`}
                </p>
              </div>
              {(striker || bowler) && (
                <div className="hidden shrink-0 sm:flex sm:flex-col sm:items-end sm:gap-1">
                  {striker && <PlayerAvatar player={striker} size={28} />}
                  {bowler && <PlayerAvatar player={bowler} size={28} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {paginated.status === "CanLoadMore" && (
        <button
          type="button"
          className="w-full rounded-lg border border-amber-500/30 bg-amber-500/10 py-2 text-sm font-semibold uppercase tracking-widest text-amber-300 hover:bg-amber-500/20"
          onClick={() => void paginated.loadMore(30)}
        >
          Load earlier balls
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────── events tab ────────────────────────── */

function EventsTab({
  events,
}: {
  events: Array<{ seq: number; emittedAt: number; type: string; payload: unknown }> | null;
}) {
  if (events === null) return <p className="text-slate-500">Loading…</p>;
  if (events.length === 0) {
    return (
      <p className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 text-slate-400">
        No events captured yet.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-xs uppercase tracking-widest text-slate-400">
        Live ticker · ball-by-ball + status changes
      </p>
      <ul className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
        {events.map((ev) => {
          const payload = ev.payload as Record<string, unknown> | null;
          const short =
            typeof payload?.shortText === "string"
              ? payload.shortText
              : typeof payload?.tossDetails === "string"
                ? payload.tossDetails
                : typeof payload?.from === "string" && typeof payload?.to === "string"
                  ? `${payload.from} → ${payload.to}`
                  : null;
          const over =
            typeof payload?.overNumber === "number" && typeof payload?.ballInOver === "number"
              ? `${payload.overNumber}.${payload.ballInOver}`
              : null;
          return (
            <li
              key={ev.seq}
              className="tick-in flex gap-3 rounded-lg border border-slate-800/80 bg-slate-950/50 px-3 py-2 text-sm"
            >
              <span className="shrink-0 font-mono text-xs text-slate-500">
                {formatEventTime(ev.emittedAt)}
              </span>
              <span
                className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold uppercase ${eventTypeBadgeClass(ev.type)}`}
              >
                {ev.type.replace(/_/g, " ")}
              </span>
              <div className="min-w-0 flex-1 text-slate-300">
                {over && <span className="mr-2 font-mono text-amber-400/90">{over}</span>}
                <span className="text-slate-200">{short ?? "—"}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ───────────────────────────── skeleton ────────────────────────── */

function SkeletonHero() {
  return (
    <div className="space-y-6">
      <div className="h-8 w-24 animate-pulse rounded bg-slate-800/60" />
      <div className="hero-field h-72 animate-pulse rounded-3xl border border-slate-800/60" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-900/40 lg:col-span-2" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-900/40" />
      </div>
    </div>
  );
}
