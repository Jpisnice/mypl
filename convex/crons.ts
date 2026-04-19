import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "ensure-sources",
  { hourUTC: 4, minuteUTC: 0 },
  internal.seed.ensureSources,
  {},
);

crons.interval("discover-fixtures", { hours: 6 }, internal.discover.run, {});

/** Correlate IPL fixtures with Cricbuzz / ESPN ids for secondary live feeds (ball-by-ball needs `cricbuzzMatchId`). */
crons.interval("external-match-link", { minutes: 30 }, internal.externalMatchLink.run, {});

crons.interval("season-standings", { minutes: 15 }, internal.seasonPoller.tick, {});

/**
 * Pulls the season-wide live-matches feed every 30s. This is the single source
 * of self-healing: applyLiveMatchesBatch kickstarts matchPoller.tick for any
 * match that newly enters an active state, and the per-match pollers
 * self-reschedule from there. We deliberately do NOT also run a separate
 * livePromotionSweep — re-arming every active match every 30s on top of the
 * 4s self-reschedule just stacks duplicate ticks and floods _scheduled_functions.
 */
crons.interval("live-matches-sweep", { seconds: 30 }, internal.livePoller.sweep, {});

/**
 * Backup self-heal: every 5 minutes, re-arm matchPoller for any active match
 * whose self-reschedule chain has died (e.g. after a deploy or scheduler miss).
 * Runs much less often than the per-match tick interval so it never piles up.
 */
crons.interval("live-promotion-sweep", { minutes: 5 }, internal.derived.livePromotionSweep, {});

/** Bootstrap: make sure source rows + endpoint catalog exist on first deploy. */
crons.daily(
  "bootstrap-discover",
  { hourUTC: 5, minuteUTC: 0 },
  internal.discover.run,
  {},
);

export default crons;
