import type { NormalizedMatchSummary } from "../parsers/iplt20MatchSummary.js";
import type { CricbuzzMiniScoreNormalized } from "../parsers/cricbuzzMiniScore.js";
import type { EspnMatchHomeSnippet } from "../parsers/espnMatchHome.js";

export type MergedLiveProjectionPayload = {
  scoreline: string;
  statusText: string;
  inningsLine: string;
  iplt20Summary: Record<string, unknown> | null;
  cricbuzzMini: CricbuzzMiniScoreNormalized | null;
  espnMatchHome: EspnMatchHomeSnippet | null;
};

export function buildScorelineFromIplSummary(summary: NormalizedMatchSummary): string {
  const parts = summary.innings
    .filter((i) => (i.summary && i.summary.trim()) || i.runs > 0 || i.wickets > 0)
    .map((i) => {
      const label = i.teamLabel?.trim();
      const core =
        i.summary?.trim() ||
        `${i.runs}/${i.wickets}` + (i.overs > 0 ? ` (${i.overs})` : "");
      return label ? `${label} ${core}` : core;
    });
  if (parts.length > 0) return parts.join(" | ");
  return summary.matchName || summary.status || "";
}

export function buildInningsLine(summary: NormalizedMatchSummary): string {
  return summary.innings
    .filter((i) => i.runs > 0 || i.wickets > 0 || (i.summary && i.summary.trim()))
    .map((i) => `${i.runs}/${i.wickets} (${i.overs})`)
    .join(" · ");
}

export function mergeLiveProjectionPayload(args: {
  summary: NormalizedMatchSummary | null;
  rawIplRoot: unknown;
  cricbuzz: CricbuzzMiniScoreNormalized | null;
  espn: EspnMatchHomeSnippet | null;
}): MergedLiveProjectionPayload {
  const summary = args.summary;
  const rawFromRoot =
    args.rawIplRoot && typeof args.rawIplRoot === "object"
      ? (args.rawIplRoot as Record<string, unknown>)
      : null;
  const raw =
    summary?.raw && typeof summary.raw === "object"
      ? (summary.raw as Record<string, unknown>)
      : rawFromRoot;
  let scoreline = summary ? buildScorelineFromIplSummary(summary) : "";
  let statusText = summary?.status ?? "";
  if (args.cricbuzz?.inningsScores?.length) {
    const last = args.cricbuzz.inningsScores[args.cricbuzz.inningsScores.length - 1]!;
    const cbLine = `${last.runs}/${last.wickets} (${last.oversDisplay})`;
    if (cbLine.replace(/\s/g, "").length > 2) scoreline = cbLine;
    if (last.state) statusText = last.state;
  } else if (args.espn?.scoreStrip) {
    scoreline = args.espn.scoreStrip;
  }
  if (!args.cricbuzz?.inningsScores?.length && args.espn?.statusText) {
    statusText = args.espn.statusText;
  }
  return {
    scoreline: scoreline || statusText || "—",
    statusText: statusText || "—",
    inningsLine: summary ? buildInningsLine(summary) : "",
    iplt20Summary: raw,
    cricbuzzMini: args.cricbuzz,
    espnMatchHome: args.espn,
  };
}

