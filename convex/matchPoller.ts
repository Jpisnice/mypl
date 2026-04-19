import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { fetchEspnJson } from "./scrapers/lib/fetchEspnJson.js";
import { ladderFetchText, stripJsonp } from "./scrapers/lib/fetchLadder.js";
import { mergeLiveProjectionPayload } from "./scrapers/live/buildMergedLivePayload.js";
import { parseCricbuzzMiniScoreJson } from "./scrapers/parsers/cricbuzzMiniScore.js";
import { parseEspnMatchHomeJson } from "./scrapers/parsers/espnMatchHome.js";
import { parseMatchSummaryJson } from "./scrapers/parsers/iplt20MatchSummary.js";
import { cricbuzzUrls, espnUrls, iplt20Urls, knownSeriesIds } from "./scrapers/lib/urls.js";

function parseEnvMs(name: string, def: number): number {
  const raw = process.env[name];
  if (!raw) return def;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : def;
}

export const tick = internalAction({
  args: { matchCanonicalId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const match = await ctx.runQuery(api.queries.getMatchByCanonicalId, {
      canonicalId: args.matchCanonicalId,
    });
    if (!match || match.status === "completed" || match.status === "abandoned") {
      return null;
    }

    const liveTick = parseEnvMs("MATCH_TICK_MS", 4000);
    const preMatchTick = parseEnvMs("PRE_MATCH_TICK_MS", 300_000);
    const season = knownSeriesIds["2026"]?.iplt20Season ?? "2026";
    const mid = match.iplt20MatchId;
    if (!mid) {
      await ctx.scheduler.runAfter(60_000, internal.matchPoller.tick, {
        matchCanonicalId: args.matchCanonicalId,
      });
      return null;
    }

    const url = iplt20Urls.matchSummary(mid);
    const res = await ladderFetchText({ url, referer: iplt20Urls.home });

    if (!res.ok) {
      await ctx.scheduler.runAfter(30_000, internal.matchPoller.tick, {
        matchCanonicalId: args.matchCanonicalId,
      });
      return null;
    }

    if (res.status === 304 || !res.body) {
      const next =
        match.status === "live" || match.status === "toss" || match.status === "innings_break"
          ? liveTick
          : preMatchTick;
      await ctx.scheduler.runAfter(next, internal.matchPoller.tick, {
        matchCanonicalId: args.matchCanonicalId,
      });
      return null;
    }

    let data: unknown;
    try {
      data = JSON.parse(stripJsonp(res.body)) as unknown;
    } catch {
      await ctx.scheduler.runAfter(30_000, internal.matchPoller.tick, {
        matchCanonicalId: args.matchCanonicalId,
      });
      return null;
    }

    const { data: summary } = parseMatchSummaryJson(data);

    let cricbuzzMini: import("./scrapers/parsers/cricbuzzMiniScore.js").CricbuzzMiniScoreNormalized | null =
      null;
    if (match.cricbuzzMatchId && process.env.SKIP_CB_MINI_FETCH !== "1") {
      const cbUrl = cricbuzzUrls.miniScore(match.cricbuzzMatchId);
      const cbRes = await ladderFetchText({ url: cbUrl, referer: cricbuzzUrls.base });
      if (cbRes.ok && cbRes.status !== 304 && cbRes.body) {
        try {
          cricbuzzMini = parseCricbuzzMiniScoreJson(JSON.parse(cbRes.body) as unknown).data;
        } catch {
          /* optional secondary source */
        }
      }
    }

    let espnSnippet: import("./scrapers/parsers/espnMatchHome.js").EspnMatchHomeSnippet | null = null;
    if (match.espnSeriesId && match.espnMatchId && process.env.SKIP_ESPN_FETCH !== "1") {
      const esUrl = espnUrls.matchHome(match.espnSeriesId, match.espnMatchId);
      const esRes = await fetchEspnJson(esUrl);
      if (esRes.ok && esRes.body) {
        try {
          espnSnippet = parseEspnMatchHomeJson(JSON.parse(esRes.body) as unknown).data;
        } catch {
          /* optional */
        }
      }
    }

    const mergedPayload = mergeLiveProjectionPayload({
      summary,
      rawIplRoot: data,
      cricbuzz: cricbuzzMini,
      espn: espnSnippet,
    });

    await ctx.runMutation(internal.live.setProjection, {
      matchId: args.matchCanonicalId,
      payload: mergedPayload,
      seq: Date.now(),
    });

    if (summary) {
      const statusBeforeSummary = match.status;
      const sources = await ctx.runMutation(internal.seed.ensureSources, {});
      await ctx.runMutation(internal.ingest.applyMatchSummary, {
        seasonYear: Number(season),
        summary,
        iplt20SourceId: sources.iplt20,
      });
      const afterSummary = await ctx.runQuery(api.queries.getMatchByCanonicalId, {
        canonicalId: args.matchCanonicalId,
      });
      await ctx.runMutation(internal.liveIngest.recordLifecycleEventIfChanged, {
        matchCanonicalId: args.matchCanonicalId,
        beforeStatus: statusBeforeSummary,
        afterStatus: afterSummary?.status ?? statusBeforeSummary,
        tossDetails: summary.tossDetails,
      });
      await ctx.runMutation(internal.liveIngest.applyInningsFromSummary, {
        matchCanonicalId: args.matchCanonicalId,
        summary,
      });
      await ctx.runMutation(internal.liveIngest.applyScoreSnapshotIfChanged, {
        matchCanonicalId: args.matchCanonicalId,
        summary,
        cricbuzzMini,
      });
    }

    const afterIngest = await ctx.runQuery(api.queries.getMatchByCanonicalId, {
      canonicalId: args.matchCanonicalId,
    });
    /** Ball-by-ball needs Cricbuzz id + any "active" match phase (not only strict `live`). */
    const shouldPollCommentary =
      Boolean(afterIngest?.cricbuzzMatchId) &&
      (afterIngest?.pollingMatch === true ||
        afterIngest?.status === "live" ||
        afterIngest?.status === "toss" ||
        afterIngest?.status === "innings_break") &&
      process.env.SKIP_CB_COMMENTARY !== "1";

    if (shouldPollCommentary && afterIngest.cricbuzzMatchId) {
      const commUrl = cricbuzzUrls.commentary(afterIngest.cricbuzzMatchId);
      const commRes = await ladderFetchText({ url: commUrl, referer: cricbuzzUrls.base });
      if (commRes.ok && commRes.status !== 304 && commRes.body) {
        const trimmed = commRes.body.trim();
        const looksLikeJson = trimmed.startsWith("{") || trimmed.startsWith("[");
        if (looksLikeJson) {
          await ctx.runMutation(internal.liveIngest.applyCricbuzzCommentaryDelta, {
            matchCanonicalId: args.matchCanonicalId,
            commentaryJson: commRes.body,
          });
        }
      }
    }

    /**
     * Primary ball-by-ball source: IPLT20 per-innings feeds (`<matchId>-Innings<n>.js`).
     * Cricbuzz's old `/api/cricket-match/{id}/commentary` endpoint was retired (now
     * 302→home or 404), so without this the `ballEvents` table stays empty.
     */
    const shouldPollIplInnings =
      Boolean(afterIngest?.iplt20MatchId) &&
      (afterIngest?.pollingMatch === true ||
        afterIngest?.status === "live" ||
        afterIngest?.status === "toss" ||
        afterIngest?.status === "innings_break") &&
      process.env.SKIP_IPL_INNINGS !== "1";

    if (shouldPollIplInnings && afterIngest.iplt20MatchId) {
      const currentInnings = Math.max(
        1,
        Math.min(4, summary?.currentInnings ?? summary?.innings?.length ?? 1),
      );
      const inningsToPoll: Array<1 | 2 | 3 | 4> = [];
      for (let i = 1; i <= currentInnings; i += 1) {
        inningsToPoll.push(i as 1 | 2 | 3 | 4);
      }
      for (const innN of inningsToPoll) {
        const innUrl = iplt20Urls.matchInnings(afterIngest.iplt20MatchId, innN);
        const innRes = await ladderFetchText({ url: innUrl, referer: iplt20Urls.home });
        if (!innRes.ok || innRes.status === 304 || !innRes.body) continue;
        const trimmed = innRes.body.trim();
        const looksJsonpOrJson =
          trimmed.startsWith("on") || trimmed.startsWith("{") || trimmed.startsWith("[");
        if (!looksJsonpOrJson) continue;
        let inningsJson: string;
        try {
          inningsJson = JSON.stringify(JSON.parse(stripJsonp(trimmed)));
        } catch {
          continue;
        }
        await ctx.runMutation(internal.liveIngest.applyIplt20InningsDelta, {
          matchCanonicalId: args.matchCanonicalId,
          inningsJson,
        });
      }
    }

    const refreshed = await ctx.runQuery(api.queries.getMatchByCanonicalId, {
      canonicalId: args.matchCanonicalId,
    });
    const status = refreshed?.status ?? match.status;
    if (status === "completed" || status === "abandoned") {
      return null;
    }

    const now = Date.now();
    const msToStart = (refreshed?.scheduledStartAt ?? match.scheduledStartAt) - now;
    let nextMs = liveTick;
    if (status === "scheduled") {
      if (msToStart > 60 * 60 * 1000) nextMs = 30 * 60 * 1000;
      else if (msToStart > 60 * 1000) nextMs = 5 * 60 * 1000;
      else nextMs = preMatchTick > 120_000 ? 120_000 : preMatchTick;
    } else if (status === "delayed") {
      nextMs = 30_000;
    } else if (status === "live" || status === "toss" || status === "innings_break") {
      nextMs = status === "live" ? liveTick : 5_000;
    }

    await ctx.scheduler.runAfter(nextMs, internal.matchPoller.tick, {
      matchCanonicalId: args.matchCanonicalId,
    });
    return null;
  },
});
