/**
 * What may leave the checker for an AI agent (fix request, MCP answers, the Claude Code gate): our own words plus
 * structural tokens that were validated here. Everything a checked page can influence is reduced to these shapes,
 * because a page can hide instructions in its ids, class names, attribute values, or by replacing window.axe.
 * Pure (no Node, no browser): report.ts, the page runner and the Worker all use it.
 */
import { AXE_RULES } from "./page/axe-rules";

export const LEVELS = ["error", "warn", "note"] as const;
export type SafeLevel = (typeof LEVELS)[number];
export const isLevel = (x: unknown): x is SafeLevel => typeof x === "string" && (LEVELS as readonly string[]).includes(x);
export const IMPACTS = new Set(["minor", "moderate", "serious", "critical"]);
/** a rule of the bundled axe-core (a fake window.axe can return any id) */
export const isAxeRule = (id: unknown): id is string => typeof id === "string" && Object.prototype.hasOwnProperty.call(AXE_RULES, id);
export const axeHelp = (id: string): string => (isAxeRule(id) ? AXE_RULES[id] : "");
/** our own finding ids are short kebab-case words */
export const isOwnId = (id: unknown): id is string => typeof id === "string" && /^[a-z][a-z0-9-]{0,40}$/.test(id);

/** a contrast measurement exactly as the axe probe writes it, e.g. "2.85:1 (#777777 / #ffffff) < 4.5:1"; anything else is dropped */
const MEASURE = /^\d{1,2}(\.\d{1,2})?:1 \(#[0-9a-f]{3,8} \/ #[0-9a-f]{3,8}\) < \d{1,2}(\.\d{1,2})?:1$/i;
export const validMeasure = (m: unknown): string | undefined => (typeof m === "string" && MEASURE.test(m) ? m : undefined);

/** HTML and SVG element names; anything else that is not a short custom element name is not a tag */
const TAGS = new Set(("a abbr address area article aside audio b bdi bdo blockquote body br button canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img input ins kbd label legend li link main map mark menu meta meter nav noscript object ol optgroup option output p picture pre progress q rp rt ruby s samp script search section select slot small source span strong style sub summary sup table tbody td template textarea tfoot th thead time title tr track u ul var video wbr " +
  "svg g path rect circle ellipse line polyline polygon text tspan use defs symbol image foreignobject lineargradient radialgradient stop clippath mask pattern marker").split(" "));
const TOKEN = /^[A-Za-z][\w-]{0,11}$/;
const CUSTOM = /^[a-z][a-z0-9]*-[a-z0-9-]*$/;

/**
 * A selector reduced to structure: per step the tag plus up to 3 #id / .class tokens that match ^[A-Za-z][\w-]{0,11}$,
 * steps joined by " > " or " ", at most 4 steps. Quoted text, attribute selectors, pseudo-classes, escapes and any
 * step that is not a known tag or a short custom element are dropped. "" when nothing structural is left.
 */
export function safeSelector(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const src = raw.replace(/"[^"]*"|'[^']*'/g, " ").replace(/\[[^\]]*\]/g, "").slice(0, 400);
  let out: { j: string; s: string }[] = [];
  let joint = " ";
  const reset = () => { out = []; joint = " "; };
  for (const part of src.split(/(\s*>\s*|\s+)/)) {
    if (!part) continue;
    if (/^\s*>\s*$/.test(part)) { joint = " > "; continue; }
    if (/^\s+$/.test(part)) continue;
    // an escaped character (a space inside an id) or anything outside plain selector syntax: what came before was
    // not a location either (it may be the start of a sentence), so start again
    if (/\\/.test(part) || /[^\w#.:()+~*-]/.test(part)) { reset(); continue; }
    const step = part.replace(/:{1,2}[\w-]+(\([^)]*\))?/g, "");
    const m = /^([A-Za-z][\w-]*|\*)?((?:[#.][^#.]+)*)$/.exec(step);
    if (!m) { reset(); continue; }
    const tag = (m[1] ?? "").toLowerCase();
    if (tag && tag !== "*" && !TAGS.has(tag) && !(CUSTOM.test(tag) && tag.length <= 12)) { reset(); continue; }
    const toks = [...(m[2] ?? "").matchAll(/([#.])([^#.]+)/g)].filter((t) => TOKEN.test(t[2])).slice(0, 3).map((t) => t[1] + t[2]);
    const s = (tag === "*" ? "" : tag) + toks.join("");
    if (s) out.push({ j: joint, s });
    joint = " ";
  }
  return out.slice(-4).map((x, i) => (i ? x.j : "") + x.s).join("");
}
