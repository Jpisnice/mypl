import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { ladderFetchText, stripJsonp } from "./scrapers/lib/fetchLadder.js";
import { iplt20Urls, knownSeriesIds } from "./scrapers/lib/urls.js";
import { parseStandingsJson } from "./scrapers/parsers/iplt20Standings.js";
import { parseCompetitionSquadJson } from "./scrapers/parsers/iplt20CompetitionSquad.js";

/**
 * Refresh the per-season feeds:
 *  - group standings (`stats/<cid>-groupstandings.js`) → `standingsRows`
 *  - competition squad (`squads/<cid>-competitionsquad.js`) → `players` + `squadMemberships`
 */
export const tick = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const sources = await ctx.runMutation(internal.seed.ensureSources, {});
    const season = knownSeriesIds["2026"]?.iplt20Season ?? "2026";

    let standingsUrl: string;
    let squadUrl: string;
    try {
      standingsUrl = iplt20Urls.groupStandings(season);
      squadUrl = iplt20Urls.competitionSquad(season);
    } catch {
      return null;
    }

    await ctx.runMutation(internal.ingest.ensureSourceEndpoint, {
      sourceId: sources.iplt20,
      kind: "standings",
      canonicalId: `ep_iplt20_standings_${season}`,
      urlPattern: standingsUrl,
      parserVersion: "iplt20Standings@1",
      pollProfile: "season-15m",
    });
    await ctx.runMutation(internal.ingest.ensureSourceEndpoint, {
      sourceId: sources.iplt20,
      kind: "squad",
      canonicalId: `ep_iplt20_squad_${season}`,
      urlPattern: squadUrl,
      parserVersion: "iplt20CompetitionSquad@1",
      pollProfile: "season-15m",
    });

    const standings = await ladderFetchText({ url: standingsUrl, referer: iplt20Urls.home });
    if (standings.ok && standings.body) {
      try {
        const json = JSON.parse(stripJsonp(standings.body));
        const { data, warnings } = parseStandingsJson(json);
        if (data.length > 0) {
          await ctx.runMutation(internal.ingest.applyStandings, {
            seasonYear: Number(season),
            rows: data,
            iplt20SourceId: sources.iplt20,
          });
        }
        if (warnings.length > 0) {
          await ctx.runMutation(internal.ingest.recordDeadLetter, {
            canonicalId: `dlq_standings_${Date.now()}`,
            sourceId: sources.iplt20,
            stage: "parse:standings",
            error: warnings.join("; "),
            createdAt: Date.now(),
          });
        }
      } catch (e) {
        await ctx.runMutation(internal.ingest.recordDeadLetter, {
          canonicalId: `dlq_standings_${Date.now()}`,
          sourceId: sources.iplt20,
          stage: "parse:standings",
          error: e instanceof Error ? e.message : String(e),
          createdAt: Date.now(),
        });
      }
    }

    const squad = await ladderFetchText({ url: squadUrl, referer: iplt20Urls.home });
    if (squad.ok && squad.body) {
      try {
        const json = JSON.parse(stripJsonp(squad.body));
        const { teams, players, warnings } = parseCompetitionSquadJson(json);
        if (teams.length > 0 || players.length > 0) {
          await ctx.runMutation(internal.ingest.applyCompetitionSquad, {
            seasonYear: Number(season),
            teams,
            players,
            iplt20SourceId: sources.iplt20,
          });
        }
        if (warnings.length > 0) {
          await ctx.runMutation(internal.ingest.recordDeadLetter, {
            canonicalId: `dlq_squad_${Date.now()}`,
            sourceId: sources.iplt20,
            stage: "parse:squad",
            error: warnings.join("; "),
            createdAt: Date.now(),
          });
        }
      } catch (e) {
        await ctx.runMutation(internal.ingest.recordDeadLetter, {
          canonicalId: `dlq_squad_${Date.now()}`,
          sourceId: sources.iplt20,
          stage: "parse:squad",
          error: e instanceof Error ? e.message : String(e),
          createdAt: Date.now(),
        });
      }
    }

    return null;
  },
});
