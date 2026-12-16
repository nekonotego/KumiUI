/** The term list (src/engine/vocab.ts): every component it names exists, ids are unique, lookups work in English and Chinese. */
import { TERMS, componentsFor, explain, findTerms, termById } from "../../src/engine/vocab";
import { defs } from "../../src/catalog/defs";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const missing = TERMS.flatMap((t) => (t.how.kind === "use" ? t.how.components.filter((c) => !defs[c]).map((c) => `${t.en}→${c}`) : []));
ok(missing.length === 0, `every component a term points to is in the catalog${missing.length ? `: ${missing.join(", ")}` : ""}`);
ok(new Set(TERMS.map((t) => t.id)).size === TERMS.length && new Set(TERMS.map((t) => t.zh)).size === TERMS.length, `${TERMS.length} terms, ids and Chinese names unique`);
ok(TERMS.filter((t) => t.how.kind === "avoid").every((t) => t.note.length > 10 || !!(t.how as { rule?: string }).rule || TERMS.some((o) => o.area === t.area && o.note.length > 10)), "what is left out comes with a reason");
{ const c = componentsFor("做一个带 bottom sheet 和撤销的列表，要分页"); ok(["Sheet", "BulkList", "Pagination"].every((x) => c.includes(x)), `a request names its components (${c.join(", ")})`); }
ok(!findTerms("glassmorphism").some((t) => t.en === "Morph") && findTerms("加个验证码和星级评分").length >= 2, "a word inside another word is not a match; short Chinese forms are");
ok(findTerms("Bento-Grid with glassmorphism").length === 2 && termById("neumorphism")?.how.kind === "avoid" && termById("magnetic button")?.how.kind === "use" && termById("液态玻璃")?.how.kind === "style", "lookups ignore case and hyphens, in English and Chinese");
ok(/Left out on purpose/.test(explain(termById("mesh gradient")!)) && /gradient-hero/.test(explain(termById("mesh gradient")!)), "an avoided term says so and names the rule that flags it");
ok(/Showcase tier/.test(explain(termById("gradient text")!)) && defs.GradientHeadline.meta.tier === "showcase" && TERMS.filter((t) => /^Showcase/.test(t.note) && t.how.kind === "use").every((t) => (t.how as { components: string[] }).components.every((c) => defs[c].meta.tier === "showcase")), "an effect that is offered only on request says it is showcase tier, and its component is");
ok(findTerms("hello world").length === 0, "ordinary words match nothing");
if (fails) { console.log(`\n✗ vocab: ${fails} failed`); process.exit(1); }
console.log("\n✓ vocab");
