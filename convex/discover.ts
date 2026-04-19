import type { GenericActionCtx } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { internalAction } from "./_generated/server";
import { ladderFetchText, stripJsonp } from "./scrapers/lib/fetchLadder.js";
import { iplt20Urls, knownSeriesIds } from "./scrapers/lib/urls.js";
import { parseFixturesJson } from "./scrapers/parsers/iplt20Schedule.js";

type DiscoverRunResult = { ok: boolean; message: string; count: number };

async function discoverRun(
  ctx: GenericActionCtx<DataModel>,
  _args: Record<string, never>,
): Promise<DiscoverRunResult> {
  const sources = await ctx.runMutation(internal.seed.ensureSources, {});
  const season = knownSeriesIds["2026"]?.iplt20Season ?? "2026";
  let url: string;
  try {
    url = iplt20Urls.matchSchedule(season);
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : String(e),
      count: 0,
    };
  }
  await ctx.runMutation(internal.ingest.ensureSourceEndpoint, {
    sourceId: sources.iplt20,
    kind: "fixtures",
    canonicalId: `ep_iplt20_matchschedule_${season}`,
    urlPattern: url,
    parserVersion: "iplt20Schedule@2",
    pollProfile: "discover-6h",
  });
  const res = await ladderFetchText({ url, referer: iplt20Urls.home });
  if (!res.ok) {
    return { ok: false, message: res.error, count: 0 };
  }
  let jsonText = res.body;
  try {
    jsonText = stripJsonp(jsonText);
  } catch {
    /* keep body */
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText) as unknown;
  } catch (e) {
    return {
      ok: false,
      message: `JSON parse failed: ${e instanceof Error ? e.message : String(e)}`,
      count: 0,
    };
  }
  const { data: fixtures, warnings } = parseFixturesJson(parsed, season);
  const r = await ctx.runMutation(internal.ingest.applyFixturesBatch, {
    seasonYear: Number(season),
    fixtures,
    iplt20SourceId: sources.iplt20,
  });
  return {
    ok: true,
    message: [...warnings, ...r.warnings].join("; ") || "ok",
    count: r.upsertedMatches,
  };
}

export const run = internalAction({
  args: {},
  returns: v.object({ ok: v.boolean(), message: v.string(), count: v.number() }),
  handler: discoverRun,
});
