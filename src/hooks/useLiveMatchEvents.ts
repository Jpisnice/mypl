import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

export type LiveMatchEventRow = {
  seq: number;
  emittedAt: number;
  type: string;
  payload: unknown;
};

/**
 * Subscribes to the latest `matchEventLog` rows for a match (newest first).
 * Convex keeps the subscription live — no manual polling.
 */
export function useLiveMatchEvents(matchId: string | undefined, limit = 50) {
  return useQuery(
    api.queries.listLiveMatchEvents,
    matchId ? { matchId, limit } : "skip",
  );
}

/** Tailwind classes for event-type chips (cricket-ish palette). */
export function eventTypeBadgeClass(type: string): string {
  switch (type) {
    case "FOUR":
      return "border border-emerald-500/40 bg-emerald-950/50 text-emerald-200";
    case "SIX":
      return "border border-violet-500/40 bg-violet-950/50 text-violet-200";
    case "WICKET":
      return "border border-red-500/40 bg-red-950/50 text-red-200";
    case "WIDE":
    case "NO_BALL":
      return "border border-amber-500/40 bg-amber-950/50 text-amber-200";
    case "LEG_BYE":
    case "BYE":
      return "border border-cyan-500/40 bg-cyan-950/50 text-cyan-200";
    case "FREE_HIT":
      return "border border-orange-500/40 bg-orange-950/50 text-orange-200";
    case "DOT":
      return "border border-slate-600 bg-slate-900 text-slate-400";
    case "RUNS":
      return "border border-slate-600 bg-slate-900 text-slate-200";
    case "OVER_BREAK":
      return "border border-slate-500/30 bg-slate-800/60 text-slate-400";
    case "score_snapshot":
      return "border border-sky-500/30 bg-sky-950/40 text-sky-200";
    case "STATUS_CHANGE":
    case "INNINGS_BREAK":
    case "TOSS":
      return "border border-indigo-500/30 bg-indigo-950/40 text-indigo-200";
    default:
      return "border border-slate-700 bg-slate-900 text-slate-300";
  }
}

export function formatEventTime(emittedAt: number): string {
  return new Date(emittedAt).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}
