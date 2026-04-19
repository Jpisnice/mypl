import type { GenericActionCtx } from "convex/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { internalAction } from "./_generated/server";
import { ladderFetchText } from "./scrapers/lib/fetchLadder.js";
import { fetchEspnJson } from "./scrapers/lib/fetchEspnJson.js";
import { slugMatchesShort, slugifyName } from "./scrapers/lib/iplTeamAbbrev.js";
import { cricbuzzUrls, espnUrls, knownSeriesIds } from "./scrapers/lib/urls.js";
import { parseCricbuzzSeriesMatchesJson } from "./scrapers/parsers/cricbuzzMatches.js";
import { parseEspnSeriesScheduleJson } from "./scrapers/parsers/espnSchedule.js";

const DEFAULT_WINDOW_MS = 90 * 60 * 1000;

function parseWindowMs(): number {
  const raw = process.env.MATCH_LINK_TIME_WINDOW_MS;
  if (!raw) return DEFAULT_WINDOW_MS;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_WINDOW_MS;
}

function teamsAlign(
  homeSlug: string,
  awaySlug: string,
  aShort: string,
  bShort: string,
): boolean {
  const h1 = slugMatchesShort(homeSlug, aShort) && slugMatchesShort(awaySlug, bShort);
  const h2 = slugMatchesShort(homeSlug, bShort) && slugMatchesShort(awaySlug, aShort);
  return h1 || h2;
}

function namesAlign(
  homeSlug: string,
  awaySlug: string,
  homeName: string,
  awayName: string,
): boolean {
  const a = slugifyName(homeName);
  const b = slugifyName(awayName);
  if (!a || !b) return false;
  const h1 =
    homeSlug.includes(a.slice(0, Math.min(6, a.length))) ||
    a.split("-").some((p) => p.length > 3 && homeSlug.includes(p));
  const h2 =
    awaySlug.includes(b.slice(0, Math.min(6, b.length))) ||
    b.split("-").some((p) => p.length > 3 && awaySlug.includes(p));
  const x1 =
    homeSlug.includes(b.slice(0, Math.min(6, b.length))) ||
    b.split("-").some((p) => p.length > 3 && homeSlug.includes(p));
  const x2 =
    awaySlug.includes(a.slice(0, Math.min(6, a.length))) ||
    a.split("-").some((p) => p.length > 3 && awaySlug.includes(p));
  return (h1 && h2) || (x1 && x2);
}

export type ExternalMatchLinkRunResult = {
  ok: boolean;
  message: string;
  linked: number;
  warnings: string[];
};

async function externalMatchLinkHandler(
  ctx: GenericActionCtx<DataModel>,
  args: { seasonYear?: number | undefined },
): Promise<ExternalMatchLinkRunResult> {
  const warnings: string[] = [];
  if (process.env.SKIP_EXTERNAL_MATCH_LINK === "1") {
    return { ok: true, message: "skipped (SKIP_EXTERNAL_MATCH_LINK)", linked: 0, warnings };
  }
  const year = args.seasonYear ?? Number(knownSeriesIds["2026"]?.iplt20Season ?? 2026);
  const meta = knownSeriesIds[String(year)];
  if (!meta?.cricbuzzSeriesId || !meta.espnSeriesId) {
    return {
      ok: false,
      message: `No knownSeriesIds entry for ${year}`,
      linked: 0,
      warnings,
    };
  }

  const dbMatches = await ctx.runQuery(internal.matchLinkQueries.listMatchesForExternalLink, {
    seasonYear: year,
  });
  if (dbMatches.length === 0) {
    return { ok: true, message: "no matches in season", linked: 0, warnings };
  }

  const cbUrl = cricbuzzUrls.matchesJson(meta.cricbuzzSeriesId);
  const cbRes = await ladderFetchText({ url: cbUrl, referer: cricbuzzUrls.base });
  let cbParsed = parseCricbuzzSeriesMatchesJson({});
  if (cbRes.ok && cbRes.status !== 304 && cbRes.body) {
    try {
      cbParsed = parseCricbuzzSeriesMatchesJson(JSON.parse(cbRes.body) as unknown);
    } catch (e) {
      warnings.push(`cricbuzz JSON parse: ${e instanceof Error ? e.message : String(e)}`);
    }
  } else {
    warnings.push(`cricbuzz fetch: ${cbRes.ok ? cbRes.status : cbRes.error}`);
  }
  warnings.push(...cbParsed.warnings);

  const espnUrl = espnUrls.seriesSchedule(meta.espnSeriesId);
  const esRes = await fetchEspnJson(espnUrl);
  let espnParsed = parseEspnSeriesScheduleJson({});
  if (esRes.ok) {
    try {
      espnParsed = parseEspnSeriesScheduleJson(JSON.parse(esRes.body) as unknown);
    } catch (e) {
      warnings.push(`espn JSON parse: ${e instanceof Error ? e.message : String(e)}`);
    }
  } else {
    warnings.push(`espn fetch: ${esRes.error}`);
  }
  warnings.push(...espnParsed.warnings);

  const windowMs = parseWindowMs();
  const patches: Array<{
    canonicalId: string;
    cricbuzzMatchId?: string;
    espnSeriesId?: string;
    espnMatchId?: string;
  }> = [];

  for (const m of dbMatches) {
    if (!m.homeSlug || !m.awaySlug) continue;

    let cbId: string | undefined;
    let bestDt = Infinity;
    for (const c of cbParsed.data) {
      const dt = Math.abs(m.scheduledStartAt - c.scheduledStartAt);
      if (dt > windowMs) continue;
      if (!teamsAlign(m.homeSlug, m.awaySlug, c.homeShort, c.awayShort)) continue;
      if (dt < bestDt) {
        bestDt = dt;
        cbId = c.matchId;
      }
    }

    let espnMid: string | undefined;
    let bestEd = Infinity;
    for (const e of espnParsed.data) {
      const dt = Math.abs(m.scheduledStartAt - e.scheduledStartAt);
      if (dt > windowMs) continue;
      if (!namesAlign(m.homeSlug, m.awaySlug, e.homeName, e.awayName)) continue;
      if (dt < bestEd) {
        bestEd = dt;
        espnMid = e.matchId;
      }
    }

    if (cbId || espnMid) {
      const row: {
        canonicalId: string;
        cricbuzzMatchId?: string;
        espnSeriesId?: string;
        espnMatchId?: string;
      } = { canonicalId: m.canonicalId };
      if (cbId) row.cricbuzzMatchId = cbId;
      if (espnMid) {
        row.espnSeriesId = meta.espnSeriesId;
        row.espnMatchId = espnMid;
      }
      patches.push(row);
    }
  }

  const patchResult = (await ctx.runMutation(internal.ingest.patchMatchExternalIds, {
    patches,
  })) as { updated: number };
  return {
    ok: true,
    message: `patched ${patchResult.updated} of ${patches.length} candidates`,
    linked: patchResult.updated,
    warnings,
  };
}

export const run = internalAction({
  args: {
    seasonYear: v.optional(v.number()),
  },
  returns: v.object({
    ok: v.boolean(),
    message: v.string(),
    linked: v.number(),
    warnings: v.array(v.string()),
  }),
  handler: externalMatchLinkHandler,
});
