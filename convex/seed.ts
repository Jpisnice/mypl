import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

export const ensureSources = internalMutation({
  args: {},
  returns: v.object({
    iplt20: v.id("sources"),
    bcci: v.id("sources"),
    cricbuzz: v.id("sources"),
    espn: v.id("sources"),
  }),
  handler: async (ctx) => {
    async function ensure(
      name: "iplt20" | "bcci" | "cricbuzz" | "espn",
      baseUrl: string,
      priority: number,
    ) {
      const canonicalId = `source_${name}`;
      const existing = await ctx.db
        .query("sources")
        .withIndex("by_canonicalId", (q) => q.eq("canonicalId", canonicalId))
        .unique();
      if (existing) return existing._id;
      return await ctx.db.insert("sources", {
        canonicalId,
        name,
        baseUrl,
        priority,
        enabled: true,
      });
    }

    const iplt20 = await ensure("iplt20", "https://www.iplt20.com", 1);
    const bcci = await ensure("bcci", "https://www.bcci.tv", 1);
    const cricbuzz = await ensure("cricbuzz", "https://www.cricbuzz.com", 2);
    const espn = await ensure("espn", "https://www.espncricinfo.com", 3);

    return { iplt20, bcci, cricbuzz, espn };
  },
});
