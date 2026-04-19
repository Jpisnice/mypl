/**
 * Cricbuzz `/api/cricket-match/{matchId}/commentary` JSON — ball-by-ball items.
 */

export type MatchEventType =
  | "WICKET"
  | "OVER_BREAK"
  | "FREE_HIT"
  | "NO_BALL"
  | "WIDE"
  | "BYE"
  | "LEG_BYE"
  | "SIX"
  | "FOUR"
  | "DOT"
  | "RUNS";

export type NormalizedCommentaryItem = {
  commId: string;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  batRuns: number;
  totalRuns: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  penaltyRuns: number;
  isWicket: boolean;
  isBoundary: boolean;
  isFreeHit: boolean;
  isOverBreak: boolean;
  eventType: MatchEventType;
  shortText: string;
  bowlerName?: string;
  strikerName?: string;
  cricbuzzEvent?: string;
  observedAt: number;
};

export type CricbuzzCommentaryParseResult = {
  items: NormalizedCommentaryItem[];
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

/** Stable short id for legacy `comm_lines` rows that lack `commId`. */
export function hashShort(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function pickCommentaryArray(root: Record<string, unknown>): unknown[] | null {
  const tryArr = (v: unknown): unknown[] | null =>
    Array.isArray(v) && v.length > 0 ? v : null;
  return (
    tryArr(root["commentaryList"]) ??
    tryArr(root["commentList"]) ??
    (() => {
      const comm = root["commentary"];
      if (comm && typeof comm === "object" && !Array.isArray(comm)) {
        return tryArr((comm as Record<string, unknown>)["commentaryList"]);
      }
      return null;
    })() ??
    tryArr(root["comm_lines"])
  );
}

function strikerNameFrom(o: Record<string, unknown>): string | undefined {
  const st = o["batsmanStriker"] as Record<string, unknown> | undefined;
  if (!st || typeof st !== "object") return undefined;
  const name = s(st["batName"] ?? st["name"]);
  return name || undefined;
}

function bowlerNameFrom(o: Record<string, unknown>): string | undefined {
  const bw = o["bowlerStriker"] as Record<string, unknown> | undefined;
  if (!bw || typeof bw !== "object") return undefined;
  const name = s(bw["bowlName"] ?? bw["name"]);
  return name || undefined;
}

/** Derive MatchEventType from cricbuzz fields (priority order per plan). */
export function classifyCommentaryBall(o: {
  commText: string;
  event: string;
  batRuns: number;
  totalRuns: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
  isWicket: boolean;
  isBoundary: boolean;
}): MatchEventType {
  const text = o.commText.toLowerCase();
  const ev = o.event.toUpperCase();

  if (o.isWicket || ev === "WICKET") return "WICKET";
  if (ev === "OVER_BREAK" || o.commText.trim().toLowerCase().startsWith("end of over"))
    return "OVER_BREAK";
  if (/\bfree hit\b/i.test(o.commText) || ev === "FREE_HIT" || ev === "FREEHIT") return "FREE_HIT";
  if (o.noBalls > 0 || ev === "NO_BALL" || ev === "NOBALL" || /\bno ball\b/i.test(text))
    return "NO_BALL";
  if (o.wides > 0 || ev === "WIDE" || /\bwide\b/i.test(text)) return "WIDE";
  // Leg bye before plain bye — "leg bye" text contains the word "bye".
  if (o.legByes > 0 || ev === "LEG_BYE" || /\bleg bye\b|\b1lb\b|\blb\b/i.test(text)) return "LEG_BYE";
  if (o.byes > 0 || ev === "BYE" || /\bbye\b/i.test(text)) return "BYE";
  if (o.batRuns === 6 || ev === "SIX") return "SIX";
  if (o.batRuns === 4 || ev === "FOUR") return "FOUR";
  if (o.totalRuns === 0) return "DOT";
  return "RUNS";
}

function normalizeOneItem(
  o: Record<string, unknown>,
  observedAt: number,
  syntheticIndex: number,
): NormalizedCommentaryItem | null {
  const commFromLegacy = s(o["comm"]);
  const commText = s(o["commText"] ?? o["commentary"] ?? o["description"] ?? commFromLegacy);
  let commId = s(o["commId"] ?? o["id"] ?? o["ballId"] ?? o["ballID"] ?? o["timestamp"]);
  if (!commId && commText) {
    const oNo = s(o["o_no"] ?? o["overStr"]);
    commId = `cb_syn_${syntheticIndex}_${hashShort(`${commText.slice(0, 160)}|${oNo}`)}`;
  }
  if (!commId) return null;

  const inningsNumber = n(o["inningsNumber"] ?? o["inningNumber"] ?? o["inningsId"], 1);
  let overNumber = n(o["overNumber"] ?? o["over"], 0);
  let ballInOver = n(o["ballNumber"] ?? o["ballNbr"], 0);
  const oNoStr = s(o["o_no"]);
  if (oNoStr && (overNumber === 0 || ballInOver === 0)) {
    const parts = oNoStr.split(".");
    if (parts.length >= 2) {
      overNumber = overNumber || n(parts[0], 0);
      ballInOver = ballInOver || n(parts[1], 1);
    } else if (parts.length === 1 && overNumber === 0) {
      overNumber = n(parts[0], 0);
    }
  }
  const cricbuzzEvent = s(o["event"]) || undefined;

  const wides = n(o["wides"] ?? o["wide"], 0);
  const noBalls = n(o["noball"] ?? o["noBall"] ?? o["noBalls"], 0);
  const byes = n(o["byes"] ?? o["bye"], 0);
  const legByes = n(o["legbyes"] ?? o["legByes"] ?? o["legbye"], 0);
  const penaltyRuns = n(o["penalty"] ?? o["penaltyRuns"], 0);

  let totalRuns = n(o["totalRuns"] ?? o["runs"], 0);
  const extraTotal = wides + noBalls + byes + legByes + penaltyRuns;
  const batRunsField = n(o["batsmanRuns"] ?? o["batRuns"], NaN);
  let batRuns = Number.isFinite(batRunsField)
    ? batRunsField
    : Math.max(0, totalRuns - extraTotal);

  if (totalRuns === 0 && commFromLegacy && commText) {
    const up = commText.toUpperCase();
    if (/\bSIX\b/.test(up)) {
      totalRuns = 6;
      batRuns = 6;
    } else if (/\bFOUR\b/.test(up)) {
      totalRuns = 4;
      batRuns = 4;
    }
  }

  const isWicket = Boolean(
    o["isWicket"] ??
      o["wicket"] ??
      /wicket|out|bowled|caught|lbw|run out|stumped|hit wicket|retired/i.test(commText),
  );
  const isBoundary = Boolean(o["isBoundary"] ?? o["boundary"]);

  const isFreeHit =
    /\bfree hit\b/i.test(commText) || String(cricbuzzEvent ?? "").toUpperCase().includes("FREE");

  const isOverBreak =
    String(cricbuzzEvent ?? "").toUpperCase() === "OVER_BREAK" ||
    commText.trim().toLowerCase().startsWith("end of over");

  const eventType = classifyCommentaryBall({
    commText,
    event: cricbuzzEvent ?? "",
    batRuns,
    totalRuns,
    wides,
    noBalls,
    byes,
    legByes,
    isWicket,
    isBoundary,
  });

  return {
    commId,
    inningsNumber,
    overNumber,
    ballInOver: ballInOver || 1,
    batRuns,
    totalRuns,
    wides,
    noBalls,
    byes,
    legByes,
    penaltyRuns,
    isWicket,
    isBoundary,
    isFreeHit,
    isOverBreak,
    eventType,
    shortText: commText.slice(0, 500),
    bowlerName: bowlerNameFrom(o),
    strikerName: strikerNameFrom(o),
    cricbuzzEvent,
    observedAt,
  };
}

/**
 * Parse commentary JSON string or object; returns normalized tail items (same window as ingest: last 80).
 */
export function parseCricbuzzCommentaryJson(
  data: unknown,
  options?: { tailSize?: number; observedAt?: number },
): CricbuzzCommentaryParseResult {
  const warnings: string[] = [];
  const tailSize = options?.tailSize ?? 80;
  const observedAt = options?.observedAt ?? Date.now();

  if (data == null || typeof data !== "object") {
    warnings.push("cricbuzz commentary: root is not an object");
    return { items: [], warnings };
  }

  const root = data as Record<string, unknown>;
  const list = pickCommentaryArray(root);
  if (!list) {
    warnings.push("cricbuzz commentary: no commentary array found");
    return { items: [], warnings };
  }

  const tail = list.slice(-tailSize);
  const items: NormalizedCommentaryItem[] = [];

  for (let i = 0; i < tail.length; i += 1) {
    const item = tail[i];
    if (!item || typeof item !== "object") continue;
    const normalized = normalizeOneItem(item as Record<string, unknown>, observedAt, i);
    if (normalized) items.push(normalized);
  }

  return { items, warnings };
}
