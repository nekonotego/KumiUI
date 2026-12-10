/**
 * One command for every kind of page:
 *   npm run check -- page.spec.json                 a json-render spec (ours or any catalog)
 *   npm run check -- a2ui-messages.json             A2UI 1.0 messages
 *   npm run check -- https://example.com            a live page (Lovable, v0, anything) — needs Python + Playwright
 *   npm run check -- ./dist/index.html              a local HTML file
 * Options:
 *   --intent "给老板看的周报"   what the page is for (picks the good-page patterns to compare against)
 *   --md report.md            Markdown report (e.g. for a pull-request comment)
 *   --json report.json        machine-readable report
 *   --html report.html        one file to send to a client or a manager (opens in any browser, includes a screenshot)
 *   --lang zh|en|ja           report language (default zh)
 *   --no-mobile, --no-interact   skip the phone/tablet widths, or the keyboard and dialog walk (URL only)
 *   --fail-on error|warn      exit 1 when anything at that level or worse is found (default: error)
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkA2UI, checkSpec, detect, fromRendered, toHTML, toMarkdown, toText, type Lang, type Report } from "../src/check/report";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const intent = opt("intent");
const md = opt("md");
const json = opt("json");
const html = opt("html");
const lang = (opt("lang") ?? "zh") as Lang;
if (!["zh", "en", "ja"].includes(lang)) { console.error("--lang 只能是 zh、en、ja"); process.exit(2); }
const failOn = (opt("fail-on") ?? "error") as "error" | "warn";
const flags = ["--no-mobile", "--no-interact"].filter((f) => { const i = args.indexOf(f); if (i < 0) return false; args.splice(i, 1); return true; });
const target = args.find((a) => !a.startsWith("--"));
if (!target) { console.error("用法：npm run check -- <页面文件 | A2UI 文件 | 网址 | HTML 文件> [--intent 需求] [--md 报告.md] [--json 报告.json] [--fail-on error|warn]"); process.exit(2); }

// packs (incl. Pro, when present) register their components, so their pages count as "known"
await import("../src/packs").catch(() => {});

let report: Report;
const isPage = /^https?:\/\//i.test(target) || /\.html?$/i.test(target);
if (isPage) {
  const dir = mkdtempSync(join(tmpdir(), "kumi-check-"));
  const out = join(dir, "r.json"), shotFile = join(dir, "shot.jpg");
  try {
    execFileSync("python3", [new URL("./check_url.py", import.meta.url).pathname, "--json", out, "--lang", lang, ...(html ? ["--shot", shotFile] : []), ...flags, "--", target], { stdio: ["ignore", "ignore", "inherit"], timeout: 300_000 });
  } catch {
    console.error("网址检查没能运行：需要 Python 3 和 Playwright（pip install playwright && python -m playwright install chromium）");
    process.exit(2);
  }
  const shot = html && existsSync(shotFile) ? `data:image/jpeg;base64,${readFileSync(shotFile).toString("base64")}` : undefined;
  report = fromRendered(JSON.parse(readFileSync(out, "utf8")), target, shot);
} else {
  if (!existsSync(target)) { console.error(`找不到文件：${target}`); process.exit(2); }
  const data = JSON.parse(readFileSync(target, "utf8"));
  const kind = detect(data);
  if (kind === "spec") report = checkSpec(data, { intent, name: target, lang });
  else if (kind === "a2ui") report = checkA2UI(data, { intent, name: target, lang });
  else { console.error("认不出这个 JSON：需要 json-render 页面（有 root 和 elements）或 A2UI 消息数组"); process.exit(2); }
}

console.log(toText(report));
if (md) writeFileSync(md, toMarkdown(report) + "\n");
if (json) writeFileSync(json, JSON.stringify({ ...report, shot: undefined }, null, 1));
if (html) writeFileSync(html, toHTML(report));
const s = report.summary;
process.exit(s.errors > 0 || (failOn === "warn" && s.warns > 0) ? 1 : 0);
