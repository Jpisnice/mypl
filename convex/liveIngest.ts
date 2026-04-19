import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { NormalizedMatchSummary } from "./scrapers/parsers/iplt20MatchSummary.js";
import type { CricbuzzMiniScoreNormalized } from "./scrapers/parsers/cricbuzzMiniScore.js";
import { parseCricbuzzCommentaryJson } from "./scrapers/parsers/cricbuzzCommentary.js";
import { parseIplt20InningsJson } from "./scrapers/parsers/iplt20Innings.js";

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

function n(v: unknown, def = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const x = Number(v);
    if (Number.isFinite(x)) return x;
  }
  return def;
}

async function nextSeqForMatch(
  ctx: MutationCtx,
  matchId: string,
  table: "scoreSnapshots" | "ballEvents" | "matchEventLog",
): Promise<number> {
  if (table === "matchEventLog") {
    const last = await ctx.db
      .query("matchEventLog")
      .withIndex("by_match_seq", (q) => q.eq("matchId", matchId))
      .order("desc")
      .first();
    return (last?.seq ?? 0) + 1;
  }
  if (table === "scoreSnapshots") {
    const last = await ctx.db
      .query("scoreSnapshots")
      .withIndex("by_match_seq", (q) => q.eq("matchId", matchId))
      .order("desc")
      .first();
    return (last?.seq ?? 0) + 1;
  }
  const last = await ctx.db
    .query("ballEvents")
    .withIndex("by_match_seq", (q) => q.eq("matchId", matchId))
    .order("desc")
    .first();
  return (last?.seq ?? 0) + 1;
}

function resolveBattingTeamId(
  summary: NormalizedMatchSummary,
  match: { homeTeamId: string; awayTeamId: string },
  inningsNumber: number,
): { battingTeamId: string; bowlingTeamId: string } {
  const raw = summary.raw;
  const extForInnings =
    s(raw[`${inningsNumber}BattingTeamID`]) ||
    (inningsNumber === 1 ? summary.firstBattingTeamId : undefined) ||
    (inningsNumber === 2 ? summary.secondBattingTeamId : undefined);

  let battingExt = extForInnings;
  if (!battingExt && inningsNumber === 1) battingExt = summary.firstBattingTeamId;
  if (!battingExt && inningsNumber === 2) {
    battingExt =
      summary.secondBattingTeamId ||
      (summary.firstBattingTeamId === summary.homeTeamExternalId
        ? summary.awayTeamExternalId
        : summary.homeTeamExternalId);
  }
  if (!battingExt && inningsNumber > 2) {
    const firstIsHome = summary.firstBattingTeamId === summary.homeTeamExternalId;
    const firstTeam = firstIsHome ? match.homeTeamId : match.awayTeamId;
    const batTeam =
      inningsNumber % 2 === 1
        ? firstTeam
        : firstTeam === match.homeTeamId
          ? match.awayTeamId
          : match.homeTeamId;
    const bowlTeam = batTeam === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
    return { battingTeamId: batTeam, bowlingTeamId: bowlTeam };
  }

  let battingTeamId = match.homeTeamId;
  if (battingExt === summary.awayTeamExternalId) battingTeamId = match.awayTeamId;
  else if (battingExt === summary.homeTeamExternalId) battingTeamId = match.homeTeamId;
  else {
    const label = summary.innings.find((i) => i.number === inningsNumber)?.teamLabel ?? "";
    const l = label.toLowerCase();
    if (l.includes(summary.homeTeamName.toLowerCase().slice(0, 4))) battingTeamId = match.homeTeamId;
    else if (l.includes(summary.awayTeamName.toLowerCase().slice(0, 4)))
      battingTeamId = match.awayTeamId;
  }

  const bowlingTeamId =
    battingTeamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
  return { battingTeamId, bowlingTeamId };
}

export const applyInningsFromSummary = internalMutation({
  args: {
    matchCanonicalId: v.string(),
    summary: v.any(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const summary = args.summary as NormalizedMatchSummary;
    if (!summary?.matchExternalId) return null;
    const match = await ctx.db
      .query("matches")
      .withIndex("by_canonicalId", (q) => q.eq("canonicalId", args.matchCanonicalId))
      .unique();
    if (!match) return null;

    for (const inn of summary.innings) {
      const { battingTeamId, bowlingTeamId } = resolveBattingTeamId(summary, match, inn.number);
      const canonicalId = `innings_${args.matchCanonicalId}_${inn.number}`;
      const isSuperOver = inn.number > 2;
      const row = {
        canonicalId,
        matchId: args.matchCanonicalId,
        number: inn.number,
        battingTeamId,
        bowlingTeamId,
        isSuperOver,
        runs: inn.runs,
        wickets: inn.wickets,
        legalBalls: Math.max(0, Math.floor(inn.overs * 6)),
        extras: 0,
        runRate: inn.runRate || undefined,
        state: inn.summary || undefined,
      };
      const existing = await ctx.db
        .query("innings")
        .withIndex("by_match_number", (q) =>
          q.eq("matchId", args.matchCanonicalId).eq("number", inn.number),
        )
        .unique();
      if (existing) {
        await ctx.db.patch(existing._id, {
          runs: row.runs,
          wickets: row.wickets,
          legalBalls: row.legalBalls,
          runRate: row.runRate,
          state: row.state,
          battingTeamId: row.battingTeamId,
          bowlingTeamId: row.bowlingTeamId,
        });
      } else {
        await ctx.db.insert("innings", row);
      }
    }
    return null;
  },
});

export const applyScoreSnapshotIfChanged = internalMutation({
  args: {
    matchCanonicalId: v.string(),
    summary: v.any(),
    cricbuzzMini: v.optional(v.any()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const summary = args.summary as NormalizedMatchSummary;
    const mini = args.cricbuzzMini as CricbuzzMiniScoreNormalized | null | undefined;
    const now = Date.now();

    if (!mini?.inningsScores?.length && (!summary?.innings || summary.innings.length === 0)) {
      return null;
    }

    const candidates: Array<{
      inningsNumber: number;
      runs: number;
      wickets: number;
      legalBalls: number;
      oversDisplay?: string;
      state?: string;
      currentBatters?: unknown;
      currentBowler?: unknown;
      target?: number;
    }> = [];

    if (mini?.inningsScores?.length) {
      for (const x of mini.inningsScores) {
        candidates.push({
          inningsNumber: x.inningsNumber || 1,
          runs: x.runs,
          wickets: x.wickets,
          legalBalls: x.legalBalls,
          oversDisplay: x.oversDisplay,
          state: x.state,
          currentBatters: mini.currentBatters,
          currentBowler: mini.currentBowler,
          target: mini.target,
        });
      }
    } else {
      for (const inn of summary.innings) {
        if (inn.runs === 0 && inn.wickets === 0 && !inn.summary?.trim()) continue;
        candidates.push({
          inningsNumber: inn.number,
          runs: inn.runs,
          wickets: inn.wickets,
          legalBalls: Math.max(0, Math.floor(inn.overs * 6)),
          oversDisplay: String(inn.overs),
          state: inn.summary,
        });
      }
    }

    for (const c of candidates) {
      const recent = await ctx.db
        .query("scoreSnapshots")
        .withIndex("by_match_seq", (q) => q.eq("matchId", args.matchCanonicalId))
        .order("desc")
        .take(100);
      const last = recent.find((x) => x.inningsNumber === c.inningsNumber);

      const same =
        last &&
        last.runs === c.runs &&
        last.wickets === c.wickets &&
        last.legalBalls === c.legalBalls &&
        (last.oversDisplay ?? "") === (c.oversDisplay ?? "");
      if (same) continue;

      const seq = await nextSeqForMatch(ctx, args.matchCanonicalId, "scoreSnapshots");
      await ctx.db.insert("scoreSnapshots", {
        canonicalId: `snap_${args.matchCanonicalId}_${c.inningsNumber}_${seq}`,
        matchId: args.matchCanonicalId,
        seq,
        inningsNumber: c.inningsNumber,
        runs: c.runs,
        wickets: c.wickets,
        legalBalls: c.legalBalls,
        oversDisplay: c.oversDisplay,
        state: c.state,
        currentBatters: c.currentBatters,
        currentBowler: c.currentBowler,
        target: c.target,
        capturedAt: now,
      });

      const evSeq = await nextSeqForMatch(ctx, args.matchCanonicalId, "matchEventLog");
      await ctx.db.insert("matchEventLog", {
        matchId: args.matchCanonicalId,
        seq: evSeq,
        emittedAt: now,
        type: "score_snapshot",
        payload: {
          inningsNumber: c.inningsNumber,
          runs: c.runs,
          wickets: c.wickets,
          oversDisplay: c.oversDisplay,
        },
      });
    }
    return null;
  },
});

async function appendMatchEventLog(
  ctx: MutationCtx,
  matchId: string,
  type: string,
  payload: Record<string, unknown>,
  emittedAt: number,
) {
  const seq = await nextSeqForMatch(ctx, matchId, "matchEventLog");
  await ctx.db.insert("matchEventLog", {
    matchId,
    seq,
    emittedAt,
    type,
    payload,
  });
}

/** Status / toss lifecycle — caller passes before/after status around applyMatchSummary. */
export const recordLifecycleEventIfChanged = internalMutation({
  args: {
    matchCanonicalId: v.string(),
    beforeStatus: v.string(),
    afterStatus: v.string(),
    tossDetails: v.optional(v.string()),
  },
  returns: v.object({ eventsEmitted: v.number() }),
  handler: async (ctx, args) => {
    const now = Date.now();
    let eventsEmitted = 0;

    if (args.beforeStatus !== args.afterStatus) {
      const payload = { from: args.beforeStatus, to: args.afterStatus };
      if (args.afterStatus === "innings_break") {
        await appendMatchEventLog(ctx, args.matchCanonicalId, "INNINGS_BREAK", payload, now);
      } else {
        await appendMatchEventLog(ctx, args.matchCanonicalId, "STATUS_CHANGE", payload, now);
      }
      eventsEmitted += 1;
    }

    const toss = args.tossDetails?.trim();
    if (toss) {
      const recent = await ctx.db
        .query("matchEventLog")
        .withIndex("by_match_seq", (q) => q.eq("matchId", args.matchCanonicalId))
        .order("desc")
        .take(60);
      const already = recent.some((row) => {
        if (row.type !== "TOSS") return false;
        const p = row.payload as Record<string, unknown> | undefined;
        return typeof p?.tossDetails === "string" && p.tossDetails === toss;
      });
      if (!already) {
        await appendMatchEventLog(
          ctx,
          args.matchCanonicalId,
          "TOSS",
          { tossDetails: toss },
          now,
        );
        eventsEmitted += 1;
      }
    }

    return { eventsEmitted };
  },
});

export const applyCricbuzzCommentaryDelta = internalMutation({
  args: {
    matchCanonicalId: v.string(),
    commentaryJson: v.string(),
  },
  returns: v.object({ newBalls: v.number() }),
  handler: async (ctx, args) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(args.commentaryJson) as unknown;
    } catch {
      return { newBalls: 0 };
    }

    const now = Date.now();
    const { items } = parseCricbuzzCommentaryJson(parsed, { tailSize: 80, observedAt: now });
    let newBalls = 0;

    for (const item of items) {
      const logType = item.eventType;
      const isNonBallCommentary = item.eventType === "OVER_BREAK";

      if (!isNonBallCommentary) {
        const canonicalId = `ball_${args.matchCanonicalId}_cb_${item.commId}`;
        const existing = await ctx.db
          .query("ballEvents")
          .withIndex("by_canonicalId", (q) => q.eq("canonicalId", canonicalId))
          .unique();
        if (existing) continue;

        const seq = await nextSeqForMatch(ctx, args.matchCanonicalId, "ballEvents");
        await ctx.db.insert("ballEvents", {
          canonicalId,
          matchId: args.matchCanonicalId,
          inningsNumber: item.inningsNumber,
          seq,
          overNumber: item.overNumber,
          ballInOver: item.ballInOver,
          legalBallIndex: seq,
          batRuns: item.batRuns,
          wides: item.wides,
          noBalls: item.noBalls,
          byes: item.byes,
          legByes: item.legByes,
          penaltyRuns: item.penaltyRuns,
          totalRuns: item.totalRuns,
          isWicket: item.isWicket,
          shortText: item.shortText.slice(0, 500) || undefined,
          sourceRefs: { cricbuzz: { commId: item.commId, event: item.cricbuzzEvent } },
          observedAt: now,
        });
        newBalls += 1;
      } else {
        const recent = await ctx.db
          .query("matchEventLog")
          .withIndex("by_match_seq", (q) => q.eq("matchId", args.matchCanonicalId))
          .order("desc")
          .take(80);
        const dup = recent.some((row) => {
          const p = row.payload as Record<string, unknown> | undefined;
          return p?.commId === item.commId && row.type === "OVER_BREAK";
        });
        if (dup) continue;
      }

      await appendMatchEventLog(
        ctx,
        args.matchCanonicalId,
        logType,
        {
          commId: item.commId,
          inningsNumber: item.inningsNumber,
          overNumber: item.overNumber,
          ballInOver: item.ballInOver,
          batRuns: item.batRuns,
          totalRuns: item.totalRuns,
          wides: item.wides,
          noBalls: item.noBalls,
          byes: item.byes,
          legByes: item.legByes,
          isFreeHit: item.isFreeHit,
          isWicket: item.isWicket,
          shortText: item.shortText.slice(0, 300),
          strikerName: item.strikerName,
          bowlerName: item.bowlerName,
        },
        now,
      );
    }
    return { newBalls };
  },
});

/**
 * Ingests ball events from one IPLT20 per-innings feed (`onScoring({"InningsN": ...})`).
 *
 * Cricbuzz's public commentary endpoint has been removed (returns 302/404 since 2026),
 * so this S3-hosted feed is now the canonical ball-by-ball source. The feed exposes
 * `OverHistory` (one row per delivery) which we map into the same `ballEvents` /
 * `matchEventLog` shape as the cricbuzz parser produced — so all downstream queries,
 * the live-events React hook, and the Live Events tab continue to work unchanged.
 */
export const applyIplt20InningsDelta = internalMutation({
  args: {
    matchCanonicalId: v.string(),
    inningsJson: v.string(),
  },
  returns: v.object({ newBalls: v.number() }),
  handler: async (ctx, args) => {
    const parsed = parseIplt20InningsJson(args.inningsJson, { tailSize: 240 });
    if (!parsed || parsed.items.length === 0) return { newBalls: 0 };

    const now = Date.now();
    let newBalls = 0;

    for (const item of parsed.items) {
      const canonicalId = `ball_${args.matchCanonicalId}_iplt20_${item.ballKey}`;
      const existing = await ctx.db
        .query("ballEvents")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", canonicalId))
        .unique();
      if (existing) continue;

      const seq = await nextSeqForMatch(ctx, args.matchCanonicalId, "ballEvents");
      await ctx.db.insert("ballEvents", {
        canonicalId,
        matchId: args.matchCanonicalId,
        inningsNumber: item.inningsNumber,
        seq,
        overNumber: item.overNumber,
        ballInOver: item.ballInOver,
        legalBallIndex: item.actualBallNo || seq,
        batRuns: item.batRuns,
        wides: item.wides,
        noBalls: item.noBalls,
        byes: item.byes,
        legByes: item.legByes,
        penaltyRuns: item.penaltyRuns,
        totalRuns: item.totalRuns,
        isWicket: item.isWicket,
        dismissedPlayerId: item.outBatsmanExternalId,
        shortText: item.shortText.slice(0, 500) || undefined,
        sourceRefs: {
          iplt20: {
            ballKey: item.ballKey,
            actualBallNo: item.actualBallNo,
            wicketType: item.wicketType,
            shotType: item.shotType,
            bowlerType: item.bowlerType,
          },
        },
        observedAt: now,
      });
      newBalls += 1;

      await appendMatchEventLog(
        ctx,
        args.matchCanonicalId,
        item.eventType,
        {
          source: "iplt20",
          ballKey: item.ballKey,
          inningsNumber: item.inningsNumber,
          overNumber: item.overNumber,
          ballInOver: item.ballInOver,
          batRuns: item.batRuns,
          totalRuns: item.totalRuns,
          wides: item.wides,
          noBalls: item.noBalls,
          byes: item.byes,
          legByes: item.legByes,
          isFreeHit: item.isFreeHit,
          isWicket: item.isWicket,
          shortText: item.shortText.slice(0, 300),
          strikerName: item.strikerName,
          bowlerName: item.bowlerName,
        },
        now,
      );
    }

    return { newBalls };
  },
});
