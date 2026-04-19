import { describe, it, expect } from "vitest";
import { parseFixturesJson } from "./iplt20Schedule";

describe("parseFixturesJson — valid responses", () => {
  it("parses the canonical matchScheduleMap shape", () => {
    const data = {
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "2432",
            matchNumber: 1,
            matchDesc: "CSK vs RCB",
            status: "Live",
            startDate: "2026-03-22T14:00:00Z",
            team1: { teamId: "CSK", teamName: "Chennai Super Kings" },
            team2: { teamId: "RCB", teamName: "Royal Challengers Bengaluru" },
            venue: { ground: "M. A. Chidambaram", city: "Chennai" },
          },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.warnings).toEqual([]);
    expect(r.data).toHaveLength(1);
    const f = r.data[0]!;
    expect(f.entityType).toBe("match");
    expect(f.entityExternalId).toBe("iplt20_2026_2432");
    expect(f.payload.homeTeamSlug).toBe("chennai-super-kings");
    expect(f.payload.awayTeamSlug).toBe("royal-challengers-bengaluru");
    expect(f.payload.homeTeamExternalId).toBe("CSK");
    expect(f.payload.awayTeamExternalId).toBe("RCB");
    expect(f.payload.venueName).toBe("M. A. Chidambaram");
    expect(f.payload.venueCity).toBe("Chennai");
    expect(f.payload.officialMatchNumber).toBe(1);
    expect(f.payload.scheduledStartAt).toBe(Date.parse("2026-03-22T14:00:00Z"));
    expect(f.payload.status).toBe("Live");
    expect(f.payload.title).toBe("CSK vs RCB");
  });

  it("parses the legacy Matchsummary shape with PascalCase keys", () => {
    const data = {
      Matchsummary: [
        {
          MatchID: "1001",
          MatchOrder: 5,
          MatchName: "Match 5",
          MatchStatus: "Result",
          MatchDateNew: "2026-04-01T14:30:00Z",
          team1: { TeamID: "MI", TeamName: "Mumbai Indians" },
          team2: { TeamID: "GT", TeamName: "Gujarat Titans" },
          venue: { VenueName: "Wankhede", VenueCity: "Mumbai" },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.warnings).toEqual([]);
    expect(r.data).toHaveLength(1);
    const f = r.data[0]!;
    expect(f.entityExternalId).toBe("iplt20_2026_1001");
    expect(f.payload.homeTeamSlug).toBe("mumbai-indians");
    expect(f.payload.awayTeamSlug).toBe("gujarat-titans");
    expect(f.payload.homeTeamExternalId).toBe("MI");
    expect(f.payload.venueName).toBe("Wankhede");
    expect(f.payload.officialMatchNumber).toBe(5);
    expect(f.payload.title).toBe("Match 5");
    expect(f.payload.status).toBe("Result");
  });

  it("parses entries provided as flat (no matchInfo wrapper)", () => {
    const data = {
      matches: [
        {
          matchId: 7,
          team1: { teamName: "Team A" },
          team2: { teamName: "Team B" },
          venue: { ground: "Ground", city: "City" },
          startDate: "2026-04-10T10:00:00Z",
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.data).toHaveLength(1);
    expect(r.data[0]!.entityExternalId).toBe("iplt20_2026_7");
    expect(r.data[0]!.payload.homeTeamSlug).toBe("team-a");
    expect(r.data[0]!.payload.awayTeamSlug).toBe("team-b");
  });

  it("accepts a numeric startDate (epoch ms) verbatim", () => {
    const data = {
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "9",
            startDate: 1_770_000_000_000,
            team1: { teamName: "X" },
            team2: { teamName: "Y" },
            venue: {},
          },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.data[0]!.payload.scheduledStartAt).toBe(1_770_000_000_000);
  });

  it("parses many fixtures and preserves order", () => {
    const matches = Array.from({ length: 12 }, (_, i) => ({
      matchInfo: {
        matchId: String(100 + i),
        team1: { teamName: `Home ${i}` },
        team2: { teamName: `Away ${i}` },
        venue: { ground: "G", city: "C" },
        startDate: `2026-04-${String(i + 1).padStart(2, "0")}T14:00:00Z`,
      },
    }));
    const r = parseFixturesJson({ matchScheduleMap: matches }, "2026");
    expect(r.data).toHaveLength(12);
    expect(r.data[0]!.entityExternalId).toBe("iplt20_2026_100");
    expect(r.data[11]!.entityExternalId).toBe("iplt20_2026_111");
  });
});

describe("parseFixturesJson — invalid / malformed responses", () => {
  it("returns a warning when the root has no schedule arrays", () => {
    const r = parseFixturesJson({ unrelated: 1 }, "2026");
    expect(r.data).toEqual([]);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toMatch(/matchScheduleMap\/matches not found/);
  });

  it("warns when null is provided", () => {
    const r = parseFixturesJson(null, "2026");
    expect(r.data).toEqual([]);
    expect(r.warnings.length).toBeGreaterThanOrEqual(1);
  });

  it("warns when undefined is provided", () => {
    const r = parseFixturesJson(undefined, "2026");
    expect(r.data).toEqual([]);
    expect(r.warnings.length).toBeGreaterThanOrEqual(1);
  });

  it("warns when matchScheduleMap is not an array", () => {
    const r = parseFixturesJson({ matchScheduleMap: "oops" }, "2026");
    expect(r.data).toEqual([]);
    expect(r.warnings).toHaveLength(1);
  });

  it("returns an empty data set for an empty schedule (no warnings)", () => {
    const r = parseFixturesJson({ matchScheduleMap: [] }, "2026");
    expect(r.data).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it("skips entries without a matchId", () => {
    const data = {
      matchScheduleMap: [
        { matchInfo: { team1: { teamName: "A" }, team2: { teamName: "B" }, venue: {} } },
        {
          matchInfo: {
            matchId: "5",
            team1: { teamName: "X" },
            team2: { teamName: "Y" },
            venue: {},
          },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.data).toHaveLength(1);
    expect(r.data[0]!.entityExternalId).toBe("iplt20_2026_5");
  });

  it("falls back to 'tba' slug when team name is missing", () => {
    const data = {
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "1",
            team1: {},
            team2: {},
            venue: {},
          },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.data).toHaveLength(1);
    expect(r.data[0]!.payload.homeTeamSlug).toBe("tba");
    expect(r.data[0]!.payload.awayTeamSlug).toBe("tba");
    expect(r.data[0]!.payload.homeTeamExternalId).toBe("");
    expect(r.data[0]!.payload.scheduledStartAt).toBe(0);
  });

  it("falls back to scheduledStartAt=0 when startDate is unparseable", () => {
    const data = {
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "1",
            startDate: "not-a-date",
            team1: { teamName: "A" },
            team2: { teamName: "B" },
            venue: {},
          },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.data[0]!.payload.scheduledStartAt).toBe(0);
  });

  it("normalises non-string team names safely (no crash)", () => {
    const data = {
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "1",
            team1: { teamName: 123 },
            team2: { teamName: { weird: true } },
            venue: {},
          },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.data).toHaveLength(1);
    expect(r.data[0]!.payload.homeTeamSlug).toBe("123");
    expect(r.data[0]!.payload.awayTeamSlug).toMatch(/[a-z]/);
  });

  it("strips officialMatchNumber when it is 0 / non-numeric", () => {
    const data = {
      matchScheduleMap: [
        {
          matchInfo: {
            matchId: "1",
            matchNumber: "abc",
            team1: { teamName: "A" },
            team2: { teamName: "B" },
            venue: {},
          },
        },
      ],
    };
    const r = parseFixturesJson(data, "2026");
    expect(r.data[0]!.payload.officialMatchNumber).toBeUndefined();
  });

  it("preserves valid entries even when one entry blows up", () => {
    const explosive = {
      get matchInfo() {
        throw new Error("bad accessor");
      },
    };
    const ok = {
      matchInfo: {
        matchId: "ok",
        team1: { teamName: "A" },
        team2: { teamName: "B" },
        venue: {},
      },
    };
    const r = parseFixturesJson({ matchScheduleMap: [explosive, ok] }, "2026");
    expect(r.data).toHaveLength(1);
    expect(r.data[0]!.entityExternalId).toBe("iplt20_2026_ok");
    expect(r.warnings.some((w) => w.includes("iplt20 fixture parse error"))).toBe(true);
  });

  it("does not throw on primitive inputs", () => {
    expect(() => parseFixturesJson(42, "2026")).not.toThrow();
    expect(() => parseFixturesJson("string", "2026")).not.toThrow();
    expect(() => parseFixturesJson(true, "2026")).not.toThrow();
  });
});
