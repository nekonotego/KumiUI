/**
 * One command for every kind of page:
 *   npm run check -- page.spec.json                 a json-render spec (ours or any catalog)
 *   npm run check -- a2ui-messages.json             A2UI 1.0 messages
 *   npm run check -- https://example.com            a live page (Lovable, v0, anything) — needs a local Chrome
 *   npm run check -- ./dist/index.html              a local HTML file
 * Options:
 *   --intent "给老板看的周报"   what the page is for (picks the good-page patterns to compare against)
 *   --md report.md            Markdown report (e.g. for a pull-request comment)
 *   --json report.json        machine-readable report
 *   --html report.html        one file to send to a client or a manager (opens in any browser, includes a screenshot)
 *   --pages 5                 a URL: check up to 5 pages of the site (the URL plus pages linked from its navigation), one report
 *   --since old.json          compare with an earlier --json report: what was fixed, what is new
 *   --lang zh|en|ja|zh-TW|ko|es|pt-BR|fr|de|it|nl|pl|ru|tr|vi|id|ar   report language (default zh)
 *   --site example.com --by "Studio"   a client report: the site it is for, who prepared it (style notes left out)
 *   --prompt-out prompt.txt   also write that request to a file (alongside the report, one run)
 *   --prompt                  print a request to paste into the AI builder (Lovable, v0…) instead of the report
 *   --fix [out.html]          local .html only: write a fixed copy + .diff (the original is never changed), check it again, report before → after
 *   --no-mobile, --no-interact   skip the phone/tablet widths, or the keyboard and dialog walk (URL only)
 *   --allow-local             a URL on this machine or this network (a dev server, staging): off by default, as a
 *                             URL is checked through the outbound gate with public addresses only
 *   --fail-on error|warn      exit 1 when anything at that level or worse is found (default: error); style and wording
 *                             opinions never count (the same count as the report's verdict: actionable() in report.ts)
 */
import { checkErrorText, fill, isLang, LANGS, words } from "../src/check/i18n";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { actionable, checkA2UI, checkSpec, compareReports, detect, earlierReport, fromRendered, mergeSite, normUrl, toHTML, toFixPrompt, toMarkdown, toText, type Lang, type Report } from "../src/check/report";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const intent = opt("intent");
const md = opt("md");
const json = opt("json");
const html = opt("html");
// a client report: whose site it is and who prepared it
const site = opt("site"), by = opt("by");
const nPages = Math.max(1, Math.min(20, Number(opt("pages") ?? 1) || 1));
const sinceFile = opt("since");
const promptOut = opt("prompt-out");
const lang = (opt("lang") ?? "zh") as Lang;
if (!isLang(lang)) { console.error(`--lang: ${LANGS.join(", ")}`); process.exit(2); }
const failOn = (opt("fail-on") ?? "error") as "error" | "warn";
const promptAt = args.indexOf("--prompt");
if (promptAt >= 0) args.splice(promptAt, 1);
const fixAt = args.indexOf("--fix");
let fixOut: string | undefined;
if (fixAt >= 0) { const nx = args[fixAt + 1]; fixOut = nx && !nx.startsWith("--") && /\.html?$/i.test(nx) && args.filter((a) => /\.html?$/i.test(a)).length > 1 ? nx : undefined; args.splice(fixAt, fixOut ? 2 : 1); }
const flags = ["--no-mobile", "--no-interact", "--allow-local"].filter((f) => { const i = args.indexOf(f); if (i < 0) return false; args.splice(i, 1); return true; });
const target = args.find((a) => !a.startsWith("--"));
if (!target) { console.error("用法：npm run check -- <页面文件 | A2UI 文件 | 网址 | HTML 文件> [--intent 需求] [--md 报告.md] [--json 报告.json] [--fail-on error|warn]"); process.exit(2); }

if (fixAt >= 0) {
  if (!/\.html?$/i.test(target) || /^https?:/i.test(target)) { console.error("--fix 只能修本机 .html 文件；网址先用 check 看问题"); process.exit(2); }
  const { fixFile } = await import("../src/check/page/node");
  let r;
  try { r = await fixFile(target, { out: fixOut, lang }); }
  catch (e) { console.error(checkErrorText(e, lang)); process.exit(2); }
  const HL = { zh: ["改好了", "前后对比", "需要人来改", "错误", "警告", "没有可以自动改的地方"], en: ["Fixed", "Before → after", "Needs a person", "errors", "warnings", "Nothing to fix automatically"],
    ja: ["直したもの", "修正前 → 修正後", "人が直すもの", "エラー", "警告", "自動で直せる箇所はありません"] } as Record<string, string[]>;
  const H = HL[lang] ?? HL.en;
  console.log(`\n${r.out}  (${r.diff})\n\n${r.done.length ? H[0] + ":" : H[5]}`);
  for (const d of r.done) console.log(`  ✓ ${d}`);
  console.log(`\n${H[1]}: ${r.before.error} ${H[3]} · ${r.before.warn} ${H[4]}  →  ${r.after.error} ${H[3]} · ${r.after.warn} ${H[4]}`);
  if (r.left.length) { console.log(`\n${H[2]}:`); for (const x of r.left) console.log(`  · ${x.what}` + (x.why ? ` — ${x.why}` : "")); }
  // reports describe the fixed page
  const after = fromRendered(r.afterReport as any, r.out);
  if (md) writeFileSync(md, toMarkdown(after));
  if (json) writeFileSync(json, JSON.stringify(after, null, 1));
  if (html) writeFileSync(html, toHTML(after, { site, by, note: words("report", lang).fixedCopy }));
  const ac = actionable(after);
  process.exit(ac.errors > 0 || (failOn === "warn" && ac.warns > 0) ? 1 : 0);
}

// packs (incl. Pro, when present) register their components, so their pages count as "known"
await import("../src/packs").catch(() => {});

let report: Report;
const checked: string[] = [], failedPages: string[] = [];
const isPage = /^https?:\/\//i.test(target) || /\.html?$/i.test(target);
if (isPage) {
  const { checkPage, discoverPages, launch } = await import("../src/check/page/node");
  const isUrl = /^https?:\/\//i.test(target);
  // a URL is somebody else's page: send the browser's connections through the outbound gate and refuse private
  // addresses, as `batch` does. --allow-local lifts it for your own machine (a dev server, a staging box).
  const guard = isUrl && !flags.includes("--allow-local");
  const browser = await launch({ egress: guard });
  try {
    const pages = isUrl && nPages > 1 ? await discoverPages(target, nPages, { browser, publicOnly: guard }) : [target];
    const parts: Report[] = [];
    for (const [k, pu] of pages.entries()) {
      try {
        const rep = await checkPage(pu, { browser, lang, shot: !!html && k === 0, noMobile: flags.includes("--no-mobile"), noInteract: flags.includes("--no-interact"), publicOnly: guard });
        parts.push(fromRendered(rep, pu, rep.shot)); checked.push(pu);
      } catch (e) { if (k === 0) throw e; failedPages.push(pu); console.error(`${pu}: ${checkErrorText(e, lang)}`); }
    }
    report = mergeSite(parts, checked);
  } catch (e) { console.error(checkErrorText(e, lang)); await browser.close().catch(() => {}); process.exit(2); }
  await browser.close().catch(() => {});
} else {
  if (!existsSync(target)) { console.error(`找不到文件：${target}`); process.exit(2); }
  const data = JSON.parse(readFileSync(target, "utf8"));
  const kind = detect(data);
  if (kind === "spec") report = checkSpec(data, { intent, name: target, lang });
  else if (kind === "a2ui") report = checkA2UI(data, { intent, name: target, lang });
  else { console.error("认不出这个 JSON：需要 json-render 页面（有 root 和 elements）或 A2UI 消息数组"); process.exit(2); }
}

// compared with an earlier --json report of the same page or site
let since: { fixed: Report["findings"]; added: number; still: number; date?: string } | undefined;
if (sinceFile) {
  if (!existsSync(sinceFile)) { console.error(`--since: no such file: ${sinceFile}`); process.exit(2); }
  let old: { date?: unknown } | null = null, prev: Report | null = null;
  try { old = JSON.parse(readFileSync(sinceFile, "utf8")); prev = earlierReport(old); } catch { /* below */ }
  // a broken or foreign file is named and left out; the check itself still runs
  if (!old || !prev) console.error(`--since: ${sinceFile} is not a KumiUI --json report; comparison skipped`);
  // only pages checked this run count: a linked page that failed now is not "fixed"
  else since = { ...compareReports(prev, report, checked.length ? checked : undefined), date: typeof old.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(old.date) ? old.date : undefined };
}
if (promptAt >= 0) { console.log(toFixPrompt(report)); process.exit(0); }
console.log(toText(report));
if (checked.length > 1) console.log(`(${checked.length} pages: ${checked.join(", ")})`);
if (failedPages.length) console.log(fill(words("report", lang).pagesFailed, { n: failedPages.length, l: failedPages.join(", ") }));
if (since) console.log(`Since ${since.date ?? "the last check"}: ${since.fixed.length} fixed, ${since.added} new, ${since.still} still open`);
if (md) writeFileSync(md, toMarkdown(report) + "\n");
if (json) writeFileSync(json, JSON.stringify({ ...report, shot: undefined, date: new Date().toLocaleDateString("sv"), url: /^https?:\/\//i.test(target) ? normUrl(target) : undefined,
  pages: checked.length ? checked : undefined, failedPages: failedPages.length ? failedPages : undefined }, null, 1));
if (html) writeFileSync(html, toHTML(report, { site, by, client: !!by, pages: checked.length > 1 ? checked : undefined, failedPages, since }));
// empty when nothing is left that a builder can fix without the owner's facts (the gate then lets the agent stop)
if (promptOut) { const p = toFixPrompt(report); writeFileSync(promptOut, p ? p + "\n" : ""); }
const s = actionable(report);
process.exit(s.errors > 0 || (failOn === "warn" && s.warns > 0) ? 1 : 0);
