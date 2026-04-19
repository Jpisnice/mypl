import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/auth";

export const list = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("favorites"),
      kind: v.union(v.literal("team"), v.literal("player"), v.literal("match")),
      refCanonicalId: v.string(),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("favorites")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    return rows.map((r) => ({
      _id: r._id,
      kind: r.kind,
      refCanonicalId: r.refCanonicalId,
    }));
  },
});

export const toggle = mutation({
  args: {
    kind: v.union(v.literal("team"), v.literal("player"), v.literal("match")),
    refCanonicalId: v.string(),
  },
  returns: v.object({ favorited: v.boolean() }),
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const existing = await ctx.db
      .query("favorites")
      .withIndex("by_user_ref", (q) =>
        q.eq("userId", userId).eq("kind", args.kind).eq("refCanonicalId", args.refCanonicalId),
      )
      .unique();
    if (existing) {
      await ctx.db.delete(existing._id);
      return { favorited: false };
    }
    await ctx.db.insert("favorites", {
      userId,
      kind: args.kind,
      refCanonicalId: args.refCanonicalId,
    });
    return { favorited: true };
  },
});
