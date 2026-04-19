// #region agent log
/**
 * Pre-flight scan for Convex `import.meta` / `_test/modules` push failures.
 * Run from repo root: `npm run debug:convex-scan`
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SESSION = "20ca6b";
const INGEST = "http://127.0.0.1:7518/ingest/cd3fb9d9-3f5c-4483-a32c-4a6b92f7830e";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, "..");
const LOG = path.join(REPO, "debug-20ca6b.log");
const CONVEX = path.join(REPO, "convex");

function emit(payload) {
  const line =
    JSON.stringify({
      sessionId: SESSION,
      timestamp: Date.now(),
      ...payload,
    }) + "\n";
  fs.writeFileSync(LOG, line, { flag: "a" });
  fetch(INGEST, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Debug-Session-Id": SESSION,
    },
    body: JSON.stringify({ sessionId: SESSION, timestamp: Date.now(), ...payload }),
  }).catch(() => {});
}

function walk(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, name.name);
    if (name.isDirectory()) walk(p, acc);
    else acc.push(p);
  }
  return acc;
}

function main() {
  fs.writeFileSync(LOG, "");
  emit({
    hypothesisId: "H0",
    location: "scripts/debug-scan-convex.mjs:main",
    message: "scan_start",
    data: { cwd: process.cwd(), repo: REPO, convexDir: CONVEX },
  });

  const rel = (abs) => path.relative(REPO, abs).replace(/\\/g, "/");

  const testTs = path.join(CONVEX, "_test", "modules.ts");
  const testJs = path.join(CONVEX, "_test", "modules.js");
  emit({
    hypothesisId: "H1",
    location: "scripts/debug-scan-convex.mjs:_test",
    message: "_test_modules_paths",
    data: {
      modulesTsExists: fs.existsSync(testTs),
      modulesJsExists: fs.existsSync(testJs),
      testDirExists: fs.existsSync(path.join(CONVEX, "_test")),
    },
  });
  if (fs.existsSync(testTs)) {
    const body = fs.readFileSync(testTs, "utf8");
    emit({
      hypothesisId: "H1",
      location: "scripts/debug-scan-convex.mjs:read",
      message: "modules_ts_content_flags",
      data: {
        byteLength: body.length,
        hasImportMetaSubstring: body.includes("import.meta"),
        head: body.slice(0, 400),
      },
    });
  }

  const hits = [];
  for (const f of walk(CONVEX)) {
    if (!/\.(ts|tsx|mts|cts|js|mjs|cjs|md|json)$/i.test(f)) continue;
    const body = fs.readFileSync(f, "utf8");
    if (!body.includes("import.meta")) continue;
    const lines = body.split(/\r?\n/);
    const lineNums = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes("import.meta")) lineNums.push({ n: i + 1, s: lines[i].slice(0, 160) });
    }
    hits.push({ file: rel(f), lineNums });
  }
  emit({
    hypothesisId: "H2",
    location: "scripts/debug-scan-convex.mjs:scan",
    message: "import_meta_substring_hits_under_convex",
    data: { count: hits.length, hits },
  });

  /** Mirrors Convex entryPoints() skip rule: basename with >1 "." is skipped (e.g. *.test.ts). */
  const convexEntryLike = [];
  for (const f of walk(CONVEX)) {
    if (!f.endsWith(".ts") && !f.endsWith(".tsx")) continue;
    const rel = path.relative(CONVEX, f).replace(/\\/g, "/");
    if (rel.startsWith("_generated/")) continue;
    const base = path.basename(f);
    if (base.startsWith(".") || base.startsWith("#")) continue;
    if (base === "schema.ts" || base === "schema.js") continue;
    const dotCount = (base.match(/\./g) || []).length;
    if (dotCount > 1) continue;
    convexEntryLike.push(rel);
  }
  emit({
    hypothesisId: "H7",
    location: "scripts/debug-scan-convex.mjs:entrypoint_rule",
    message: "would_be_convex_entry_ts_single_dot_basename",
    data: {
      count: convexEntryLike.length,
      under_test: convexEntryLike.filter((r) => r.startsWith("_test/")),
      note: "Convex skips only basenames with MORE than one dot; modules.ts is NOT skipped",
    },
  });

  emit({
    hypothesisId: "H4",
    location: "scripts/debug-scan-convex.mjs:convex_json",
    message: "convex_json_functions_field",
    data: (() => {
      try {
        const j = JSON.parse(fs.readFileSync(path.join(REPO, "convex.json"), "utf8"));
        return { functions: j.functions ?? null };
      } catch (e) {
        return { error: String(e) };
      }
    })(),
  });

  emit({
    hypothesisId: "H0",
    location: "scripts/debug-scan-convex.mjs:main",
    message: "scan_end",
    data: {},
  });
}

main();
// #endregion agent log
