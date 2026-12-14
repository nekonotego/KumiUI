/**
 * Every language has every message, with the same placeholders, and nothing misspelt.
 * zh / en / ja are checked against each other; the JSON languages against English.
 */
import * as A from "../../src/check/page/assets";
import * as F from "../../src/check/page/fix-assets";
import { BIZ_MSG } from "../../src/check/page/industry";
import { BATCH, PANEL, PROMPT, REPORT } from "../../src/check/i18n/base";
import { BUNDLES, EXTRA_LANGS, bestLang, words } from "../../src/check/i18n";
import "../../src/check/page/run";

let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { console.log(`✗ ${m}`); fails++; } };
const ph = (s: unknown) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const flat = (o: any, pre = ""): Record<string, unknown> => Object.fromEntries(Object.entries(o ?? {}).flatMap(([k, v]) => v && typeof v === "object" && !Array.isArray(v) ? Object.entries(flat(v, `${pre}${k}.`)) : [[`${pre}${k}`, v]]));
/** keys a language may add on top of the English table */
const EXTRA_OK = new Set(["report.count", "person.business"]);

const en: Record<string, Record<string, unknown>> = {
  report: flat((REPORT as any).en), prompt: flat((PROMPT as any).en), panel: flat((PANEL as any).en), batch: flat((BATCH as any).en),
  msg: flat({ ...BIZ_MSG.en, ...A.MSG.en }), axeName: flat(A.AXE_NAME.zh), axeFix: flat({ ...A.AXE_FIX.zh, ...A.AXE_FIX.en }),
  words: flat(F.WORDS.en), done: flat(F.DONE.en), person: flat(F.NEEDS_PERSON.en),
};

// base languages: every check message exists in all three
for (const l of ["zh", "ja"] as const) for (const k of Object.keys(en.msg)) {
  const m = (A.MSG as any)[l]?.[k];
  ok(!!m, `${l}: message ${k} missing`);
  if (m) ok(ph(m) === ph(en.msg[k]), `${l}: ${k} placeholders {${ph(m)}} ≠ en {${ph(en.msg[k])}}`);
}

let total = 0;
for (const l of EXTRA_LANGS) {
  const b = BUNDLES[l] as any;
  ok(!!b, `${l}: no locale file`);
  let missing = 0;
  for (const [ns, base] of Object.entries(en)) {
    const mine = flat(b?.[ns]);
    for (const [k, v] of Object.entries(base)) {
      if (!(k in mine)) { missing++; ok(false, `${l}: ${ns}.${k} missing`); continue; }
      // axe names are compared with the Chinese table, which has no placeholders either
      ok(ph(mine[k]) === ph(v), `${l}: ${ns}.${k} placeholders {${ph(mine[k])}} ≠ {${ph(v)}}`);
      ok(String(mine[k]).trim().length > 0, `${l}: ${ns}.${k} is empty`);
    }
    for (const k of Object.keys(mine)) ok(k in base || EXTRA_OK.has(`${ns}.${k}`), `${l}: ${ns}.${k} is not a known key (typo?)`);
    total += Object.keys(base).length;
  }
  // the merged tables really carry the language
  ok(A.MSG[l]?.["h-overflow"]?.[0] !== A.MSG.en["h-overflow"][0], `${l}: check messages not merged`);
  ok(words("report", l).title !== (REPORT as any).en.title, `${l}: report wording not merged`);
  if (!missing) console.log(`✓ ${l}: complete`);
}

// choosing a language from a tag
for (const [tag, want] of [["zh-Hant-TW", "zh-TW"], ["zh-HK", "zh-TW"], ["zh-CN", "zh"], ["zh", "zh"], ["pt-PT", "pt-BR"], ["es-MX", "es"], ["de-AT", "de"], ["ko-KR", "ko"], ["ja-JP", "ja"], ["en-GB", "en"], ["ar-EG", "ar"], ["it-CH", "it"], ["sv", null], ["", null]] as const)
  ok(bestLang(tag) === want, `bestLang(${tag}) = ${bestLang(tag)}, want ${want}`);

if (fails) { console.log(`\n✗ ${fails} problems`); process.exit(1); }
console.log(`\n✓ i18n: ${EXTRA_LANGS.length} languages beyond zh/en/ja, ${Object.values(en).reduce((a, b) => a + Object.keys(b).length, 0)} strings each`);
