import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

/**
 * Stable JSON serialization with sorted object keys so two payloads that
 * differ only in key ordering hash to the same string. Used to detect
 * "no-op" projection updates and avoid writes that just trigger OCC retries.
 */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`)
    .join(",")}}`;
}

export const setProjection = internalMutation({
  args: {
    matchId: v.string(),
    payload: v.any(),
    seq: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("liveMatchProjections")
      .withIndex("by_matchId", (q) => q.eq("matchId", args.matchId))
      .unique();
    if (existing) {
      // Skip the write entirely when the payload is byte-identical (modulo
      // key ordering) — multiple pollers (livePoller.tick, livePoller.sweep,
      // matchPoller.tick) frequently re-deliver the same snapshot, and writing
      // it again only causes OCC contention on this hot row.
      if (stableStringify(existing.payload) === stableStringify(args.payload)) {
        return null;
      }
      await ctx.db.patch(existing._id, {
        payload: args.payload,
        seq: args.seq,
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.insert("liveMatchProjections", {
        matchId: args.matchId,
        payload: args.payload,
        seq: args.seq,
        updatedAt: Date.now(),
      });
    }
    return null;
  },
});
