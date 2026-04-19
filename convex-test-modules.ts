/// <reference types="vite/client" />

/**
 * Lazy module map for `convex-test` (Vitest only).
 * This file must live **outside** `convex/` — Convex deploy analyzes every non-`*.test.ts`
 * file under `convex/`, and `import.meta.glob` is not supported there.
 *
 * Pattern matches single-extension `.ts`/`.js` files (excludes `*.test.ts`); see
 * https://docs.convex.dev/testing/convex-test
 */
export const convexFunctionModules = import.meta.glob([
  "./convex/**/*.ts",
  "./convex/**/*.js",
  "!./convex/**/*.test.ts",
  "!./convex/**/*.d.ts",
]);
