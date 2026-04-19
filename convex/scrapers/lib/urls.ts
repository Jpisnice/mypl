/**
 * Central URL registry (ported from ipl-server/src/connectors/urls.ts).
 *
 * Discovery details (April 2026): the live IPL website (`scores.iplt20.com`) reads
 * feeds from the Sports Mechanic S3 bucket using a CompetitionID per season, NOT the
 * year. The competition ID for each season is published at `/ipl/mc/competition.js`
 * (callback `oncomptetion`). Naming is camelCase for legacy `T20Pro` competitions and
 * lowercase for current `T20Lite` competitions (every IPL since 2008 is `T20Lite`).
 *
 * Working endpoints (per probe):
 *   - `<base>/feeds/<cid>-matchschedule.js`     callback: `MatchSchedule`
 *   - `<base>/feeds/<cid>-livematches.js`       raw JSON array (no JSONP wrapper)
 *   - `<base>/feeds/stats/<cid>-groupstandings.js`  callback: `ongroupstandings`
 *   - `<base>/feeds/squads/<cid>-competitionsquad.js`  callback: `onCompetitionSquad`
 *   - `<base>/feeds/<matchId>-matchsummary.js`  callback: `onScoringMatchsummary`
 *   - `<base>/feeds/<matchId>-squad.js`         callback: `onsquad`
 */

const IPL_BASE = "https://www.iplt20.com";
/** S3 feed origin (canonical). */
const IPL_API = "https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl";
/** Mirror behind the `scores.iplt20.com` CDN (some feeds resolve here too). */
const IPL_API_MIRROR = "https://scores.iplt20.com/ipl";
const IPL_DOCS = "https://documents.iplt20.com";

/**
 * Sports Mechanic CompetitionID per IPL season (from `/ipl/mc/competition.js`).
 * Update this map as new seasons appear. Refer to {@link competitionMetaUrl} to
 * fetch the live list — the current season is the entry with `live:1`.
 */
export const seasonCompetitionIds: Record<string, string> = {
  "2026": "284",
  "2025": "203",
  "2024": "148",
  "2023": "107",
  "2022": "60",
  "2021": "10013",
  "2020": "10012",
  "2019": "10011",
  "2018": "10010",
  "2017": "10009",
  "2016": "10008",
  "2015": "10007",
  "2014": "10006",
  "2013": "10005",
  "2012": "10004",
  "2011": "10003",
  "2010": "10002",
  "2009": "10001",
  "2008": "10000",
};

/** Resolve the Sports Mechanic CompetitionID for a season year. */
export function competitionIdForSeason(season: string): string {
  const cid = seasonCompetitionIds[season];
  if (!cid) {
    throw new Error(
      `Unknown IPL season "${season}". Update seasonCompetitionIds in convex/scrapers/lib/urls.ts (fetch ${IPL_API_MIRROR}/mc/competition.js to discover the new CompetitionID).`,
    );
  }
  return cid;
}

export const iplt20Urls = {
  base: IPL_BASE,
  documentsBase: IPL_DOCS,
  feedBase: `${IPL_API}/feeds`,
  feedBaseMirror: `${IPL_API_MIRROR}/feeds`,
  home: IPL_BASE,
  matchesHub: `${IPL_BASE}/matches`,
  fixturesPage: `${IPL_BASE}/matches/fixtures`,
  resultsPage: `${IPL_BASE}/matches/results`,
  pointsTableMenPage: `${IPL_BASE}/points-table/men`,
  statsSeasonPage: (season: string) => `${IPL_BASE}/stats/${season}`,
  schedulePdf: (pathUnderDocs: string) => `${IPL_DOCS}/${pathUnderDocs.replace(/^\//, "")}`,
  teamPage: (teamSlug: string) => `${IPL_BASE}/teams/${teamSlug}`,
  teamSchedulePage: (teamSlug: string) => `${IPL_BASE}/teams/${teamSlug}/schedule`,
  teamResultsPage: (teamSlug: string) => `${IPL_BASE}/teams/${teamSlug}/results`,
  matchPage: (season: string, matchId: string) => `${IPL_BASE}/match/${season}/${matchId}`,
  /** Competition list / season → cid lookup. */
  competitionMeta: `${IPL_API_MIRROR}/mc/competition.js`,
  /** Match schedule for a season. T20Lite naming uses `-matchschedule.js` (lowercase). */
  matchSchedule: (season: string) =>
    `${IPL_API}/feeds/${competitionIdForSeason(season)}-matchschedule.js`,
  /** Live matches snapshot (compact JSON array, polled at 15-30s). */
  liveMatches: (season: string) =>
    `${IPL_API}/feeds/${competitionIdForSeason(season)}-livematches.js`,
  /** Group standings (callback `ongroupstandings`). */
  groupStandings: (season: string) =>
    `${IPL_API}/feeds/stats/${competitionIdForSeason(season)}-groupstandings.js`,
  /** Full competition squad (all teams + players). */
  competitionSquad: (season: string) =>
    `${IPL_API}/feeds/squads/${competitionIdForSeason(season)}-competitionsquad.js`,
  /** Per-match summary feed (`onScoringMatchsummary`). Used by matchPoller. */
  matchSummary: (matchId: string) => `${IPL_API}/feeds/${matchId}-matchsummary.js`,
  /** Per-match squad (callback `onsquad`). */
  matchSquad: (matchId: string) => `${IPL_API}/feeds/${matchId}-squad.js`,
  /**
   * Per-match per-innings scoring feed (`onScoring({"Innings1":{...}})`).
   * Contains `OverHistory` (full ball-by-ball) plus `BattingCard`/`BowlingCard`/`FallOfWickets`.
   * `n` is 1-indexed; super-overs use 3, 4, ... where applicable.
   */
  matchInnings: (matchId: string, n: 1 | 2 | 3 | 4) =>
    `${IPL_API}/feeds/${matchId}-Innings${n}.js`,
  /** @deprecated kept for tests; alias of {@link matchSchedule}. */
  fixtures: (season: string) =>
    `${IPL_API}/feeds/${competitionIdForSeason(season)}-matchschedule.js`,
  /** @deprecated standings JSON; use {@link groupStandings}. */
  pointsTable: (season: string) =>
    `${IPL_API}/feeds/stats/${competitionIdForSeason(season)}-groupstandings.js`,
  /** @deprecated per-match centre alias; use {@link matchSummary}. */
  matchCentre: (_season: string, matchId: string) =>
    `${IPL_API}/feeds/${matchId}-matchsummary.js`,
  teamsPage: `${IPL_BASE}/teams`,
  teamSquadPage: (teamSlug: string) => `${IPL_BASE}/teams/${teamSlug}/squad`,
  playerPage: (playerId: string) => `${IPL_BASE}/player/${playerId}`,
} as const;

const CB_BASE = "https://www.cricbuzz.com";
const CB_API = "https://www.cricbuzz.com/api";

export const cricbuzzUrls = {
  base: CB_BASE,
  scorecard: (matchId: string) => `${CB_API}/html/cricket-scorecard/${matchId}`,
  miniScore: (matchId: string) => `${CB_API}/cricket-match/${matchId}/mini-scorecard`,
  commentary: (matchId: string) => `${CB_API}/cricket-match/${matchId}/commentary`,
  fullScore: (matchId: string) => `${CB_API}/cricket-match/${matchId}/full-scorecard`,
  iplSeriesPage: (seriesId: string, seriesSlug: string = "indian-premier-league") =>
    `${CB_BASE}/cricket-series/${seriesId}/${seriesSlug}/matches`,
  seriesHub: (seriesId: string, seriesSlug: string) =>
    `${CB_BASE}/cricket-series/${seriesId}/${seriesSlug}`,
  seriesSquadsPage: (seriesId: string, seriesSlug: string) =>
    `${CB_BASE}/cricket-series/${seriesId}/${seriesSlug}/squads`,
  seriesNewsPage: (seriesId: string, seriesSlug: string) =>
    `${CB_BASE}/cricket-series/${seriesId}/${seriesSlug}/news`,
  liveScoresHub: `${CB_BASE}/cricket-match/live-scores`,
  liveMatchPage: (matchId: string, matchSlug: string) =>
    `${CB_BASE}/live-cricket-scores/${matchId}/${matchSlug}`,
  squadPage: (seriesId: string, teamSlug: string) =>
    `${CB_BASE}/cricket-series/${seriesId}/indian-premier-league/${teamSlug}/squad`,
  teamPlayersPage: (teamSlug: string, teamNumericId: string) =>
    `${CB_BASE}/cricket-team/${teamSlug}/${teamNumericId}/players`,
  pointsTable: (seriesId: string, seriesSlug: string = "indian-premier-league") =>
    `${CB_BASE}/cricket-series/${seriesId}/${seriesSlug}/points-table`,
  statsPage: (seriesId: string, seriesSlug: string) =>
    `${CB_BASE}/cricket-series/${seriesId}/${seriesSlug}/stats`,
  matchesJson: (seriesId: string) => `${CB_API}/cricket-series/${seriesId}/matches`,
  seriesStatsApi: (seriesId: string, statsType: string = "mostRuns") =>
    `${CB_API}/cricket-series/${seriesId}/stats?statsType=${statsType}`,
  statsFilterApi: (seriesId: string) => `${CB_API}/cricket-series/${seriesId}/stats-filter`,
} as const;

const ESPN_API = "https://hs-consumer-api.espncricinfo.com/v1/pages";
const ESPN_SITE = "https://www.espncricinfo.com";

export const espnSiteUrls = {
  base: ESPN_SITE,
  seriesHome: (seriesSlug: string, seriesId: string) =>
    `${ESPN_SITE}/series/${seriesSlug}-${seriesId}`,
  matchScheduleFixtures: (seriesSlug: string, seriesId: string) =>
    `${ESPN_SITE}/series/${seriesSlug}-${seriesId}/match-schedule-fixtures-and-results`,
  pointsTableStandings: (seriesSlug: string, seriesId: string) =>
    `${ESPN_SITE}/series/${seriesSlug}-${seriesId}/points-table-standings`,
  squads: (seriesSlug: string, seriesId: string) =>
    `${ESPN_SITE}/series/${seriesSlug}-${seriesId}/squads`,
  matchSegment: (matchSlug: string, matchId: string) => `${matchSlug}-${matchId}`,
  liveCricketScore: (seriesSlug: string, seriesId: string, matchSlug: string, matchId: string) =>
    `${ESPN_SITE}/series/${seriesSlug}-${seriesId}/${matchSlug}-${matchId}/live-cricket-score`,
  ballByBallCommentary: (seriesSlug: string, seriesId: string, matchSlug: string, matchId: string) =>
    `${ESPN_SITE}/series/${seriesSlug}-${seriesId}/${matchSlug}-${matchId}/ball-by-ball-commentary`,
  liveMatchBlog: (seriesSlug: string, seriesId: string, matchSlug: string, matchId: string) =>
    `${ESPN_SITE}/series/${seriesSlug}-${seriesId}/${matchSlug}-${matchId}/live-match-blog`,
} as const;

export const espnUrls = {
  matchHome: (seriesId: string, matchId: string) =>
    `${ESPN_API}/match/home?seriesId=${seriesId}&matchId=${matchId}`,
  matchScorecard: (seriesId: string, matchId: string) =>
    `${ESPN_API}/match/scorecard?seriesId=${seriesId}&matchId=${matchId}`,
  seriesPage: (seriesId: string) => `${ESPN_API}/series/home?seriesId=${seriesId}`,
  seriesSchedule: (seriesId: string) => `${ESPN_API}/series/schedule?seriesId=${seriesId}`,
  seriesStandings: (seriesId: string) => `${ESPN_API}/series/standings?seriesId=${seriesId}`,
  seriesSquads: (seriesId: string) => `${ESPN_API}/series/squads?seriesId=${seriesId}`,
  liveScores: () => `${ESPN_API}/matches/live`,
  seriesStats: (seriesId: string) => `${ESPN_API}/series/stats?seriesId=${seriesId}`,
} as const;

const BCCI_BASE = "https://www.bcci.tv";

export const bcciUrls = {
  base: BCCI_BASE,
  iplPage: `${BCCI_BASE}/domestic/indian-premier-league`,
  newsPage: (page: number = 1) => `${BCCI_BASE}/articles?page=${page}`,
  article: (slug: string) => `${BCCI_BASE}/articles/${slug}`,
} as const;

export type KnownSeriesEntry = {
  iplt20Season: string;
  cricbuzzSeriesId: string;
  cricbuzzSeriesSlug?: string;
  cricbuzzSeriesSlugAlias?: string;
  espnSeriesId: string;
  espnSeriesSlug?: string;
};

export const knownSeriesIds: Record<string, KnownSeriesEntry> = {
  "2026": {
    iplt20Season: "2026",
    cricbuzzSeriesId: "9241",
    cricbuzzSeriesSlug: "indian-premier-league-2026",
    cricbuzzSeriesSlugAlias: "ipl-2026",
    espnSeriesId: "1510719",
    espnSeriesSlug: "ipl-2026",
  },
  "2025": {
    iplt20Season: "2025",
    cricbuzzSeriesId: "7607",
    espnSeriesId: "1410320",
  },
  "2024": {
    iplt20Season: "2024",
    cricbuzzSeriesId: "7607",
    espnSeriesId: "1410320",
  },
};

export const iplPublicRouteMap = {
  "2026": {
    seasonYear: "2026",
    iplt20: {
      home: `${IPL_BASE}/`,
      fixtures: `${IPL_BASE}/matches/fixtures`,
      results: `${IPL_BASE}/matches/results`,
      pointsTableMen: `${IPL_BASE}/points-table/men`,
      stats: `${IPL_BASE}/stats/2026`,
      schedulePdfPath: "smart-images/1774525332894_TATA_IPL_2026-Schedule.pdf",
      exampleMatchCentre: { season: "2026" as const, matchId: "2432" },
      exampleTeam: { slug: "chennai-super-kings" as const },
    },
    cricbuzz: {
      seriesId: "9241",
      slugPrimary: "indian-premier-league-2026",
      slugAlias: "ipl-2026",
      seriesHubPrimary: `${CB_BASE}/cricket-series/9241/indian-premier-league-2026`,
      seriesHubAlias: `${CB_BASE}/cricket-series/9241/ipl-2026`,
      exampleLiveMatch: {
        matchId: "149790",
        matchSlug: "csk-vs-dc-18th-match-ipl-2026",
      },
    },
    espn: {
      seriesId: "1510719",
      seriesSlug: "ipl-2026",
      seriesHome: `${ESPN_SITE}/series/ipl-2026-1510719`,
      exampleMatch: {
        matchSlug: "rajasthan-royals-vs-royal-challengers-bengaluru-16th-match",
        matchId: "1527689",
      },
    },
  },
} as const;

export const iplUrlPatterns = {
  cricbuzzLiveScores: /\/live-cricket-scores\/(\d+)\/([^/?#]+)/,
  iplt20MatchCentre: /\/match\/(\d{4})\/(\d+)/,
  espnSeriesPath: /\/series\/([a-z0-9-]+)-(\d+)(?:\/|$)/i,
  espnMatchSegment:
    /\/series\/[^/]+\/([^/]+)-(\d+)\/(?:live-cricket-score|ball-by-ball-commentary|live-match-blog)/i,
} as const;

export function cricbuzzPublicSeriesUrls(season: string, useAliasSlug = false) {
  const e = knownSeriesIds[season];
  if (!e?.cricbuzzSeriesId) return null;
  const slug =
    useAliasSlug && e.cricbuzzSeriesSlugAlias
      ? e.cricbuzzSeriesSlugAlias
      : (e.cricbuzzSeriesSlug ?? "indian-premier-league");
  const id = e.cricbuzzSeriesId;
  return {
    hub: cricbuzzUrls.seriesHub(id, slug),
    matches: cricbuzzUrls.iplSeriesPage(id, slug),
    pointsTable: cricbuzzUrls.pointsTable(id, slug),
    stats: cricbuzzUrls.statsPage(id, slug),
    squads: cricbuzzUrls.seriesSquadsPage(id, slug),
    news: cricbuzzUrls.seriesNewsPage(id, slug),
  };
}

export function espnPublicSeriesUrls(season: string) {
  const e = knownSeriesIds[season];
  if (!e?.espnSeriesId || !e.espnSeriesSlug) return null;
  const { espnSeriesSlug: slug, espnSeriesId: id } = e;
  return {
    home: espnSiteUrls.seriesHome(slug, id),
    matchSchedule: espnSiteUrls.matchScheduleFixtures(slug, id),
    pointsTable: espnSiteUrls.pointsTableStandings(slug, id),
    squads: espnSiteUrls.squads(slug, id),
  };
}

export type SourceName = "iplt20" | "cricbuzz" | "espn" | "bcci";
