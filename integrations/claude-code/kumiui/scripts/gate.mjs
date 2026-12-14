#!/usr/bin/env node
/**
 * KumiUI page gate for Claude Code (plugin hook). No dependencies; runs the KumiUI checker from KUMI_HOME.
 *
 *   gate.mjs record   PostToolUse on Write/Edit: remember page files this session changed
 *   gate.mjs stop     Stop: check them (and KUMI_CHECK_URL if set). Errors → exit 2 with the fix request on stderr,
 *                     which Claude reads and keeps working on. At most KUMI_MAX_ROUNDS blocks per session (default 3),
 *                     then it lets the agent stop and leaves the report path, so a page that cannot pass never loops.
 *
 * Environment (all optional)
 *   KUMI_HOME          a KumiUI checkout with `npm install` done; used instead of the published CLI when set
 *   KUMI_CLI           what npx runs when KUMI_HOME is not set (default github:nekonotego/KumiUI#cli; e.g. kumiui once on npm)
 *   KUMI_GATE=off      turn the gate off for this session
 *   KUMI_CHECK_URL     a running page to check as well, e.g. http://localhost:5173 (for React/Vue/… projects)
 *   KUMI_LANG          zh | en | ja (default zh)
 *   KUMI_FAIL_ON       error | warn (default error)
 *   KUMI_MAX_ROUNDS    default 3
 *
 * What it sends back is the checker's fix request: findings and how to fix them in the checker's own words, never the
 * page's own text (page text could carry instructions aimed at the agent). It blocks only when that request has
 * something in it: items only the owner can settle (real contact details, prices, legal wording) are not something
 * the agent can fix, so they are noted on stderr and the agent may stop.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir, userInfo } from "node:os";
import { extname, isAbsolute, join, resolve } from "node:path";

const mode = process.argv[2];
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch { /* no input */ }
const sid = String(input.session_id ?? "nosession").replace(/[^\w-]/g, "").slice(0, 64) || "nosession";
// one state file per user, project and session: another user on the machine (shared temp dir) or another project
// cannot guess its name and plant page paths or reset the round counter
const who = (() => { try { return userInfo().username; } catch { return process.env.USER ?? process.env.USERNAME ?? ""; } })();
const project = resolve(typeof input.cwd === "string" ? input.cwd : process.cwd());
const tag = createHash("sha256").update(`${who}\0${project}\0${sid}`).digest("hex").slice(0, 24);
const stateFile = join(tmpdir(), `kumi-gate-${tag}.json`);
const load = () => { try { const s = JSON.parse(readFileSync(stateFile, "utf8")); return { pages: Array.isArray(s.pages) ? s.pages.filter((p) => typeof p === "string") : [], ui: !!s.ui, rounds: Number(s.rounds) || 0 }; } catch { return { pages: [], ui: false, rounds: 0 }; } };
const save = (s) => writeFileSync(stateFile, JSON.stringify(s), { mode: 0o600 });

const PAGE = new Set([".html", ".htm"]);
const UI = new Set([".tsx", ".jsx", ".vue", ".svelte", ".astro", ".css", ".scss", ".html", ".htm", ".mdx"]);

if (mode === "record") {
  const f = input.tool_input?.file_path;
  if (typeof f === "string") {
    const abs = isAbsolute(f) ? f : resolve(input.cwd ?? process.cwd(), f);
    const s = load();
    if (PAGE.has(extname(abs).toLowerCase()) && !s.pages.includes(abs)) s.pages.push(abs);
    if (UI.has(extname(abs).toLowerCase())) s.ui = true;
    save(s);
  }
  process.exit(0);
}

if (mode !== "stop") process.exit(0);
if (process.env.KUMI_GATE === "off") process.exit(0);
const home = process.env.KUMI_HOME && existsSync(join(process.env.KUMI_HOME, "package.json")) ? process.env.KUMI_HOME : null;
const cli = process.env.KUMI_CLI || "github:nekonotego/KumiUI#cli";
const win = process.platform === "win32";
// a checkout runs its own script; otherwise npx fetches the small published CLI (cached after the first run).
// In a checkout we start node and tsx directly: no shell, so a page path or a URL holding & or | is checked too.
const tsx = home ? join(home, "node_modules/tsx/dist/cli.mjs") : "";
const runner = home && existsSync(tsx) ? { cmd: process.execPath, pre: [tsx, join(home, "scripts/kumi-check.ts")], cwd: home, shell: false }
  : home ? { cmd: win ? "npm.cmd" : "npm", pre: ["--prefix", home, "run", "-s", "check", "--"], cwd: home, shell: win }
  : { cmd: win ? "npx.cmd" : "npx", pre: ["-y", cli, "check"], cwd: process.cwd(), shell: win };
const s = load();
const url = process.env.KUMI_CHECK_URL;
// npm.cmd / npx.cmd can only be started through cmd.exe, which also reads &, |, ^ and friends out of an argument.
// Only on that path is a target with one of those in its name skipped rather than passed to the shell.
const SHELL_UNSAFE = /[&|<>^"'`%!\r\n]/;
const risky = (x) => runner.shell && SHELL_UNSAFE.test(x);
const unsafe = s.pages.filter((p) => existsSync(p) && risky(p));
// the URL goes through the same filter: a plain query string like ?a=1&b=2 would otherwise be two commands in cmd
const targets = [...s.pages.filter((p) => existsSync(p) && !risky(p)), ...(url && s.ui && !risky(url) ? [url] : [])];
if (unsafe.length) process.stderr.write(`KumiUI: not checked, the file name would be read by the shell: ${unsafe.join(", ")}\n`);
if (!targets.length) process.exit(0);
const max = Number(process.env.KUMI_MAX_ROUNDS ?? 3);
const lang = ["zh", "en", "ja"].includes(process.env.KUMI_LANG) ? process.env.KUMI_LANG : "zh";
const failOn = process.env.KUMI_FAIL_ON === "warn" ? "warn" : "error";
const dir = mkdtempSync(join(tmpdir(), "kumi-gate-"));

const failed = [], manualOnly = [];
for (const [i, t] of targets.entries()) {
  const json = join(dir, `r${i}.json`), prompt = join(dir, `r${i}.txt`);
  // KUMI_CHECK_URL is the developer's own dev server, so the checker's public-addresses-only rule is lifted for it
  const own = t === url ? ["--allow-local"] : [];
  const r = spawnSync(runner.cmd, [...runner.pre, t, "--json", json, "--prompt-out", prompt, "--lang", lang, "--fail-on", failOn, "--no-interact", ...own],
    { encoding: "utf8", timeout: 200_000, cwd: runner.cwd, shell: runner.shell });
  const ask = r.status === 1 && existsSync(prompt) ? readFileSync(prompt, "utf8").trim() : "";
  if (ask) failed.push({ t, prompt: ask, json });
  else if (r.status === 1) manualOnly.push(t);
  // status 2 = the checker could not run (no browser, bad target): say nothing rather than block on our own failure
}
if (manualOnly.length) process.stderr.write(`KumiUI: ${manualOnly.join(", ")}: only items the owner must settle are left (contact details, prices, legal wording); not blocking. Ask the user for them.\n`);
if (!failed.length) { save({ ...s, rounds: 0 }); process.exit(0); }
if (s.rounds >= max) {
  // give up blocking; the agent may stop, and the person can read the reports
  process.stderr.write(`KumiUI: still failing after ${max} rounds; reports: ${failed.map((f) => f.json).join(", ")}\n`);
  save({ ...s, rounds: 0 });
  process.exit(0);
}
save({ ...s, rounds: s.rounds + 1 });
const head = { zh: `KumiUI 检查没有通过（第 ${s.rounds + 1}/${max} 轮）。先改完下面的问题再结束；营业时间、地址、价格、法规上的说法这类只有用户知道的事实，不要自己编，直接问用户。`,
  en: `KumiUI check failed (round ${s.rounds + 1}/${max}). Fix the problems below before finishing; do not invent facts only the owner knows (hours, address, prices, regulated claims) — ask the user.`,
  ja: `KumiUI のチェックに通りませんでした（${s.rounds + 1}/${max} 回目）。下の問題を直してから終えてください。営業時間・住所・価格・法令に関わる表現など、利用者しか知らない事実は作らずに確認してください。` }[lang];
const body = failed.map((f) => `── ${f.t}\n${f.prompt.slice(0, 5000)}`).join("\n\n");
process.stderr.write(`${head}\n\n${body}\n`);
process.exit(2);
