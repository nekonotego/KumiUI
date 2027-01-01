#!/usr/bin/env node
/**
 * Every check in one run: `npm run test:all` (add `-- --quick` to leave out the three that take minutes).
 * It builds the app, starts the two local servers some tests need (the built app on :4173, the component bench on :5180),
 * runs each suite in turn, stops only the servers it started, and prints one line per suite. Exit 1 if any failed.
 */
import { spawn, spawnSync } from "node:child_process";

const quick = process.argv.includes("--quick");
const SLOW = new Set(["test:blocks", "test:colours", "test:audit", "test:attack", "test:language"]);
const SUITES = ["test:tokens", "test:ui-i18n", "test:i18n", "test:es", "test:library", "test:security", "test:accounts", "test:sources", "test:a2ui", "test:custom", "test:judge",
  "test:check", "test:fix", "test:taste", "test:gate", "test:bookmarklet", "test:bundle", "test:batch", "test:wcag22", "test:motion", "test:edge", "test:launch", "test:site", "test:business", "test:personas",
  "test:states", "test:press", "test:tap", "test:controls", "test:contrast", "test:styles", "test:use", "test:people", "test:import", "test:studio", "test:place", "test:blocks", "test:colours", "test:export", "test:public", "test:shuffle", "test:own", "test:inbox", "test:mcp-client", "test:react", "harness", "test:attack", "test:language", "test:audit"].filter((s) => !(quick && SLOW.has(s)));

const run = (cmd, args) => spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 64 << 20 });
const up = async (port) => { for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${port}/`); return true; } catch { await new Promise((r) => setTimeout(r, 500)); } } return false; };

const started = [];
const serve = async (port, cmd, args, opts) => {
  try { await fetch(`http://localhost:${port}/`); return; } catch { /* not running: start it */ }
  const p = spawn(cmd, args, { stdio: "ignore", ...opts }); started.push(p);
  if (!(await up(port))) throw new Error(`nothing answers on :${port}`);
};
const stop = () => { for (const p of started) try { p.kill(); } catch { /* already gone */ } };
process.on("exit", stop); process.on("SIGINT", () => { stop(); process.exit(130); });

let failed = 0; const rows = [];
const step = (name, cmd, args) => {
  const t = Date.now(); const r = run(cmd, args); const ok = r.status === 0; if (!ok) failed++;
  rows.push([ok ? "✓" : "✗", name, `${Math.round((Date.now() - t) / 1000)}s`]);
  console.log(`${ok ? "✓" : "✗"} ${name} (${rows.at(-1)[2]})`);
  if (!ok) console.log((r.stdout + r.stderr).split("\n").filter((l) => /✗|Error|error TS|failed|失败/.test(l)).slice(0, 12).join("\n"));
};

step("types", "npx", ["tsc", "-p", "."]);
step("build", "npm", ["run", "-s", "build"]);
await serve(4173, "python3", ["-m", "http.server", "4173"], { cwd: "dist" });
await serve(5180, "npx", ["vite", "scripts/adv", "--config", "vite.config.ts", "--port", "5180"]);
for (const s of SUITES) step(s, "npm", ["run", "-s", s]);
stop();
console.log(`\n${rows.length - failed}/${rows.length} passed${quick ? " (quick: audit, attack and language left out)" : ""}`);
process.exit(failed ? 1 : 0);
