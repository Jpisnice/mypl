import { describe, it, expect } from "vitest";
import { parseCricbuzzMiniScoreJson } from "./cricbuzzMiniScore.js";

describe("parseCricbuzzMiniScoreJson", () => {
  it("parses inningsScoreList", () => {
    const json = {
      miniscore: {
        matchScoreDetails: {
          state: "Innings break",
          inningsScoreList: [
            {
              inningsId: 1,
              score: 120,
              wickets: 3,
              overs: "15.2",
              batTeamId: "1",
            },
          ],
        },
        batsmanStriker: { batName: "A", batRuns: 40, batBalls: 30 },
        bowlerStriker: { bowlName: "B", bowlOvs: "3", bowlRuns: 20, bowlWkts: 1 },
        currentRunRate: 7.8,
      },
    };
    const r = parseCricbuzzMiniScoreJson(json);
    expect(r.data).not.toBeNull();
    expect(r.data!.inningsScores[0]!.runs).toBe(120);
    expect(r.data!.inningsScores[0]!.wickets).toBe(3);
    expect(r.data!.currentBatters).toHaveLength(1);
  });
});
