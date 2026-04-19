import { describe, it, expect } from "vitest";
import { parseEspnSeriesScheduleJson } from "./espnSchedule.js";

describe("parseEspnSeriesScheduleJson", () => {
  it("collects nested match-like objects", () => {
    const json = {
      content: {
        schedule: {
          groups: [
            {
              matches: [
                {
                  objectId: "1527689",
                  startDate: 1_774_000_000_000,
                  teams: [{ name: "Rajasthan Royals" }, { name: "Royal Challengers Bengaluru" }],
                },
              ],
            },
          ],
        },
      },
    };
    const r = parseEspnSeriesScheduleJson(json);
    expect(r.data.length).toBeGreaterThanOrEqual(1);
    const m = r.data.find((x) => x.matchId === "1527689");
    expect(m).toBeDefined();
    expect(m!.homeName).toContain("Rajasthan");
  });
});
