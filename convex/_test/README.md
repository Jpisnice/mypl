# Do not add `modules.ts` here

Convex treats almost every `*.ts` under `convex/` as a **deployable entry point**, except files whose **basename contains more than one dot** (for example `*.test.ts` is skipped).

A file named `modules.ts` has only **one** dot, so Convex **will** try to load and analyze it as backend code. Putting Vite-only APIs there breaks `npx convex dev`.

Use **`convex-test-modules.ts` at the repository root** and import it from Vitest tests. See the project README.
