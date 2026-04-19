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
      title: v.string(),
      subtitle: v.optional(v.string()),
      slug: v.optional(v.string()),
      primaryColor: v.optional(v.string()),
      secondaryColor: v.optional(v.string()),
      abbr: v.optional(v.string()),
      profileImageUrl: v.optional(v.string()),
      status: v.optional(v.string()),
      scheduledStartAt: v.optional(v.number()),
    }),
  ),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];
    const rows = await ctx.db
      .query("favorites")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    const out: Array<{
      _id: typeof rows[number]["_id"];
      kind: typeof rows[number]["kind"];
      refCanonicalId: string;
      title: string;
      subtitle?: string;
      slug?: string;
      primaryColor?: string;
      secondaryColor?: string;
      abbr?: string;
      profileImageUrl?: string;
      status?: string;
      scheduledStartAt?: number;
    }> = [];
    for (const r of rows) {
      if (r.kind === "team") {
        const team = await ctx.db
          .query("teams")
          .withIndex("by_canonicalId", (q) => q.eq("canonicalId", r.refCanonicalId))
          .unique();
        out.push({
          _id: r._id,
          kind: r.kind,
          refCanonicalId: r.refCanonicalId,
          title: team?.name ?? r.refCanonicalId,
          subtitle: team?.shortName,
          slug: team?.slug,
          primaryColor: team?.primaryColor,
          secondaryColor: team?.secondaryColor,
          abbr: team?.abbr ?? team?.shortName?.slice(0, 3).toUpperCase(),
        });
      } else if (r.kind === "player") {
        const p = await ctx.db
          .query("players")
          .withIndex("by_canonicalId", (q) => q.eq("canonicalId", r.refCanonicalId))
          .unique();
        out.push({
          _id: r._id,
          kind: r.kind,
          refCanonicalId: r.refCanonicalId,
          title: p?.displayName ?? p?.fullName ?? r.refCanonicalId,
          subtitle: p?.primaryRole,
          slug: p?.slug,
          profileImageUrl: p?.profileImageUrl,
        });
      } else {
        const m = await ctx.db
          .query("matches")
          .withIndex("by_canonicalId", (q) => q.eq("canonicalId", r.refCanonicalId))
          .unique();
        out.push({
          _id: r._id,
          kind: r.kind,
          refCanonicalId: r.refCanonicalId,
          title: m?.displayTitle ?? r.refCanonicalId,
          status: m?.status,
          scheduledStartAt: m?.scheduledStartAt,
        });
      }
    }
    return out;
  },
});

export const isFavorited = query({
  args: {
    kind: v.union(v.literal("team"), v.literal("player"), v.literal("match")),
    refCanonicalId: v.string(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return false;
    const existing = await ctx.db
      .query("favorites")
      .withIndex("by_user_ref", (q) =>
        q.eq("userId", userId).eq("kind", args.kind).eq("refCanonicalId", args.refCanonicalId),
      )
      .unique();
    return existing !== null;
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
