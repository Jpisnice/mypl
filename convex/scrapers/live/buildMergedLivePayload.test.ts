import { describe, it, expect } from "vitest";
import { mergeLiveProjectionPayload } from "./buildMergedLivePayload.js";
import type { NormalizedMatchSummary } from "../parsers/iplt20MatchSummary.js";

describe("mergeLiveProjectionPayload", () => {
  it("prefers Cricbuzz scoreline over IPL when mini is present", () => {
    const summary = {
      matchExternalId: "1",
      matchName: "A vs B",
      status: "Live",
      isMatchEnd: false,
      scheduledStartAt: 0,
      homeTeamExternalId: "h",
      homeTeamName: "H",
      awayTeamExternalId: "a",
      awayTeamName: "A",
      innings: [],
      raw: {},
    } as NormalizedMatchSummary;
    const merged = mergeLiveProjectionPayload({
      summary,
      rawIplRoot: {},
      cricbuzz: {
        inningsScores: [
          {
            inningsNumber: 1,
            runs: 99,
            wickets: 1,
            legalBalls: 60,
            oversDisplay: "10.0",
            battingTeamExternalId: "",
            state: "In progress",
          },
        ],
      },
      espn: { scoreStrip: "ESPN override" },
    });
    expect(merged.scoreline).toBe("99/1 (10.0)");
    expect(merged.statusText).toBe("In progress");
  });
});
