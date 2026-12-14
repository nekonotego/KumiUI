/**
 * Language checks: the declared page language matches the text (WCAG 3.1.1), right-to-left text is laid out
 * right to left, control labels are not cut off; and the same report reads in every report language.
 */
import { checkPage, launch } from "../../src/check/page/node";
import { fromRendered, toFixPrompt, toHTML } from "../../src/check/report";
import { LANGS } from "../../src/check/i18n";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const browser = await launch();
const ids = async (f: string, lang: any = "en") => (await checkPage(`examples/i18n/${f}`, { browser, lang, noInteract: true })).findings.filter((x: any) => ["lang-mismatch", "rtl-missing", "text-clipped"].includes(x.id));
try {
  const es = await ids("lang-wrong-es.html");
  ok(es.length === 1 && es[0].id === "lang-mismatch" && es[0].level === "warn" && /Spanish/.test(es[0].what), `lang="en" on Spanish text: warning naming Spanish (${es.map((x: any) => x.what).join(" | ")})`);
  const esDe = await ids("lang-wrong-es.html", "de");
  ok(/Spanisch/.test(esDe[0]?.what ?? ""), `the language is named in the reader's language (${esDe[0]?.what})`);
  ok((await ids("lang-right-es.html")).length === 0, `lang="es" on Spanish text: nothing`);
  const ja = await ids("lang-wrong-ja.html");
  ok(ja.length === 1 && ja[0].level === "error", `lang="en" on Japanese text (with an English link in the nav): error (${ja.map((x: any) => x.what).join(" | ")})`);
  const rtl = await ids("rtl-missing.html");
  ok(rtl.some((x: any) => x.id === "rtl-missing" && x.level === "warn") && !rtl.some((x: any) => x.id === "lang-mismatch"), `Arabic laid out left to right: rtl-missing, and lang="ar" is right (${rtl.map((x: any) => x.id).join(", ")})`);
  ok((await ids("rtl-good.html")).length === 0, `Arabic with dir="rtl": nothing`);
  const ru = await ids("lang-wrong-ru.html");
  ok(ru.length === 1 && ru[0].level === "error" && /Cyrillic/.test(ru[0].what) && /ru \/ uk/.test(ru[0].fix), `lang="en" on Russian text: error (${ru.map((x: any) => x.what).join(" | ")})`);
  const pl = await ids("lang-wrong-pl.html");
  ok(pl.length === 1 && pl[0].level === "warn" && /Polish/.test(pl[0].what), `lang="en" on Polish text: warning (${pl.map((x: any) => x.what).join(" | ")})`);
  ok((await ids("lang-right-pl.html")).length === 0, `lang="pl" on Polish text: nothing`);
  const clip = await ids("clipped.html");
  ok(clip.length === 1 && clip[0].id === "text-clipped" && /2/.test(clip[0].what), `two German buttons with cut-off labels (${clip.map((x: any) => x.what).join(" | ")})`);
  ok((await ids("clipped-good.html")).length === 0, "labels that wrap: nothing");

  // one report, every language: headline, categories and messages come out without a missing key or stray {placeholder}
  for (const l of LANGS) {
    const r = fromRendered(await checkPage("examples/launch/unfinished.html", { browser, lang: l, noInteract: true, noMobile: true }), "unfinished.html");
    const html = toHTML(r), prompt = toFixPrompt(r);
    ok(!/\{\w+\}|undefined|\[object/.test(html + prompt) && r.findings.length >= 6, `${l}: report and fix request complete (${r.findings.length} findings)`);
    if (l === "ar") ok(/<html lang="ar" dir="rtl">/.test(html), "ar: the report reads right to left");
  }
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ language");
