/**
 * In the editor every part of a page stands in a frame, so a style's rule for the page's own children ("main > .k-section")
 * finds the frame and not the part, and the page being edited looks unlike the page that will be. Written here once for all
 * styles: each such rule is said a second time for a part in its frame. Counting (nth-of-type) and "the one before" move to
 * the frame, and what places a part among its neighbours (its columns in a grid) is said of the frame as well.
 */
const PLACES = ["grid-column", "grid-column-start", "grid-column-end", "grid-row", "grid-row-start", "grid-row-end", "align-self", "justify-self", "order"];

/** one simple step of a selector from `at` on: up to a space that is in no bracket */
const step = (s: string, at: number): string => { let deep = 0, i = at; for (; i < s.length; i++) { const c = s[i]; if (c === "(" || c === "[") deep++; else if (c === ")" || c === "]") deep--; else if (c === " " && !deep) break; } return s.slice(at, i); };
const parts = (s: string): string[] => { const out = [""]; let deep = 0; for (const c of s) { if (c === "(" || c === "[") deep++; else if (c === ")" || c === "]") deep--; if (c === "," && !deep) out.push(""); else out[out.length - 1] += c; } return out.map((x) => x.trim()); };

/** the same selector for a part in its frame, and for the frame of that part when the part itself is what is styled */
export function framed(selector: string): { part: string; frame: string | null } | null {
  const at = selector.indexOf("main > "); if (at < 0) return null;
  const from = at + 7, own = step(selector, from), before = selector.slice(0, from); let rest = selector.slice(from + own.length);
  if (own.startsWith(".ed-frame")) return null;
  let on = ".ed-frame", core = own.replace(/:nth-(?:last-)?of-type\([^)]*\)|:(?:first|last)-of-type/g, (x) => { on += x; return ""; });
  core = core.replace(/:not\(:has\(\+ ([^()]+)\)\)/g, (_, z) => { on += `:not(:has(+ .ed-frame > ${z}))`; return ""; }).replace(/:has\(\+ ([^()]+)\)/g, (_, z) => { on += `:has(+ .ed-frame > ${z})`; return ""; });
  if (rest.startsWith(" + ")) { const next = step(rest, 3); on += `:has(> ${core}) + .ed-frame`; core = next; rest = rest.slice(3 + next.length); }
  return { part: `${before}${on} > ${core}${rest}`, frame: rest ? null : `${before}${on}:has(> ${core})` };
}

function again(rules: CSSRuleList): string {
  let out = "";
  for (const r of rules) {
    if (r instanceof CSSGroupingRule && !(r instanceof CSSStyleRule)) { const inner = again(r.cssRules); if (inner) out += `${r.cssText.slice(0, r.cssText.indexOf("{"))}{${inner}}`; continue; } // @container, @media, @supports
    if (!(r instanceof CSSStyleRule) || !r.selectorText.includes("main > ")) continue;
    const both = parts(r.selectorText).map(framed).filter((x) => x !== null); if (!both.length) continue;
    out += `${both.map((x) => x.part).join(",")}{${r.style.cssText}}`;
    const place = PLACES.filter((p) => r.style.getPropertyValue(p)).map((p) => `${p}:${r.style.getPropertyValue(p)}${r.style.getPropertyPriority(p) ? "!important" : ""}`), frames = both.flatMap((x) => x.frame ?? []);
    if (place.length && frames.length) out += `${frames.join(",")}{${place.join(";")}}`;
  }
  return out;
}
/** puts the second saying of the rules on the page; returns what takes it away again */
export function layFramedRules(): () => void {
  const el = document.createElement("style"); el.dataset.framed = "";
  el.textContent = [...document.styleSheets].map((s) => { try { return again(s.cssRules); } catch { return ""; /* a sheet from another address cannot be read, and none of ours is */ } }).join("");
  document.head.append(el); return () => el.remove();
}
