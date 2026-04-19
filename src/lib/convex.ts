import { ConvexReactClient } from "convex/react";

export function createConvexClient() {
  const url = import.meta.env.VITE_CONVEX_URL;
  if (!url) throw new Error("Missing VITE_CONVEX_URL");
  return new ConvexReactClient(url);
}
