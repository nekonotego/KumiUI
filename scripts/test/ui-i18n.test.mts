// The app's own words: every Chinese string a person can see is wrapped in tr("…") and has English and Japanese.
// Chinese that is not shown (keyword lists for reading prompts, words the linter looks for, prompts to a model)
// is marked with an i18n-skip comment: on the same line, "i18n-skip-next" on the line before, or a
// "i18n-skip-start" … "i18n-skip-end" block.
import { parse } from "@babel/parser";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DICT, GROUP_DICT } from "../../src/i18n/ui";
import { existsSync } from "node:fs";
// a pack carries its own dictionaries next to its code
const packDict = (f: string, l: "en" | "ja" | "es"): Record<string, string> | null => { const m = f.match(/^packs\/([^/]+)\//); if (!m) return null; const p = `packs/${m[1]}/i18n.${l}.json`; return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {}; };

const ROOTS = ["src/App.tsx", "src/taste", "src/data", "src/lib", "src/kit", "src/registry.tsx", "src/packs.ts", "server", "packs", "src/views", "src/editor", "src/components", "src/engine", "src/theme", "src/custom", "src/catalog", "src/main.tsx"];
const OWN_I18N = new Set(["src/views/GateView.tsx"]);   // has its own en/zh/ja/es table
const HAN = /\p{Script=Han}/u;
const files: string[] = [];
// join() gives backslashes on Windows; OWN_I18N and packDict() are written with forward slashes
const walk = (p: string) => { try { const s = statSync(p); if (s.isDirectory()) for (const f of readdirSync(p)) walk(join(p, f)); else if (/\.(ts|tsx)$/.test(p) && !OWN_I18N.has(p.replace(/\\/g, "/"))) files.push(p.replace(/\\/g, "/")); } catch {} };
ROOTS.forEach(walk);

let bare = 0, missing = 0, badVars = 0, borrowed = 0;
// The same Chinese word can mean two things (登录 on a button is "Sign in", in the sample audit log "Signed in").
// A file that looks in its own group first (trIn) must find such a word there: otherwise it shows whichever group
// was merged last, and the button reads "Signed in".
const same = (s: string) => s.trim().toLowerCase();
const perFile: Record<string, number> = {};
const used = new Set<string>(), report: string[] = [];
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
for (const f of files) {
  const text = readFileSync(f, "utf8"), lines = text.split("\n");
  const skip = new Set<number>(); let block = false;
  lines.forEach((l, i) => { if (/i18n-skip-start/.test(l)) block = true; if (block || /i18n-skip(?!-next|-start|-end)/.test(l)) skip.add(i); if (/i18n-skip-next/.test(l)) skip.add(i + 1); if (/i18n-skip-end/.test(l)) block = false; });
  const ast = parse(text, { sourceType: "module", plugins: ["typescript", "jsx"], errorRecovery: true });
  const own = (text.match(/const tr = trIn\("(\w+)"\)/) ?? [])[1];
  const isTr = (p: any) => p && p.type === "CallExpression" && p.callee?.type === "Identifier" && p.callee.name === "tr";
  const visit = (n: any, parent: any) => {
    if (!n || typeof n.type !== "string") return;
    const lit = n.type === "StringLiteral" || n.type === "JSXText" || n.type === "TemplateLiteral" || (n.type === "JSXAttribute" && false);
    if (lit) {
      const raw = n.type === "TemplateLiteral" ? text.slice(n.start, n.end) : n.value;
      if (HAN.test(raw)) {
        const line = n.loc.start.line - 1;
        const plainTpl = n.type === "TemplateLiteral" && n.expressions.length === 0;
        if (isTr(parent) && parent.arguments[0] === n && (n.type === "StringLiteral" || plainTpl)) {
          const k: string = n.type === "StringLiteral" ? n.value : n.quasis[0].value.cooked; used.add(k);
          for (const l of ["en", "ja", "es"] as const) {
            const v = (packDict(f, l) ?? DICT[l])[k];
            if (v === undefined) { missing++; if (missing <= 40) report.push(`missing ${l}: ${f}:${line + 1} ${k.slice(0, 50)}`); }
            else if (vars(v) !== vars(k)) { badVars++; report.push(`placeholders ${l}: ${f}:${line + 1} ${k.slice(0, 50)}`); }
            if (own && !packDict(f, l) && GROUP_DICT[own][l][k] === undefined) {
              const said = Object.entries(GROUP_DICT).filter(([, d]) => d[l][k] !== undefined).map(([g, d]) => `${g}: “${d[l][k]}”`);
              if (new Set(Object.values(GROUP_DICT).map((d) => d[l][k]).filter((x) => x !== undefined).map(same)).size > 1) { borrowed++; report.push(`two meanings ${l}: ${f}:${line + 1} ${k.slice(0, 30)} is not in ${own}.${l}.json, and others disagree (${said.join(", ")})`); }
            }
          }
        } else if (!skip.has(line)) { bare++; perFile[f] = (perFile[f] ?? 0) + 1; if (bare <= 60) report.push(`not wrapped: ${f}:${line + 1} ${raw.trim().slice(0, 50)}`); }
        return;
      }
    }
    for (const key of Object.keys(n)) {
      if (key === "loc" || key === "leadingComments" || key === "trailingComments" || key === "innerComments" || key === "extra") continue;
      const c = n[key];
      if (Array.isArray(c)) c.forEach((x) => visit(x, n)); else if (c && typeof c.type === "string") visit(c, n);
    }
  };
  visit(ast.program, null);
}
const stale = (["en", "ja", "es"] as const).map((l) => Object.keys(DICT[l]).filter((k) => !used.has(k)).length);
if (process.env.UI_I18N_COUNTS) { for (const [f, n] of Object.entries(perFile).sort((a, b) => b[1] - a[1])) console.log(n, f); process.exit(0); }
report.forEach((r) => console.log("  " + r));
console.log(`${bare ? "✗" : "✓"} Chinese strings not wrapped in tr() and not marked i18n-skip: ${bare}`);
console.log(`${missing ? "✗" : "✓"} tr() strings without English, Japanese or Spanish: ${missing}`);
console.log(`${badVars ? "✗" : "✓"} placeholders that differ: ${badVars}`);
console.log(`${borrowed ? "✗" : "✓"} words with two translations that a file borrows from another part's dictionary: ${borrowed}`);
console.log(`· unused dictionary entries: en ${stale[0]}, ja ${stale[1]}, es ${stale[2]}`);
process.exit(bare || missing || badVars || borrowed ? 1 : 0);
