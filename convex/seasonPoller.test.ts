import { convexTest } from "convex-test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { convexFunctionModules as modules } from "../convex-test-modules";

function res(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: `HTTP ${status}`,
    headers: new Headers(),
    text: async () => body,
  } as unknown as Response;
}

describe("seasonPoller.tick", () => {
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    process.env.SCRAPE_MIN_DELAY_MS = "0";
  });
  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("ensures sources, persists endpoints, and fetches both standings + competition squad", async () => {
    const fetchMock = vi.fn().mockResolvedValue(res(200, "{}"));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const t = convexTest(schema, modules);
    const r = await t.action(internal.seasonPoller.tick, {});
    expect(r).toBeNull();

    const sources = await t.run(async (ctx) => ctx.db.query("sources").collect());
    expect(sources).toHaveLength(4);

    const endpoints = await t.run(async (ctx) =>
      ctx.db.query("sourceEndpoints").collect(),
    );
    expect(endpoints).toHaveLength(2);
    const kinds = endpoints.map((e) => e.kind).sort();
    expect(kinds).toEqual(["squad", "standings"]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const urls = fetchMock.mock.calls.map((c) => c[0] as string).sort();
    expect(urls[0]).toContain("/feeds/squads/284-competitionsquad.js");
    expect(urls[1]).toContain("/feeds/stats/284-groupstandings.js");
  });

  it("upserts standings rows when the standings feed returns valid JSONP", async () => {
    const standingsBody = `ongroupstandings(${JSON.stringify({
      points: [
        {
          TeamID: "13",
          TeamCode: "CSK",
          TeamName: "Chennai Super Kings",
          Matches: "5",
          Wins: "3",
          Loss: "2",
          NoResult: "0",
          Tied: "0",
          Points: "6",
          NetRunRate: "0.45",
          OrderNo: "1",
        },
      ],
    })});`;
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("groupstandings")) return res(200, standingsBody);
      return res(200, `onCompetitionSquad(${JSON.stringify({ teams: [], squads: [] })})`);
    }) as unknown as typeof fetch;

    const t = convexTest(schema, modules);
    await t.action(internal.seasonPoller.tick, {});

    const rows = await t.run(async (ctx) => ctx.db.query("standingsRows").collect());
    expect(rows).toHaveLength(1);
    expect(rows[0]!.points).toBe(6);
    expect(rows[0]!.netRunRate).toBeCloseTo(0.45);
    expect(rows[0]!.position).toBe(1);
    const teams = await t.run(async (ctx) => ctx.db.query("teams").collect());
    expect(teams.map((x) => x.slug)).toContain("chennai-super-kings");
  });

  it("upserts players + memberships when the squad feed returns valid JSONP", async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("competitionsquad")) {
        return res(
          200,
          `onCompetitionSquad(${JSON.stringify({
            teams: [{ TeamID: "13", TeamName: "Chennai Super Kings", TeamImage: "x" }],
            squads: [
              {
                TeamID: "13",
                TeamCode: "CSK",
                TeamName: "Chennai Super Kings",
                PlayerName: "Ruturaj Gaikwad (c)",
                PlayerShortName: "R Gaikwad",
                PlayerID: "p_1",
                BattingType: "Right Hand Batsman",
                BowlingProficiency: "Right Arm Off Spinner",
                PlayerSkill: "Batsman",
              },
            ],
          })})`,
        );
      }
      return res(200, "ongroupstandings({})");
    }) as unknown as typeof fetch;

    const t = convexTest(schema, modules);
    await t.action(internal.seasonPoller.tick, {});

    const players = await t.run(async (ctx) => ctx.db.query("players").collect());
    expect(players).toHaveLength(1);
    expect(players[0]!.fullName).toBe("Ruturaj Gaikwad");
    const memberships = await t.run(async (ctx) =>
      ctx.db.query("squadMemberships").collect(),
    );
    expect(memberships).toHaveLength(1);
  });

  it("does not throw when the upstream feeds error out", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(res(500, "boom")) as unknown as typeof fetch;
    const t = convexTest(schema, modules);
    await expect(t.action(internal.seasonPoller.tick, {})).resolves.toBeNull();
  });
});
