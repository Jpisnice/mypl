/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as crons from "../crons.js";
import type * as derived from "../derived.js";
import type * as discover from "../discover.js";
import type * as externalMatchLink from "../externalMatchLink.js";
import type * as favorites from "../favorites.js";
import type * as http from "../http.js";
import type * as ingest from "../ingest.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_ids from "../lib/ids.js";
import type * as live from "../live.js";
import type * as liveIngest from "../liveIngest.js";
import type * as livePoller from "../livePoller.js";
import type * as manual from "../manual.js";
import type * as matchLinkQueries from "../matchLinkQueries.js";
import type * as matchPoller from "../matchPoller.js";
import type * as merge from "../merge.js";
import type * as promote from "../promote.js";
import type * as queries from "../queries.js";
import type * as scrapers_lib_fetchEspnJson from "../scrapers/lib/fetchEspnJson.js";
import type * as scrapers_lib_fetchLadder from "../scrapers/lib/fetchLadder.js";
import type * as scrapers_lib_hash from "../scrapers/lib/hash.js";
import type * as scrapers_lib_headers from "../scrapers/lib/headers.js";
import type * as scrapers_lib_iplTeamAbbrev from "../scrapers/lib/iplTeamAbbrev.js";
import type * as scrapers_lib_rateLimiter from "../scrapers/lib/rateLimiter.js";
import type * as scrapers_lib_urls from "../scrapers/lib/urls.js";
import type * as scrapers_lib_userAgents from "../scrapers/lib/userAgents.js";
import type * as scrapers_live_buildMergedLivePayload from "../scrapers/live/buildMergedLivePayload.js";
import type * as scrapers_parsers_cricbuzzCommentary from "../scrapers/parsers/cricbuzzCommentary.js";
import type * as scrapers_parsers_cricbuzzMatches from "../scrapers/parsers/cricbuzzMatches.js";
import type * as scrapers_parsers_cricbuzzMiniScore from "../scrapers/parsers/cricbuzzMiniScore.js";
import type * as scrapers_parsers_espnMatchHome from "../scrapers/parsers/espnMatchHome.js";
import type * as scrapers_parsers_espnSchedule from "../scrapers/parsers/espnSchedule.js";
import type * as scrapers_parsers_iplt20CompetitionSquad from "../scrapers/parsers/iplt20CompetitionSquad.js";
import type * as scrapers_parsers_iplt20Innings from "../scrapers/parsers/iplt20Innings.js";
import type * as scrapers_parsers_iplt20LiveMatches from "../scrapers/parsers/iplt20LiveMatches.js";
import type * as scrapers_parsers_iplt20MatchSummary from "../scrapers/parsers/iplt20MatchSummary.js";
import type * as scrapers_parsers_iplt20Schedule from "../scrapers/parsers/iplt20Schedule.js";
import type * as scrapers_parsers_iplt20Standings from "../scrapers/parsers/iplt20Standings.js";
import type * as seasonPoller from "../seasonPoller.js";
import type * as seed from "../seed.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  crons: typeof crons;
  derived: typeof derived;
  discover: typeof discover;
  externalMatchLink: typeof externalMatchLink;
  favorites: typeof favorites;
  http: typeof http;
  ingest: typeof ingest;
  "lib/auth": typeof lib_auth;
  "lib/ids": typeof lib_ids;
  live: typeof live;
  liveIngest: typeof liveIngest;
  livePoller: typeof livePoller;
  manual: typeof manual;
  matchLinkQueries: typeof matchLinkQueries;
  matchPoller: typeof matchPoller;
  merge: typeof merge;
  promote: typeof promote;
  queries: typeof queries;
  "scrapers/lib/fetchEspnJson": typeof scrapers_lib_fetchEspnJson;
  "scrapers/lib/fetchLadder": typeof scrapers_lib_fetchLadder;
  "scrapers/lib/hash": typeof scrapers_lib_hash;
  "scrapers/lib/headers": typeof scrapers_lib_headers;
  "scrapers/lib/iplTeamAbbrev": typeof scrapers_lib_iplTeamAbbrev;
  "scrapers/lib/rateLimiter": typeof scrapers_lib_rateLimiter;
  "scrapers/lib/urls": typeof scrapers_lib_urls;
  "scrapers/lib/userAgents": typeof scrapers_lib_userAgents;
  "scrapers/live/buildMergedLivePayload": typeof scrapers_live_buildMergedLivePayload;
  "scrapers/parsers/cricbuzzCommentary": typeof scrapers_parsers_cricbuzzCommentary;
  "scrapers/parsers/cricbuzzMatches": typeof scrapers_parsers_cricbuzzMatches;
  "scrapers/parsers/cricbuzzMiniScore": typeof scrapers_parsers_cricbuzzMiniScore;
  "scrapers/parsers/espnMatchHome": typeof scrapers_parsers_espnMatchHome;
  "scrapers/parsers/espnSchedule": typeof scrapers_parsers_espnSchedule;
  "scrapers/parsers/iplt20CompetitionSquad": typeof scrapers_parsers_iplt20CompetitionSquad;
  "scrapers/parsers/iplt20Innings": typeof scrapers_parsers_iplt20Innings;
  "scrapers/parsers/iplt20LiveMatches": typeof scrapers_parsers_iplt20LiveMatches;
  "scrapers/parsers/iplt20MatchSummary": typeof scrapers_parsers_iplt20MatchSummary;
  "scrapers/parsers/iplt20Schedule": typeof scrapers_parsers_iplt20Schedule;
  "scrapers/parsers/iplt20Standings": typeof scrapers_parsers_iplt20Standings;
  seasonPoller: typeof seasonPoller;
  seed: typeof seed;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
