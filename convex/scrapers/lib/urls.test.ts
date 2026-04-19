import { describe, it, expect } from "vitest";
import {
  bcciUrls,
  competitionIdForSeason,
  cricbuzzPublicSeriesUrls,
  cricbuzzUrls,
  espnPublicSeriesUrls,
  espnSiteUrls,
  espnUrls,
  iplPublicRouteMap,
  iplt20Urls,
  iplUrlPatterns,
  knownSeriesIds,
  seasonCompetitionIds,
} from "./urls";

function expectAbsoluteHttpsUrl(s: string) {
  expect(typeof s).toBe("string");
  const u = new URL(s);
  expect(u.protocol).toBe("https:");
  expect(u.hostname.length).toBeGreaterThan(0);
}

describe("iplt20Urls", () => {
  it("static URLs are well-formed", () => {
    [
      iplt20Urls.base,
      iplt20Urls.documentsBase,
      iplt20Urls.home,
      iplt20Urls.matchesHub,
      iplt20Urls.fixturesPage,
      iplt20Urls.resultsPage,
      iplt20Urls.pointsTableMenPage,
      iplt20Urls.teamsPage,
    ].forEach(expectAbsoluteHttpsUrl);
  });

  it("statsSeasonPage embeds the season", () => {
    expect(iplt20Urls.statsSeasonPage("2026")).toBe("https://www.iplt20.com/stats/2026");
  });

  it("schedulePdf strips a leading slash from the supplied path", () => {
    expect(iplt20Urls.schedulePdf("/foo/bar.pdf")).toBe(
      "https://documents.iplt20.com/foo/bar.pdf",
    );
    expect(iplt20Urls.schedulePdf("foo/bar.pdf")).toBe(
      "https://documents.iplt20.com/foo/bar.pdf",
    );
  });

  it("team / match URLs encode their inputs into the path", () => {
    expect(iplt20Urls.teamPage("chennai-super-kings")).toBe(
      "https://www.iplt20.com/teams/chennai-super-kings",
    );
    expect(iplt20Urls.teamSchedulePage("rcb")).toBe(
      "https://www.iplt20.com/teams/rcb/schedule",
    );
    expect(iplt20Urls.teamResultsPage("rcb")).toBe(
      "https://www.iplt20.com/teams/rcb/results",
    );
    expect(iplt20Urls.matchPage("2026", "2432")).toBe(
      "https://www.iplt20.com/match/2026/2432",
    );
  });

  it("matchSchedule / groupStandings / matchSummary target the S3 feeds bucket using a CompetitionID", () => {
    expect(iplt20Urls.matchSchedule("2026")).toBe(
      "https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl/feeds/284-matchschedule.js",
    );
    expect(iplt20Urls.groupStandings("2026")).toBe(
      "https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl/feeds/stats/284-groupstandings.js",
    );
    expect(iplt20Urls.liveMatches("2026")).toBe(
      "https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl/feeds/284-livematches.js",
    );
    expect(iplt20Urls.competitionSquad("2026")).toBe(
      "https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl/feeds/squads/284-competitionsquad.js",
    );
    expect(iplt20Urls.matchSummary("2468")).toBe(
      "https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl/feeds/2468-matchsummary.js",
    );
    expect(iplt20Urls.matchSquad("2468")).toBe(
      "https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl/feeds/2468-squad.js",
    );
  });

  it("backwards-compatible fixtures/pointsTable/matchCentre helpers route to the new endpoints", () => {
    expect(iplt20Urls.fixtures("2026")).toBe(iplt20Urls.matchSchedule("2026"));
    expect(iplt20Urls.pointsTable("2026")).toBe(iplt20Urls.groupStandings("2026"));
    expect(iplt20Urls.matchCentre("2026", "2468")).toBe(iplt20Urls.matchSummary("2468"));
  });

  it("playerPage embeds the id", () => {
    expect(iplt20Urls.playerPage("63")).toBe("https://www.iplt20.com/player/63");
  });
});

describe("competitionIdForSeason", () => {
  it("returns the published Sports Mechanic CompetitionID for known seasons", () => {
    expect(competitionIdForSeason("2026")).toBe("284");
    expect(competitionIdForSeason("2025")).toBe("203");
    expect(competitionIdForSeason("2024")).toBe("148");
    expect(seasonCompetitionIds["2008"]).toBe("10000");
  });

  it("throws a helpful error when the season is unknown", () => {
    expect(() => competitionIdForSeason("3000")).toThrow(/Unknown IPL season/);
  });
});

describe("cricbuzzUrls", () => {
  it("api scorecard / mini-score / commentary / full-score URLs", () => {
    expect(cricbuzzUrls.scorecard("149790")).toBe(
      "https://www.cricbuzz.com/api/html/cricket-scorecard/149790",
    );
    expect(cricbuzzUrls.miniScore("149790")).toBe(
      "https://www.cricbuzz.com/api/cricket-match/149790/mini-scorecard",
    );
    expect(cricbuzzUrls.commentary("149790")).toBe(
      "https://www.cricbuzz.com/api/cricket-match/149790/commentary",
    );
    expect(cricbuzzUrls.fullScore("149790")).toBe(
      "https://www.cricbuzz.com/api/cricket-match/149790/full-scorecard",
    );
  });

  it("series page defaults to the indian-premier-league slug", () => {
    expect(cricbuzzUrls.iplSeriesPage("9241")).toContain("/9241/indian-premier-league/matches");
  });

  it("series page accepts a custom slug", () => {
    expect(cricbuzzUrls.iplSeriesPage("9241", "ipl-2026")).toContain("/9241/ipl-2026/matches");
  });

  it("liveMatchPage embeds matchId and slug", () => {
    expect(
      cricbuzzUrls.liveMatchPage("149790", "csk-vs-dc-18th-match-ipl-2026"),
    ).toBe("https://www.cricbuzz.com/live-cricket-scores/149790/csk-vs-dc-18th-match-ipl-2026");
  });

  it("seriesStatsApi defaults statsType=mostRuns and accepts overrides", () => {
    expect(cricbuzzUrls.seriesStatsApi("9241")).toContain("statsType=mostRuns");
    expect(cricbuzzUrls.seriesStatsApi("9241", "mostWickets")).toContain("statsType=mostWickets");
  });
});

describe("espn URLs", () => {
  it("site URLs glue slug + id", () => {
    expect(espnSiteUrls.seriesHome("ipl-2026", "1510719")).toBe(
      "https://www.espncricinfo.com/series/ipl-2026-1510719",
    );
    expect(espnSiteUrls.matchScheduleFixtures("ipl-2026", "1510719")).toContain(
      "/series/ipl-2026-1510719/match-schedule-fixtures-and-results",
    );
    expect(espnSiteUrls.liveCricketScore("ipl-2026", "1510719", "rr-vs-rcb-16th-match", "1527689")).toBe(
      "https://www.espncricinfo.com/series/ipl-2026-1510719/rr-vs-rcb-16th-match-1527689/live-cricket-score",
    );
  });

  it("matchSegment glues match slug + id", () => {
    expect(espnSiteUrls.matchSegment("rr-vs-rcb-16th-match", "1527689")).toBe(
      "rr-vs-rcb-16th-match-1527689",
    );
  });

  it("api URLs include the right query params", () => {
    expect(espnUrls.matchHome("1510719", "1527689")).toContain("seriesId=1510719&matchId=1527689");
    expect(espnUrls.matchScorecard("1510719", "1527689")).toContain(
      "seriesId=1510719&matchId=1527689",
    );
    expect(espnUrls.seriesStandings("1510719")).toContain("seriesId=1510719");
    expect(espnUrls.liveScores()).toBe(
      "https://hs-consumer-api.espncricinfo.com/v1/pages/matches/live",
    );
  });
});

describe("bcciUrls", () => {
  it("ipl page is fixed", () => {
    expect(bcciUrls.iplPage).toBe("https://www.bcci.tv/domestic/indian-premier-league");
  });

  it("newsPage defaults to page=1 and accepts a number", () => {
    expect(bcciUrls.newsPage()).toContain("?page=1");
    expect(bcciUrls.newsPage(7)).toContain("?page=7");
  });

  it("article URL embeds the slug", () => {
    expect(bcciUrls.article("rohit-on-form")).toBe("https://www.bcci.tv/articles/rohit-on-form");
  });
});

describe("knownSeriesIds + iplPublicRouteMap", () => {
  it("includes 2024-2026 entries with consistent ids", () => {
    expect(knownSeriesIds["2026"]?.iplt20Season).toBe("2026");
    expect(knownSeriesIds["2026"]?.cricbuzzSeriesId).toBe("9241");
    expect(knownSeriesIds["2026"]?.espnSeriesId).toBe("1510719");
    expect(knownSeriesIds["2025"]?.cricbuzzSeriesId).toBe("7607");
    expect(knownSeriesIds["2024"]?.espnSeriesId).toBe("1410320");
  });

  it("public route map mirrors the same identifiers", () => {
    expect(iplPublicRouteMap["2026"].cricbuzz.seriesId).toBe(
      knownSeriesIds["2026"]!.cricbuzzSeriesId,
    );
    expect(iplPublicRouteMap["2026"].espn.seriesId).toBe(knownSeriesIds["2026"]!.espnSeriesId);
    expect(iplPublicRouteMap["2026"].iplt20.fixtures).toBe(iplt20Urls.fixturesPage);
  });
});

describe("cricbuzzPublicSeriesUrls", () => {
  it("returns urls for a known season", () => {
    const u = cricbuzzPublicSeriesUrls("2026")!;
    expect(u.hub).toContain("/cricket-series/9241/indian-premier-league-2026");
    expect(u.matches).toContain("/matches");
    expect(u.pointsTable).toContain("/points-table");
    expect(u.stats).toContain("/stats");
    expect(u.squads).toContain("/squads");
    expect(u.news).toContain("/news");
  });

  it("uses the alias slug when requested", () => {
    const u = cricbuzzPublicSeriesUrls("2026", true)!;
    expect(u.hub).toContain("/ipl-2026");
  });

  it("falls back to the default slug for seasons without a specific slug", () => {
    const u = cricbuzzPublicSeriesUrls("2025")!;
    expect(u.hub).toContain("/indian-premier-league");
  });

  it("returns null for unknown seasons", () => {
    expect(cricbuzzPublicSeriesUrls("1999")).toBeNull();
  });
});

describe("espnPublicSeriesUrls", () => {
  it("returns urls when both id and slug are known", () => {
    const u = espnPublicSeriesUrls("2026")!;
    expect(u.home).toBe("https://www.espncricinfo.com/series/ipl-2026-1510719");
    expect(u.matchSchedule).toContain("match-schedule-fixtures-and-results");
    expect(u.pointsTable).toContain("points-table-standings");
    expect(u.squads).toContain("squads");
  });

  it("returns null when slug is missing", () => {
    expect(espnPublicSeriesUrls("2025")).toBeNull();
  });

  it("returns null for unknown season", () => {
    expect(espnPublicSeriesUrls("9999")).toBeNull();
  });
});

describe("iplUrlPatterns regexes", () => {
  it("cricbuzzLiveScores matches a real live URL and extracts id+slug", () => {
    const m =
      "https://www.cricbuzz.com/live-cricket-scores/149790/csk-vs-dc-18th-match-ipl-2026".match(
        iplUrlPatterns.cricbuzzLiveScores,
      );
    expect(m).not.toBeNull();
    expect(m![1]).toBe("149790");
    expect(m![2]).toBe("csk-vs-dc-18th-match-ipl-2026");
  });

  it("cricbuzzLiveScores does not match unrelated paths", () => {
    expect(
      "https://www.cricbuzz.com/cricket-series/9241/indian-premier-league-2026/matches".match(
        iplUrlPatterns.cricbuzzLiveScores,
      ),
    ).toBeNull();
  });

  it("iplt20MatchCentre matches a season+matchId", () => {
    const m = "https://www.iplt20.com/match/2026/2432".match(iplUrlPatterns.iplt20MatchCentre);
    expect(m).not.toBeNull();
    expect(m![1]).toBe("2026");
    expect(m![2]).toBe("2432");
  });

  it("iplt20MatchCentre rejects non-numeric season", () => {
    expect("https://www.iplt20.com/match/twenty-six/2432".match(
      iplUrlPatterns.iplt20MatchCentre,
    )).toBeNull();
  });

  it("espnSeriesPath captures slug + id", () => {
    const m = "https://www.espncricinfo.com/series/ipl-2026-1510719/squads".match(
      iplUrlPatterns.espnSeriesPath,
    );
    expect(m).not.toBeNull();
    expect(m![1]).toBe("ipl-2026");
    expect(m![2]).toBe("1510719");
  });

  it("espnMatchSegment captures match slug + id when ending in a known segment", () => {
    const url =
      "https://www.espncricinfo.com/series/ipl-2026-1510719/rr-vs-rcb-16th-match-1527689/live-cricket-score";
    const m = url.match(iplUrlPatterns.espnMatchSegment);
    expect(m).not.toBeNull();
    expect(m![1]).toBe("rr-vs-rcb-16th-match");
    expect(m![2]).toBe("1527689");
  });

  it("espnMatchSegment rejects unrelated suffixes", () => {
    const url = "https://www.espncricinfo.com/series/ipl-2026-1510719/rr-vs-rcb-16th-match-1527689/something-else";
    expect(url.match(iplUrlPatterns.espnMatchSegment)).toBeNull();
  });
});
