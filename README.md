# IPL 2026 Live Tracker

TanStack Start + Convex app for IPL 2026 fixtures and live match state. Architecture (URL registry, provenance-oriented ingest, JSON-first fetches) is inspired by [Jpisnice/ipl-server](https://github.com/Jpisnice/ipl-server); fetch ergonomics borrow ideas from [Jpisnice/bunscrapper](https://github.com/Jpisnice/bunscrapper).

## Disclaimer (ToS / legal)

Fetching scores from third-party sites may violate their terms of service. This project is for **personal and educational use only**. Prefer official APIs or licensed data for production. You are responsible for compliance with applicable laws and site policies.

## Setup

1. **Node** 20+ recommended.
2. **Convex**: create a project at [convex.dev](https://convex.dev), then run `npx convex dev` from this repo to provision deployment and regenerate `convex/_generated` (replace the temporary stub `api` if present).
3. **Convex Auth** (password): follow [@convex-dev/auth](https://labs.convex.dev/auth) — set `JWT_PRIVATE_KEY`, `JWKS`, `SITE_URL` in the Convex dashboard as directed by `npx @convex-dev/auth`.
4. **Frontend**: copy `.env.example` to `.env` and set `VITE_CONVEX_URL` to your Convex deployment URL.

```bash
npm install
npm run dev          # Vite + TanStack Start
npx convex dev       # Convex backend + codegen
```

## Environment variables

| Variable | Where | Purpose |
|----------|--------|---------|
| `VITE_CONVEX_URL` | `.env` (Vite) | Convex deployment for the browser |
| `JWT_PRIVATE_KEY`, `JWKS`, `SITE_URL` | Convex dashboard | Convex Auth (see auth package docs) |
| `IPL_SEASON` | Convex (optional) | Season string for URLs (defaults / registry use `2026`) |
| `SCRAPE_MIN_DELAY_MS` | Convex actions | Minimum delay between requests to the same host |
| `MATCH_TICK_MS`, `PRE_MATCH_TICK_MS`, `LIVE_TICK_MS` | Convex actions | Poller intervals |

`@convex-dev/ratelimiter` is not wired (peer conflicts with some Convex versions); host throttling lives in `convex/scrapers/lib/rateLimiter.ts` + `fetchLadder.ts`.

## Crons

- Daily: `seed.ensureSources`
- Every 6h: `discover.run` (IPLt20 schedule → fixtures in DB)
- Every 15m: `seasonPoller.tick` (points-table feed warm-up)
- Every 30s: `derived.livePromotionSweep` (re-arms pollers for live-ish matches)

## Unit tests (`convex-test`)

Vitest + `convex-test` use `convex-test-modules.ts` at the **repo root** (not under `convex/`). That file uses Vite’s `import.meta.glob`, which Convex’s deploy bundler cannot load—keeping it outside `convex/` avoids `InvalidModules` / `import.meta unsupported` on `npx convex dev`.

Tests should import: `import { convexFunctionModules as modules } from "../convex-test-modules"`.

Do **not** add `convex/_test/modules.ts`: Convex’s bundler treats every `convex/**/*.ts` whose **basename has only one dot** (e.g. `modules.ts`) as a **real Convex entry point**—unlike `*.test.ts`, which has two dots and is skipped. That is why Vitest’s `import` + `.meta` + `.glob` map must live in **`convex-test-modules.ts` at the repo root**, not under `convex/`. See `convex/_test/README.md`.

`convex.json` sets `aiFiles.enabled: false` so Convex does not regenerate AI snippets under `convex/` that could reintroduce forbidden patterns.

If you still see `Failed to analyze _test/modules.js`, delete `convex/_test/modules.ts` if it exists (OneDrive may restore an old copy), run `npm run debug:convex-scan`, then `npx convex dev` again.

## Credits

- [Jpisnice/ipl-server](https://github.com/Jpisnice/ipl-server) — schema and ingestion patterns  
- [Jpisnice/bunscrapper](https://github.com/Jpisnice/bunscrapper) — scraping / UA ideas  

## License

MIT (unless you choose otherwise). Third-party data remains property of its owners.
