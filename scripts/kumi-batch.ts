/**
 * Check a list of sites in one run — for agency pilots and for measuring the checker on real sites.
 *
 *   npm run batch -- urls.txt [--out dir] [--lang en|zh|ja] [--by "Studio name"] [--no-mobile] [--allow-local]
 *   npx -y github:nekonotego/KumiUI#cli batch urls.txt --lang en --by "Acme Web Studio"
 *
 * urls.txt: one URL per line; blank lines and lines starting with # are skipped.
 * Writes into the output folder (default kumi-batch-YYYY-MM-DD):
 *   <n>-<host>.html   one report per site, made to be sent to a client (prepared-by line when --by is given)
 *   index.html        every site with its counts, linking to the reports
 *   summary.csv       counts per site + empty review columns for the pilot: confirmed real problems,
 *                     false alarms, missed problems, minutes to fix, would send to client, notes
 * Every site is treated as someone else's page: the egress guard allows public addresses only. --allow-local lifts
 * that for your own staging or localhost pages (the same trust as a single `check` from your own machine).
 * Exit 0 when the run finished (findings do not fail a batch); 2 when it could not run at all.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fromRendered, toHTML, type Report } from "../src/check/report";
import type { Lang } from "../src/check/page/run";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const lang = (opt("lang") ?? "en") as Lang;
const by = opt("by");
const outDir = opt("out") ?? `kumi-batch-${new Date().toISOString().slice(0, 10)}`;
const noMobile = args.includes("--no-mobile");
const allowLocal = args.includes("--allow-local");
const list = args.find((a) => !a.startsWith("--"));
if (!["zh", "en", "ja"].includes(lang)) { console.error("--lang: en, zh or ja"); process.exit(2); }
if (!list || !existsSync(list)) { console.error("usage: batch <urls.txt> [--out dir] [--lang en|zh|ja] [--by \"Studio name\"] [--no-mobile] [--allow-local]"); process.exit(2); }

const urls = readFileSync(list, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const bad = urls.filter((u) => !/^https?:\/\/[^\s]+$/i.test(u));
if (bad.length) { console.error(`not a URL: ${bad.slice(0, 3).join(", ")}`); process.exit(2); }
if (!urls.length) { console.error("no URLs in the list"); process.exit(2); }
mkdirSync(outDir, { recursive: true });

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const csv = (v: unknown) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const T = {
  en: { prepared: "Prepared by", title: "Site check", site: "Site", errors: "Errors", warns: "Warnings", notes: "Notes", report: "Report", failed: "Could not check", note: "Automated checks find many common problems but not all of them; this is not a legal compliance certificate." },
  zh: { prepared: "制作方", title: "网站检查", site: "网站", errors: "错误", warns: "警告", notes: "提示", report: "报告", failed: "没能检查", note: "自动检查能发现很多常见问题，但不是全部；这不是法律合规证明。" },
  ja: { prepared: "作成", title: "サイトチェック", site: "サイト", errors: "エラー", warns: "警告", notes: "ヒント", report: "レポート", failed: "チェックできませんでした", note: "自動チェックは多くの一般的な問題を見つけますが、すべてではありません。法令適合の証明ではありません。" },
}[lang];

const { checkPage, launch } = await import("../src/check/page/node");
await import("../src/packs").catch(() => {});
let browser;
try { browser = await launch({ egress: !allowLocal }); }
catch (e) { console.error(`no browser: ${e instanceof Error ? e.message : e}`); process.exit(2); }

type Row = { url: string; file?: string; r?: Report; error?: string; secs: number };
const rows: Row[] = [];
try {
  for (const [i, url] of urls.entries()) {
    const t0 = Date.now();
    const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "site"; } })();
    const file = `${String(i + 1).padStart(2, "0")}-${host.replace(/[^a-z0-9.-]/gi, "_")}.html`;
    process.stdout.write(`[${i + 1}/${urls.length}] ${url} … `);
    try {
      const rep = await checkPage(url, { browser, lang, shot: true, noMobile, publicOnly: !allowLocal });
      const r = fromRendered(rep, url, rep.shot);
      let html = toHTML(r);
      // a line naming the studio that sends it, plus what an automated check is and is not
      const head = `<p style="font:13px system-ui,sans-serif;color:#44403c;margin:12px 16px">${by ? `${esc(T.prepared)}: <b>${esc(by)}</b> · ` : ""}${esc(new Date().toISOString().slice(0, 10))} · ${esc(T.note)}</p>`;
      html = html.replace(/<body([^>]*)>/i, (m) => m + head);
      // sent under the studio's name: a neutral heading instead of the tool's
      if (by) html = html.replace(/<title>[^<:]*:/, `<title>${esc(T.title)}:`).replace(/<h1>[^<]*<\/h1>/, `<h1>${esc(T.title)}</h1>`);
      writeFileSync(join(outDir, file), html);
      rows.push({ url, file, r, secs: (Date.now() - t0) / 1000 });
      console.log(`${r.summary.errors} / ${r.summary.warns} / ${r.summary.notes}`);
    } catch (e) {
      rows.push({ url, error: e instanceof Error ? e.message : String(e), secs: (Date.now() - t0) / 1000 });
      console.log(`failed: ${rows.at(-1)!.error}`);
    }
  }
} finally { await browser.close().catch(() => {}); }

const cats = ["a11y", "mobile", "design", "aiTell", "content", "business", "law"] as const;
const head = ["url", "status", "errors", "warnings", "notes", ...cats.map((c) => `${c}_count`), "first_issue", "seconds", "report",
  "real_problems_confirmed", "false_alarms", "missed_problems", "minutes_to_fix", "would_send_to_client", "reviewer_notes"];
const lines = [head.join(",")];
for (const x of rows) {
  const s = x.r?.summary as any;
  const first = x.r ? (x.r.top[0] ?? x.r.findings.find((f) => f.level !== "note")) : undefined;
  lines.push([x.url, x.error ? `failed: ${x.error}` : "ok", s?.errors ?? "", s?.warns ?? "", s?.notes ?? "",
    ...cats.map((c) => (x.r ? x.r.findings.filter((f) => f.category === c && f.level !== "note").length : "")),
    first?.what ?? "", x.secs.toFixed(0), x.file ?? "", "", "", "", "", "", ""].map(csv).join(","));
}
writeFileSync(join(outDir, "summary.csv"), "﻿" + lines.join("\n") + "\n"); // BOM so Excel reads UTF-8

writeFileSync(join(outDir, "index.html"), `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(T.title)}${by ? ` · ${esc(by)}` : ""}</title>
<style>body{font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1c1917;max-width:960px;margin:32px auto;padding:0 16px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:8px;border-bottom:1px solid #e7e5e4}td.n{text-align:right;font-variant-numeric:tabular-nums}a{color:#0f766e}p.s{color:#57534e;font-size:13px}</style>
<h1>${esc(T.title)}</h1>
<p class="s">${by ? `${esc(T.prepared)}: ${esc(by)} · ` : ""}${esc(new Date().toISOString().slice(0, 10))} · ${esc(T.note)}</p>
<table><thead><tr><th scope="col">${esc(T.site)}</th><th scope="col">${esc(T.errors)}</th><th scope="col">${esc(T.warns)}</th><th scope="col">${esc(T.notes)}</th><th scope="col">${esc(T.report)}</th></tr></thead><tbody>
${rows.map((x) => `<tr><td>${esc(x.url)}</td>${x.r ? `<td class="n">${x.r.summary.errors}</td><td class="n">${x.r.summary.warns}</td><td class="n">${x.r.summary.notes}</td><td><a href="${esc(x.file)}">${esc(T.report)}</a></td>` : `<td colspan="4">${esc(T.failed)}: ${esc(x.error)}</td>`}</tr>`).join("\n")}
</tbody></table></html>
`);
const ok = rows.filter((x) => x.r).length;
console.log(`\n${ok}/${rows.length} checked → ${outDir}/ (index.html, summary.csv, one report per site)`);
process.exit(ok ? 0 : 2);
