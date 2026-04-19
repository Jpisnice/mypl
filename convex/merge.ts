import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const upsertExternalRef = internalMutation({
  args: {
    canonicalId: v.string(),
    entityType: v.union(
      v.literal("tournament"),
      v.literal("season"),
      v.literal("team"),
      v.literal("player"),
      v.literal("match"),
    ),
    entityId: v.string(),
    sourceId: v.id("sources"),
    externalId: v.string(),
    sourceUrl: v.optional(v.string()),
  },
  returns: v.id("externalRefs"),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("externalRefs")
      .withIndex("by_source_external", (q) =>
        q.eq("sourceId", args.sourceId).eq("entityType", args.entityType).eq("externalId", args.externalId),
      )
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { entityId: args.entityId, sourceUrl: args.sourceUrl });
      return existing._id;
    }
    return await ctx.db.insert("externalRefs", {
      canonicalId: args.canonicalId,
      entityType: args.entityType,
      entityId: args.entityId,
      sourceId: args.sourceId,
      externalId: args.externalId,
      sourceUrl: args.sourceUrl,
    });
  },
});
