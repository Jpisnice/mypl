import { describe, it, expect } from "vitest";
import { parseCricbuzzSeriesMatchesJson } from "./cricbuzzMatches.js";

describe("parseCricbuzzSeriesMatchesJson", () => {
  it("parses matchDetailsMap shape", () => {
    const json = {
      matchDetails: [
        {
          matchDetailsMap: {
            match: [
              {
                matchInfo: {
                  matchId: 149790,
                  team1: { teamSName: "CSK", teamName: "Chennai Super Kings" },
                  team2: { teamSName: "DC", teamName: "Delhi Capitals" },
                  startDate: "2026-04-19T10:00:00.000Z",
                  matchDesc: "CSK vs DC",
                  status: "Live",
                },
              },
            ],
          },
        },
      ],
    };
    const r = parseCricbuzzSeriesMatchesJson(json);
    expect(r.data).toHaveLength(1);
    expect(r.data[0]!.matchId).toBe("149790");
    expect(r.data[0]!.homeShort).toBe("CSK");
    expect(r.data[0]!.awayShort).toBe("DC");
  });
});
