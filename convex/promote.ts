import { v } from "convex/values";
import { internalMutation } from "./_generated/server";

/** Placeholder for future source-priority merge from normalizedRecords. */
export const noop = internalMutation({
  args: {},
  returns: v.null(),
  handler: async () => null,
});
