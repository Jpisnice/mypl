/**
 * IPLT20 per-innings scoring feed parser.
 *
 * Source: `https://ipl-stats-sports-mechanic.s3.ap-south-1.amazonaws.com/ipl/feeds/<matchId>-Innings<n>.js`
 *
 * The body is JSONP: `onScoring({"Innings1":{...}})`. The interesting array is
 * `OverHistory` — one entry per legal/extra delivery, with these per-ball fields:
 *
 *   BallID, BallUniqueID, ActualBallNo, MatchID, InningsNo, BattingTeamID,
 *   StrikerID, NonStrikerID, BatsManName, BowlerID, BowlerName, BowlerType,
 *   OverNo, OverName, BallNo, Runs, BallRuns, RunsText, ActualRuns,
 *   IsOne, IsTwo, IsThree, IsDotball, IsFour, IsSix,
 *   Extras, IsWide, IsNoBall, IsBye, IsLegBye, PenaltyRuns,
 *   IsWicket, WicketType, IsBowlerWicket, OutBatsManID,
 *   Commentry, NewCommentry, UPDCommentry, CommentOver, CommentStrikers,
 *   IsFreeHit, IsBouncer, IsMaiden, IsExtra, ...
 *
 * We intentionally re-use the same `MatchEventType` enum the cricbuzz parser uses
 * so downstream ingest / queries / UI don't need to discriminate between sources.
 */

import { stripJsonp } from "../lib/fetchLadder.js";
import type { MatchEventType } from "./cricbuzzCommentary.js";

export type NormalizedIplBallEvent = {
  /** Stable per-ball id (BallUniqueID first, else BallID, else MatchID/InningsNo/OverNo/BallNo). */
  ballKey: string;
  matchExternalId: string;
  inningsNumber: number;
  battingTeamExternalId: string;
  overNumber: number;
  ballInOver: number;
  /** Sequential ball index across the innings (ActualBallNo when present, else best effort). */
  actualBallNo: number;
  batRuns: number;
  totalRuns: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  penaltyRuns: number;
  isWicket: boolean;
  isFreeHit: boolean;
  isBoundary: boolean;
  isMaiden: boolean;
  eventType: MatchEventType;
  shortText: string;
  strikerName?: string;
  bowlerName?: string;
  bowlerType?: string;
  shotType?: string;
  wicketType?: string;
  outBatsmanExternalId?: string;
  /** True iff `OverNo`/`BallNo` indicate end-of-over with `BallNo===0`. */
  isOverBoundaryRow: boolean;
};

export type IplInningsParseResult = {
  inningsNumber: number;
  matchExternalId: string;
  battingTeamExternalId: string;
  /** Total OverHistory rows the feed contained (pre-tail). */
  totalBalls: number;
  items: NormalizedIplBallEvent[];
  warnings: string[];
};

function s(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  return "";
}

function n(v: unknown, def = 0): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const x = Number(v);
    if (Number.isFinite(x)) return x;
  }
  return def;
}

function bool(v: unknown): boolean {
  if (v === true || v === 1 || v === "1") return true;
  if (typeof v === "string") {
    const t = v.trim().toLowerCase();
    return t === "true" || t === "yes" || t === "y";
  }
  return false;
}

function classifyBall(o: {
  isWicket: boolean;
  isFreeHit: boolean;
  noBalls: number;
  wides: number;
  byes: number;
  legByes: number;
  batRuns: number;
  totalRuns: number;
  isFour: boolean;
  isSix: boolean;
}): MatchEventType {
  if (o.isWicket) return "WICKET";
  if (o.isFreeHit && o.noBalls === 0 && o.wides === 0) return "FREE_HIT";
  if (o.noBalls > 0) return "NO_BALL";
  if (o.wides > 0) return "WIDE";
  if (o.legByes > 0) return "LEG_BYE";
  if (o.byes > 0) return "BYE";
  if (o.isSix || o.batRuns === 6) return "SIX";
  if (o.isFour || o.batRuns === 4) return "FOUR";
  if (o.totalRuns === 0) return "DOT";
  return "RUNS";
}

function pickInningsKey(root: Record<string, unknown>): string | null {
  const candidates = ["Innings1", "Innings2", "Innings3", "Innings4"];
  for (const k of candidates) {
    if (root[k] && typeof root[k] === "object") return k;
  }
  for (const k of Object.keys(root)) {
    if (/^innings\d+$/i.test(k)) return k;
  }
  return null;
}

function readOverHistory(inn: Record<string, unknown>): unknown[] | null {
  const oh = inn["OverHistory"];
  if (Array.isArray(oh)) return oh;
  return null;
}

function normalizeOne(o: Record<string, unknown>): NormalizedIplBallEvent | null {
  const matchExternalId = s(o["MatchID"]);
  const inningsNumber = n(o["InningsNo"], 0);
  if (!matchExternalId || inningsNumber <= 0) return null;

  const battingTeamExternalId = s(o["BattingTeamID"]);
  const overNumber = n(o["OverNo"], 0);
  const ballInOver = n(o["BallNo"], 0);
  const actualBallNo = n(o["ActualBallNo"], 0);

  const ballKey =
    s(o["BallUniqueID"]) ||
    s(o["BallID"]) ||
    `iplt20_${matchExternalId}_i${inningsNumber}_o${overNumber}_b${ballInOver}_a${actualBallNo}`;

  const wides = n(o["Wides"] ?? (bool(o["IsWide"]) ? n(o["Extras"], 1) : 0), 0);
  const noBalls = n(o["NoBalls"] ?? (bool(o["IsNoBall"]) ? n(o["Extras"], 1) : 0), 0);
  const byes = n(o["Byes"] ?? (bool(o["IsBye"]) ? n(o["Extras"], 1) : 0), 0);
  const legByes = n(o["LegByes"] ?? (bool(o["IsLegBye"]) ? n(o["Extras"], 1) : 0), 0);
  const penaltyRuns = n(o["PenaltyRuns"], 0);

  const totalRuns = n(o["TotalRuns"] ?? o["Runs"], 0);
  const batRunsField = n(o["BallRuns"] ?? o["BatsmanRuns"] ?? o["ActualRuns"], NaN);
  const extras = wides + noBalls + byes + legByes + penaltyRuns;
  const batRuns = Number.isFinite(batRunsField)
    ? batRunsField
    : Math.max(0, totalRuns - extras);

  const isFour = bool(o["IsFour"]);
  const isSix = bool(o["IsSix"]);
  const isWicket = bool(o["IsWicket"]);
  const isFreeHit = bool(o["IsFreeHit"]);
  const isMaiden = bool(o["IsMaiden"]);
  const isBoundary = isFour || isSix;

  const eventType = classifyBall({
    isWicket,
    isFreeHit,
    noBalls,
    wides,
    byes,
    legByes,
    batRuns,
    totalRuns,
    isFour,
    isSix,
  });

  const commentary =
    s(o["UPDCommentry"]) ||
    s(o["NewCommentry"]) ||
    s(o["Commentry"]) ||
    s(o["CommentOver"]) ||
    s(o["CommentStrikers"]) ||
    "";

  const wicketType = s(o["WicketType"]) || undefined;
  const outBatsmanExternalId = s(o["OutBatsManID"]) || undefined;
  const strikerName = s(o["BatsManName"]) || undefined;
  const bowlerName = s(o["BowlerName"]) || undefined;
  const bowlerType = s(o["BowlerType"]) || undefined;
  const shotType = s(o["ShotType"]) || undefined;

  return {
    ballKey,
    matchExternalId,
    inningsNumber,
    battingTeamExternalId,
    overNumber,
    ballInOver: ballInOver || 1,
    actualBallNo: actualBallNo || 0,
    batRuns,
    totalRuns,
    wides,
    noBalls,
    byes,
    legByes,
    penaltyRuns,
    isWicket,
    isFreeHit,
    isBoundary,
    isMaiden,
    eventType,
    shortText: commentary.slice(0, 500),
    strikerName,
    bowlerName,
    bowlerType,
    shotType,
    wicketType,
    outBatsmanExternalId: outBatsmanExternalId,
    isOverBoundaryRow: ballInOver === 0,
  };
}

/** Parse JSON object; if `data` is a string, strip the JSONP wrapper first. */
export function parseIplt20InningsJson(
  data: unknown,
  options?: { tailSize?: number },
): IplInningsParseResult | null {
  let parsed: unknown = data;
  if (typeof data === "string") {
    try {
      parsed = JSON.parse(stripJsonp(data));
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object") return null;
  const root = parsed as Record<string, unknown>;
  const innKey = pickInningsKey(root);
  if (!innKey) return null;
  const inn = root[innKey] as Record<string, unknown>;
  const oh = readOverHistory(inn);
  if (!oh) return null;

  const tailSize = options?.tailSize ?? 240;
  const tail = oh.slice(-tailSize);

  const items: NormalizedIplBallEvent[] = [];
  let matchExternalId = "";
  let inningsNumber = 0;
  let battingTeamExternalId = "";
  const warnings: string[] = [];

  for (const row of tail) {
    if (!row || typeof row !== "object") continue;
    const norm = normalizeOne(row as Record<string, unknown>);
    if (!norm) continue;
    if (norm.isOverBoundaryRow) continue;
    items.push(norm);
    matchExternalId ||= norm.matchExternalId;
    inningsNumber ||= norm.inningsNumber;
    battingTeamExternalId ||= norm.battingTeamExternalId;
  }

  if (!matchExternalId) {
    warnings.push("iplt20 OverHistory parsed but no matchExternalId");
  }

  return {
    inningsNumber,
    matchExternalId,
    battingTeamExternalId,
    totalBalls: oh.length,
    items,
    warnings,
  };
}
