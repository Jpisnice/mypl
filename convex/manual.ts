import { v } from "convex/values";
import type { ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { action } from "./_generated/server";
import type { ExternalMatchLinkRunResult } from "./externalMatchLink.js";

/**
 * Public actions that let an operator (or the dashboard) kick off the iplt20
 * pollers manually. They simply forward to the internal scheduler/actions so
 * the same code paths run as a cron tick.
 */

export const triggerDiscover = action({
  args: {},
  returns: v.object({ ok: v.boolean(), message: v.string(), count: v.number() }),
  handler: async (
    ctx: ActionCtx,
  ): Promise<{ ok: boolean; message: string; count: number }> => {
    return await ctx.runAction(internal.discover.run, {});
  },
});

export const triggerSeasonPoll = action({
  args: {},
  returns: v.null(),
  handler: async (ctx: ActionCtx): Promise<null> => {
    await ctx.runAction(internal.seasonPoller.tick, {});
    return null;
  },
});

export const triggerMatchPoll = action({
  args: { matchCanonicalId: v.string() },
  returns: v.null(),
  handler: async (ctx: ActionCtx, args: { matchCanonicalId: string }): Promise<null> => {
    await ctx.runAction(internal.matchPoller.tick, {
      matchCanonicalId: args.matchCanonicalId,
    });
    return null;
  },
});

export const triggerLivePoll = action({
  args: { matchCanonicalId: v.string() },
  returns: v.null(),
  handler: async (ctx: ActionCtx, args: { matchCanonicalId: string }): Promise<null> => {
    await ctx.runAction(internal.livePoller.tick, {
      matchCanonicalId: args.matchCanonicalId,
    });
    return null;
  },
});

async function triggerExternalMatchLinkHandler(
  ctx: ActionCtx,
  args: { seasonYear?: number },
): Promise<ExternalMatchLinkRunResult> {
  const out: ExternalMatchLinkRunResult = await ctx.runAction(internal.externalMatchLink.run, {
    seasonYear: args.seasonYear,
  });
  return out;
}

export const triggerExternalMatchLink = action({
  args: { seasonYear: v.optional(v.number()) },
  returns: v.object({
    ok: v.boolean(),
    message: v.string(),
    linked: v.number(),
    warnings: v.array(v.string()),
  }),
  handler: triggerExternalMatchLinkHandler,
});

/**
 * One-shot bootstrap: ensures sources, runs discover, then a season poll. Use
 * after a fresh deploy or whenever the database is empty.
 */
export const bootstrap = action({
  args: {},
  returns: v.object({ discovered: v.number(), message: v.string() }),
  handler: async (
    ctx: ActionCtx,
  ): Promise<{ discovered: number; message: string }> => {
    await ctx.runMutation(internal.seed.ensureSources, {});
    const r = await ctx.runAction(internal.discover.run, {});
    await ctx.runAction(internal.seasonPoller.tick, {});
    return { discovered: r.count, message: r.message };
  },
});
