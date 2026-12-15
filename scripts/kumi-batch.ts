/**
 * Check a list of sites in one run — for agency pilots and for measuring the checker on real sites.
 *
 *   npm run batch -- urls.txt [--out dir] [--lang en|zh|ja|zh-TW|ko|es|pt-BR|fr|de|it|nl|pl|ru|tr|vi|id|ar] [--by "Studio name"] [--no-mobile] [--allow-local]
 *                            [--pages 5]          check up to 5 pages of each site (the URL plus pages linked from its navigation)
 *                            [--since old-dir]    compare with an earlier run: what was fixed, what is new (matched by the
 *                                                 URL kept in each report's JSON; pages that failed this run are listed,
 *                                                 never counted as fixed)
 *   npx -y github:nekonotego/KumiUI#cli batch urls.txt --lang en --by "Acme Web Studio"
 *
 * urls.txt: one URL per line; blank lines and lines starting with # are skipped.
 * Writes into the output folder (default kumi-batch-YYYY-MM-DD):
 *   <n>-<host>.html   one report per site, made to be sent to a client (prepared-by line when --by is given)
 *   <n>-<host>.json   the same report as data, so a later run can say what changed (--since)
 *   index.html        every site with its counts, linking to the reports
 *   summary.csv       counts per site + empty review columns for the pilot: confirmed real problems,
 *                     false alarms, missed problems, minutes to fix, would send to client, notes
 * Every site is treated as someone else's page: the egress guard allows public addresses only. --allow-local lifts
 * that for your own staging or localhost pages (the same trust as a single `check` from your own machine).
 * Exit 0 when the run finished (findings do not fail a batch); 2 when it could not run at all.
 */
import { checkErrorText, isLang, LANGS, words } from "../src/check/i18n";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { actionable, fromRendered, normUrl, toHTML, type Report } from "../src/check/report";
import type { Lang } from "../src/check/page/run";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const lang = (opt("lang") ?? "en") as Lang;
const by = opt("by");
const outDir = opt("out") ?? `kumi-batch-${new Date().toISOString().slice(0, 10)}`;
const noMobile = args.includes("--no-mobile");
const allowLocal = args.includes("--allow-local");
const nPages = Math.max(1, Math.min(20, Number(opt("pages") ?? 1) || 1));
const sinceDir = opt("since");
if (sinceDir && !existsSync(sinceDir)) { console.error(`--since: no such folder: ${sinceDir}`); process.exit(2); }
const list = args.find((a) => !a.startsWith("--"));
if (!isLang(lang)) { console.error(`--lang: ${LANGS.join(", ")}`); process.exit(2); }
if (!list || !existsSync(list)) { console.error(`usage: batch <urls.txt> [--out dir] [--lang ${LANGS.join("|")}] [--by "Studio name"] [--no-mobile] [--allow-local] [--pages n] [--since old-dir]`); process.exit(2); }

const urls = readFileSync(list, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const bad = urls.filter((u) => !/^https?:\/\/[^\s]+$/i.test(u));
if (bad.length) { console.error(`not a URL: ${bad.slice(0, 3).join(", ")}`); process.exit(2); }
if (!urls.length) { console.error("no URLs in the list"); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// a leading = + - @ or a tab makes Excel and Sheets read the cell as a formula: keep it text with a leading '
const csv = (v: unknown) => { const s0 = String(v ?? ""); const s = /^[=+\-@\t\r]/.test(s0) ? `'${s0}` : s0; return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const T = words("batch", lang);

const { checkPage, discoverPages, launch } = await import("../src/check/page/node");
const { mergeSite, compareReports, earlierReport } = await import("../src/check/report");
// the earlier run's reports, by the URL each one kept (two entries on one host are two sites); a report from before
// the URL was kept falls back to its file name's host
const earlier = new Map<string, { r: Report; date: string }>();
if (sinceDir) for (const f of readdirSync(sinceDir).filter((x) => /^\d+-.+\.json$/.test(x))) {
  // a broken, hand-edited or old file is skipped with a warning; it never stops the run or decides "fixed"
  let j: { url?: unknown; date?: unknown } | null = null, r: Report | null = null;
  try { j = JSON.parse(readFileSync(join(sinceDir, f), "utf8")); r = earlierReport(j); } catch { /* reported below */ }
  if (!j || !r) { console.error(`--since: skipped ${f} (not a KumiUI report)`); continue; }
  const key = typeof j.url === "string" && /^https?:\/\//i.test(j.url) ? "url:" + normUrl(j.url) : "host:" + f.replace(/^\d+-/, "").replace(/\.json$/, "");
  earlier.set(key, { r, date: typeof j.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j.date) ? j.date : "" });
}
await import("../src/packs").catch(() => {});
let browser;
try { browser = await launch({ egress: !allowLocal }); }
catch (e) { console.error(`no browser: ${e instanceof Error ? e.message : e}`); process.exit(2); }

type Row = { url: string; file?: string; r?: Report; error?: string; secs: number; pages?: number; fixed?: number; added?: number; failedPages?: string[] };
const rows: Row[] = [];
try {
  for (const [i, url] of urls.entries()) {
    const t0 = Date.now();
    const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "site"; } })();
    const file = `${String(i + 1).padStart(2, "0")}-${host.replace(/[^a-z0-9.-]/gi, "_")}.html`;
    process.stdout.write(`[${i + 1}/${urls.length}] ${url} … `);
    try {
      const pages = await discoverPages(url, nPages, { browser, publicOnly: !allowLocal });
      const parts: Report[] = [], done: string[] = [], failedPages: string[] = [];
      for (const [k, pu] of pages.entries()) {
        try {
          const rep = await checkPage(pu, { browser, lang, shot: k === 0, noMobile, publicOnly: !allowLocal });
          parts.push(fromRendered(rep, pu, rep.shot)); done.push(pu);
        } catch (e) { if (k === 0) throw e; failedPages.push(pu); }   // a linked page that fails is listed in the report; the site's own address must work
      }
      const r = mergeSite(parts, done);
      const prev = earlier.get("url:" + normUrl(url)) ?? earlier.get("host:" + file.replace(/^\d+-/, "").replace(/\.html$/, ""));
      // only the pages checked now: an earlier problem on a page that failed this time is not "fixed"
      const since = prev ? { ...compareReports(prev.r, r, done), date: prev.date } : undefined;
      // sent under the studio's name: header says who it is for and who prepared it; the footer says what an automated check is not
      const html = toHTML(r, { by: by || undefined, site: host, client: true, pages: done, failedPages, since });
      writeFileSync(join(outDir, file), html);
      writeFileSync(join(outDir, file.replace(/\.html$/, ".json")), JSON.stringify({ ...r, shot: undefined, date: new Date().toLocaleDateString("sv"), url: normUrl(url), pages: done, ...(failedPages.length ? { failedPages } : {}) }));
      rows.push({ url, file, r, secs: (Date.now() - t0) / 1000, pages: done.length, fixed: since?.fixed.length, added: since?.added, failedPages });
      const ac = actionable(r);
      console.log(`${ac.errors} / ${ac.warns} / ${ac.notes}${done.length > 1 ? ` · ${done.length} pages` : ""}${since ? ` · fixed ${since.fixed.length}, new ${since.added}` : ""}`);
    } catch (e) {
      rows.push({ url, error: checkErrorText(e, lang), secs: (Date.now() - t0) / 1000 });
      console.log(`failed: ${rows.at(-1)!.error}`);
    }
  }
} finally { await browser.close().catch(() => {}); }

const cats = ["a11y", "mobile", "design", "aiTell", "content", "business", "law"] as const;
const head = ["url", "status", "errors", "warnings", "notes", ...cats.map((c) => `${c}_count`), "first_issue", "seconds", "report",
  "real_problems_confirmed", "false_alarms", "missed_problems", "minutes_to_fix", "would_send_to_client", "reviewer_notes",
  "pages_checked", "fixed_since_last", "new_since_last"];
const lines = [head.join(",")];
for (const x of rows) {
  // the same counts as each report's verdict (style and wording opinions are not counted)
  const s = x.r ? actionable(x.r) : undefined;
  const first = x.r ? (x.r.top[0] ?? x.r.findings.find((f) => f.level !== "note")) : undefined;
  lines.push([x.url, x.error ? `failed: ${x.error}` : "ok", s?.errors ?? "", s?.warns ?? "", s?.notes ?? "",
    ...cats.map((c) => (x.r ? x.r.findings.filter((f) => f.category === c && f.level !== "note").length : "")),
    first?.what ?? "", x.secs.toFixed(0), x.file ?? "", "", "", "", "", "", "", x.pages ?? "", x.fixed ?? "", x.added ?? ""].map(csv).join(","));
}
writeFileSync(join(outDir, "summary.csv"), "﻿" + lines.join("\n") + "\n"); // BOM so Excel reads UTF-8

writeFileSync(join(outDir, "index.html"), `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(T.title)}${by ? ` · ${esc(by)}` : ""}</title>
<style>body{font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c1917;max-width:960px;margin:32px auto;padding:0 16px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:8px;border-bottom:1px solid #e7e5e4}td.n{text-align:right;font-variant-numeric:tabular-nums}a{color:#0f766e}p.s{color:#57534e;font-size:13px}</style>
<h1>${esc(T.title)}</h1>
<p class="s">${by ? `${esc(T.prepared)}: ${esc(by)} · ` : ""}${esc(new Date().toISOString().slice(0, 10))} · ${esc(T.note)}</p>
<table><thead><tr><th scope="col">${esc(T.site)}</th><th scope="col">${esc(T.errors)}</th><th scope="col">${esc(T.warns)}</th><th scope="col">${esc(T.notes)}</th>${sinceDir ? `<th scope="col">${esc(T.fixedCol ?? "Fixed")}</th><th scope="col">${esc(T.newCol ?? "New")}</th>` : ""}<th scope="col">${esc(T.report)}</th></tr></thead><tbody>
${rows.map((x) => `<tr><td>${esc(x.url)}</td>${x.r ? `<td class="n">${actionable(x.r).errors}</td><td class="n">${actionable(x.r).warns}</td><td class="n">${actionable(x.r).notes}</td>${sinceDir ? `<td class="n">${x.fixed ?? "—"}</td><td class="n">${x.added ?? "—"}</td>` : ""}<td><a href="${esc(x.file)}">${esc(T.report)}</a></td>` : `<td colspan="${sinceDir ? 6 : 4}">${esc(T.failed)}: ${esc(x.error)}</td>`}</tr>`).join("\n")}
</tbody></table></html>
`);
const ok = rows.filter((x) => x.r).length;
console.log(`\n${ok}/${rows.length} checked → ${outDir}/ (index.html, summary.csv, one report per site)`);
process.exit(ok ? 0 : 2);
