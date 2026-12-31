// node scripts/check.mjs <folder with brief.md and plan.json>
// Every fact is the owner's own words, every fact is used or left out on purpose, and the first screen answers the basics.
import { readFileSync } from "node:fs";
const dir = process.argv[2];
if (!dir) { console.error("usage: node scripts/check.mjs <folder with brief.md and plan.json>"); process.exit(2); }
const flat = (s) => String(s ?? "").replace(/\s+/g, " ").trim(), bad = [];
const brief = flat(readFileSync(`${dir}/brief.md`, "utf8")), plan = JSON.parse(readFileSync(`${dir}/plan.json`, "utf8"));
const facts = plan.facts ?? [], q = plan.questions ?? [], ids = new Set(facts.map((f) => String(f.id)));
if (!facts.length) bad.push("plan.json has no facts");
for (const f of facts) if (!flat(f.quote) || !brief.includes(flat(f.quote))) bad.push(`fact ${f.id} is not in the brief: ${f.quote}`);
if (q.length < 6) bad.push(`${q.length} questions, not 6 or more`);
if (q.filter((x) => x.where === "first").length < 4) bad.push("fewer than 4 questions are answered on the first screen");
for (const x of q) {
  if (!x.form || !x.where) bad.push(`no form or place for: ${x.q}`);
  for (const id of x.facts ?? []) if (!ids.has(String(id))) bad.push(`"${x.q}" uses fact ${id}, which does not exist`);
}
const used = new Set([...q.flatMap((x) => x.facts ?? []), ...(plan.leftout ?? []).flatMap((x) => x.facts ?? [x.id])].map(String));
for (const id of ids) if (!used.has(id)) bad.push(`fact ${id} answers no question and is not in leftout`);
console.log(bad.length ? bad.join("\n") : `ok: ${ids.size} facts, ${q.length} questions`);
process.exit(bad.length ? 1 : 0);
