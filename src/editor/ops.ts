/** Pure spec edits used by the editor. Every op returns a new spec (history = array of specs). */
import { metaOf } from "../catalog/defs";
import { fillNullable, type Spec, type UIElement } from "../engine/spec";

// props are deep-copied: arrays inside them (Row.spans, items…) must never be shared between history entries
const clone = (s: Spec): Spec => ({ ...s, elements: Object.fromEntries(Object.entries(s.elements).map(([k, e]) => [k, { ...e, props: structuredClone(e.props), children: [...(e.children ?? [])] }])) });

export function parentOf(spec: Spec, key: string): string | null {
  for (const [k, el] of Object.entries(spec.elements)) if (el.children?.includes(key)) return k;
  return null;
}

/** containers that hold Rows (where a new Row can be inserted) */
const ROW_HOSTS = ["Page", "Section", "Band"];
/** parts of a website that sit between its sections, never inside a row */
const SITE_PARTS = ["Section", "Hero", "Band", "Footer"];
/** on a website these show no heading of their own (kumi.css keeps it for screen readers): the section's title is what is read */
const HEADED_BY_SECTION = new Set(["PriceMenu", "PictureList", "StoreLocation", "OpeningHours", "Gallery", "Form", "PeopleList"]);
/** the section whose title stands over this block as its heading, when it is the section's first block */
export function headingOf(spec: Spec, key: string): string | null {
  if (!HEADED_BY_SECTION.has(spec.elements[key]?.type) || !Object.values(spec.elements).some((e) => e.type === "Site")) return null;
  const row = parentOf(spec, key), sec = row && parentOf(spec, row), s = sec ? spec.elements[sec] : null;
  return s?.type === "Section" && s.props.title != null && s.children[0] === row && spec.elements[row!].children[0] === key ? sec : null;
}
/** the settings of a block, with the heading a reader sees in place of the hidden one */
export const shownProps = (spec: Spec, key: string): Record<string, unknown> => { const h = headingOf(spec, key), props = spec.elements[key].props; return h ? { ...props, title: spec.elements[h].props.title } : props; };
export function setShown(spec: Spec, key: string, props: Record<string, unknown>): Spec {
  const h = headingOf(spec, key), s = setProps(spec, key, props);
  return h && typeof props.title === "string" && props.title !== spec.elements[h].props.title ? setProps(s, h, { ...s.elements[h].props, title: props.title }) : s;
}
/** a website says its name in the menu, on the first screen, in the closing band and in the foot: change it in all of them */
const NAMED: Record<string, string> = { Site: "product", Footer: "product", Hero: "title", Band: "title" };
export const nameIn = (spec: Spec, key: string): string | null => { const at = NAMED[spec.elements[key]?.type]; return at ? String(spec.elements[key].props[at] ?? "") : null; };
export function nameThroughout(spec: Spec, from: string, to: string): Spec {
  return { ...spec, elements: Object.fromEntries(Object.entries(spec.elements).map(([k, e]) => { const at = NAMED[e.type]; return [k, at && e.props[at] === from ? { ...e, props: { ...e.props, [at]: to } } : e]; })) };
}

export function rowHostOf(spec: Spec, key: string): { host: string; row: string | null } | null {
  let cur: string | null = key;
  let row: string | null = null;
  while (cur) {
    const el: UIElement | undefined = spec.elements[cur];
    if (el?.type === "Row") row = cur;
    const p = parentOf(spec, cur);
    if (p && ROW_HOSTS.includes(spec.elements[p].type)) return { host: p, row: el?.type === "Row" ? cur : row };
    cur = p;
  }
  return null;
}

/** make spans sum to 12, respecting each child's minimum where possible */
export function rebalance(spec: Spec, rowKey: string) {
  const row = spec.elements[rowKey];
  if (!row || row.type !== "Row") return;
  const kids = row.children;
  let spans = [...((row.props.spans as number[]) ?? [])].slice(0, kids.length);
  while (spans.length < kids.length) spans.push(metaOf(spec.elements[kids[spans.length]]?.type)?.span?.ideal ?? 4);
  const mins = kids.map((k) => metaOf(spec.elements[k]?.type)?.span?.min ?? 1);
  spans = spans.map((s, i) => Math.max(s, mins[i]));
  let diff = 12 - spans.reduce((a, b) => a + b, 0);
  // shrink the widest first / grow the first (the lead block) first
  let guard = 50;
  while (diff !== 0 && guard--) {
    if (diff > 0) {
      spans[0] += 1;
      diff--;
    } else {
      const i = spans.map((s, j) => s - mins[j]).reduce((best, v, j, arr) => (v > arr[best] ? j : best), 0);
      if (spans[i] <= mins[i]) break;
      spans[i] -= 1;
      diff++;
    }
  }
  row.props.spans = spans;
}

function detach(spec: Spec, key: string) {
  const p = parentOf(spec, key);
  if (!p) return;
  const parent = spec.elements[p];
  const i = parent.children.indexOf(key);
  parent.children.splice(i, 1);
  if (parent.type === "Row") {
    (parent.props.spans as number[]).splice(i, 1);
    if (!parent.children.length) {
      detach(spec, p);
      delete spec.elements[p];
    } else rebalance(spec, p);
  }
  // a section that held only this goes with it, or a heading with nothing under it stays on the page
  if (parent.type === "Section" && !parent.children.length) { detach(spec, p); delete spec.elements[p]; }
}

/** the website's own child that holds `key` (or is it); null on a page to work in */
function siteChildOf(spec: Spec, key: string): { site: UIElement; child: string } | null {
  for (let cur: string | null = key; cur; cur = parentOf(spec, cur)) {
    const p = parentOf(spec, cur);
    if (p && spec.elements[p].type === "Site") return { site: spec.elements[p], child: cur };
  }
  return null;
}
/** the row this stands in when it gets one of its own: a whole row is that already */
function inRow(spec: Spec, key: string): string {
  if (spec.elements[key].type === "Row") return key;
  const rowKey = newKey("Row");
  spec.elements[rowKey] = { type: "Row", props: { spans: [12] }, children: [key] };
  rebalance(spec, rowKey);
  return rowKey;
}
/** put a block that has no place yet between a website's parts: a part as it is, anything else in a section of its own */
function putOnSite(spec: Spec, site: UIElement, key: string, at: number) {
  let put = key;
  if (!SITE_PARTS.includes(spec.elements[key].type)) {
    const rowKey = inRow(spec, key), secKey = newKey("Section");
    spec.elements[secKey] = { type: "Section", props: fillNullable("Section", HEADED_BY_SECTION.has(spec.elements[key].type) ? { title: spec.elements[key].props.title } : {}), children: [rowKey] };
    put = secKey;
  }
  site.children.splice(at, 0, put);
}

let n = 0;
export const newKey = (type: string) => `${type.toLowerCase()}-e${Date.now().toString(36)}${(n++).toString(36)}`;

export function remove(spec: Spec, key: string): Spec {
  const s = clone(spec);
  const drop = (k: string) => {
    s.elements[k]?.children?.forEach(drop);
    delete s.elements[k];
  };
  detach(s, key);
  drop(key);
  return s;
}

/** the block is all its row holds, and the row (or the block itself) is where it would go: it is there already */
const alone = (spec: Spec, key: string, target: string): boolean => { const p = parentOf(spec, key); return !!p && spec.elements[p].type === "Row" && spec.elements[p].children.length === 1 && (target === key || target === p); };

/** where a block goes: next to `by`, on the side a person points at */
export type Place = { by: string; side: "above" | "below" | "left" | "right" };

/** the section when all it holds is this one block: then the two move together, heading, link target and all */
const soleSection = (spec: Spec, key: string): string | null => {
  const p = parentOf(spec, key), sec = spec.elements[key].type === "Row" ? p : p && spec.elements[p].type === "Row" && spec.elements[p].children.length === 1 ? parentOf(spec, p) : null;
  return sec && spec.elements[sec].type === "Section" && spec.elements[sec].children.length === 1 ? sec : null;
};

/** what a person sees as one strip of the page: a part of a website, or a row where there are several in one part */
export function stripOf(spec: Spec, key: string): string {
  const top = siteChildOf(spec, key);
  if (top && (top.child === key || spec.elements[top.child].type !== "Section" || spec.elements[top.child].children.length < 2)) return top.child;
  return rowHostOf(spec, key)?.row ?? key;
}

/** Put `key` (on the page already, or new) next to another block. The one rule behind dragging, adding and the arrows. */
export function place(spec: Spec, key: string, at: Place): Spec {
  if (!spec.elements[at.by] || !spec.elements[key]) return spec;
  for (let p: string | null = at.by; p; p = parentOf(spec, p)) if (p === key) return spec; // next to itself, or into itself
  const s = clone(spec), part = SITE_PARTS.includes(s.elements[key].type), after = at.side === "below" || at.side === "right" ? 1 : 0;
  if (at.side === "left" || at.side === "right") {
    const p = parentOf(s, at.by), row = p && s.elements[p].type === "Row" ? s.elements[p] : null;
    if (row && !part && row.children.includes(key)) { // along its own row, with the width it has
      const spans = row.props.spans as number[], from = row.children.indexOf(key), [w] = spans.splice(from, 1);
      row.children.splice(from, 1);
      const i = row.children.indexOf(at.by) + after;
      row.children.splice(i, 0, key); spans.splice(i, 0, w);
      return s;
    }
    if (row && !part && s.elements[key].type !== "Row" && row.children.length < 4) {
      detach(s, key);
      const i = row.children.indexOf(at.by) + after;
      row.children.splice(i, 0, key); (row.props.spans as number[]).splice(i, 0, metaOf(s.elements[key].type)?.span?.ideal ?? 4);
      rebalance(s, p!);
      return s;
    }
  }
  const top = siteChildOf(s, at.by);
  if (top && (part || top.child === at.by)) {
    const kids = top.site.children, whole = part ? key : soleSection(s, key);
    if (whole === top.child) return spec;
    if (whole && kids.includes(whole)) { kids.splice(kids.indexOf(whole), 1); kids.splice(kids.indexOf(top.child) + after, 0, whole); return s; }
    detach(s, key);
    putOnSite(s, top.site, key, kids.indexOf(top.child) + after);
    return s;
  }
  const loc = rowHostOf(s, at.by);
  if (!loc?.row || alone(spec, key, loc.row)) return spec;
  detach(s, key);
  const host = s.elements[loc.host];
  host.children.splice(host.children.indexOf(loc.row) + after, 0, inRow(s, key));
  return s;
}

/** move a block into its own full-width row, placed after the row that contains `after` (or at the end of `host`) */
export function moveToNewRow(spec: Spec, key: string, after: string): Spec {
  const s = clone(spec);
  const top = siteChildOf(s, after);
  if (top && (top.child === after || SITE_PARTS.includes(s.elements[key].type))) {
    if (top.child === key) return spec;
    const was = top.site.children.indexOf(top.child);
    detach(s, key);
    const now = top.site.children.indexOf(top.child); // gone when the block was all its section held
    putOnSite(s, top.site, key, now < 0 ? was : now + 1);
    return s;
  }
  const loc = rowHostOf(s, after);
  if (!loc || alone(spec, key, after)) return spec;
  detach(s, key);
  const rowKey = newKey("Row");
  s.elements[rowKey] = { type: "Row", props: { spans: [12] }, children: [key] };
  rebalance(s, rowKey);
  const host = s.elements[loc.host];
  const idx = loc.row ? host.children.indexOf(loc.row) : host.children.length - 1;
  host.children.splice(idx + 1, 0, rowKey);
  return s;
}

/** one step up or down as it is seen: out of a row that is shared, past the row next to it, past the next part. The same spec when there is nowhere to go. */
export function moveStep(spec: Spec, key: string, d: -1 | 1): Spec {
  const side = d < 0 ? "above" as const : "below" as const, p = parentOf(spec, key);
  if (!p) return spec;
  const shared = spec.elements[p].type === "Row" && spec.elements[p].children.length > 1;
  if (shared) return place(spec, key, { by: p, side });
  for (let k = spec.elements[p].type === "Row" ? p : key; ; ) { // the row it fills, then the part that row fills
    const host = parentOf(spec, k); if (!host) return spec;
    const kids = spec.elements[host].children, next = kids[kids.indexOf(k) + d];
    if (next) { const s = clone(spec), all = s.elements[host].children, i = all.indexOf(k); [all[i], all[i + d]] = [all[i + d], all[i]]; return s; }
    if (spec.elements[host].type !== "Section") return spec;
    if (kids.length > 1) return place(spec, key, { by: host, side }); // the first or last of several: out of the section
    k = host;
  }
}

/** one step along the row it shares */
export function moveAlong(spec: Spec, key: string, d: -1 | 1): Spec {
  const p = parentOf(spec, key), row = p ? spec.elements[p] : null, by = row?.type === "Row" ? row.children[row.children.indexOf(key) + d] : undefined;
  return by ? place(spec, key, { by, side: d < 0 ? "left" : "right" }) : spec;
}

export function setSpan(spec: Spec, rowKey: string, index: number, span: number): Spec {
  const s = clone(spec);
  const row = s.elements[rowKey];
  const spans = [...(row.props.spans as number[])];
  const old = spans[index];
  spans[index] = span;
  // take/give the difference from the neighbour on the right (or left for the last one)
  const nb = index < spans.length - 1 ? index + 1 : index - 1;
  if (nb >= 0) spans[nb] = Math.max(1, spans[nb] - (span - old));
  row.props.spans = spans;
  rebalance(s, rowKey);
  return s;
}

export function setProps(spec: Spec, key: string, props: Record<string, unknown>): Spec {
  const s = clone(spec);
  s.elements[key].props = fillNullable(s.elements[key].type, props);
  return s;
}

export function duplicate(spec: Spec, key: string): Spec {
  const s = clone(spec);
  const copy = (k: string): string => {
    const el = s.elements[k];
    const nk = newKey(el.type);
    s.elements[nk] = { ...el, props: JSON.parse(JSON.stringify(el.props)), children: el.children.map(copy) };
    return nk;
  };
  const nk = copy(key);
  const p = parentOf(s, key);
  if (!p) return spec;
  const parent = s.elements[p];
  if (parent.type === "Row" && parent.children.length >= 4) return moveToNewRow(s, nk, key);
  parent.children.splice(parent.children.indexOf(key) + 1, 0, nk);
  if (parent.type === "Row") {
    (parent.props.spans as number[]).splice(parent.children.indexOf(nk), 0, 4);
    rebalance(s, p);
  }
  return s;
}

/** a new block exactly where it was pointed at */
export function insertAt(spec: Spec, type: string, props: Record<string, unknown>, at: Place): { spec: Spec; key: string } {
  const key = newKey(type);
  return { spec: place({ ...spec, elements: { ...spec.elements, [key]: { type, props: fillNullable(type, props), children: [] } } }, key, at), key };
}

/** insert a new element of `type` in a new row after the row containing `after` (or at the end of the first page) */
export function insert(spec: Spec, type: string, props: Record<string, unknown>, after?: string | null): { spec: Spec; key: string } {
  const s = clone(spec);
  const key = newKey(type);
  s.elements[key] = { type, props: fillNullable(type, props), children: [] };
  const anchor = after && s.elements[after] && rowHostOf(s, after)?.row ? after : null;
  // on a website the page is a run of sections: a whole section (a first screen, a band, a foot) goes between
  // sections, after the one holding the selection; anything else with no row selected goes into a new section of
  // its own: after the selected part, or ahead of the closing band and the foot
  const site = Object.values(s.elements).find((e) => e.type === "Site");
  const part = SITE_PARTS.includes(type);
  if (site && (part || !anchor)) {
    const kids = site.children;
    let closing = kids.length;
    while (closing > 0 && ["Band", "Footer"].includes(s.elements[kids[closing - 1]]?.type)) closing--;
    const held = after && s.elements[after] ? siteChildOf(s, after) : null;
    // an empty section that is selected is where the block is wanted
    if (!part && held && held.child === after && s.elements[after].type === "Section" && !s.elements[after].children.length) {
      const rowKey = newKey("Row");
      s.elements[rowKey] = { type: "Row", props: { spans: [12] }, children: [key] };
      rebalance(s, rowKey);
      s.elements[after].children.push(rowKey);
      return { spec: s, key };
    }
    const at = held ? kids.indexOf(held.child) + 1 : closing;
    putOnSite(s, site, key, part ? at : Math.min(at, closing));
    return { spec: s, key };
  }
  if (!anchor) {
    const host = Object.entries(s.elements).find(([, e]) => ROW_HOSTS.includes(e.type) && isVisibleNow(s, e));
    if (!host) return { spec, key };
    const rowKey = newKey("Row");
    s.elements[rowKey] = { type: "Row", props: { spans: [12] }, children: [key] };
    rebalance(s, rowKey);
    s.elements[host[0]].children.push(rowKey);
    return { spec: s, key };
  }
  const placed = moveToNewRow(s, key, anchor);
  return { spec: placed, key };
}

function isVisibleNow(spec: Spec, el: UIElement): boolean {
  const v = el.visible as { $state?: string; eq?: unknown } | undefined;
  if (!v?.$state) return true;
  const path = v.$state.split("/").filter(Boolean);
  let cur: any = spec.state;
  for (const p of path) cur = cur?.[p];
  return cur === v.eq;
}

/** add the editor's selection key to every element's props (render-only; never saved) */
export function tagKeys(spec: Spec): Spec {
  return { ...spec, elements: Object.fromEntries(Object.entries(spec.elements).map(([k, e]) => [k, { ...e, props: { ...e.props, __k: k } }])) };
}

/** what holds a page rather than being a block on it: never offered in the block list or the gallery's "put it on my page" */
export const FRAMES = new Set(["Shell", "Site", "Page", "Row", "Screens", "Screen"]);

/** on a shop's website these make no sense to a visitor: an app's frame, a developer's terminal, a dashboard's figures, an AI chat */
const NOT_ON_A_SITE_GROUPS = new Set(["ai", "metric", "chart", "table"]);
const NOT_ON_A_SITE = new Set(["CommandSnippet", "AppSidebar", "Panel", "SlideOver", "NotificationCenter", "SettingsList", "BulkList", "Kanban", "Anomalies", "SlaBoard", "UnsavedBar", "Tour", "Checklist", "LiveFeed", "Inbox", "CommandMenu", "AgentRun", "Dock", "GoalRing", "RecordHeader", "FileList", "EditableList", "WeekCalendar", "FilterBar", "Pagination",
  // work inside an app, or bound to data a website does not have
  "Timeline", "ConfirmAction", "Toast", "SearchBox", "RangeSlider", "ProgressBar", "CodeInput", "PasswordField", "MentionInput", "Checkout", "SortableList", "Ticker", "AxDateRange", "AxSegmented", "AxEmptyState", "Breadcrumb"]);
/** may this block be offered for a person's website (the editor's list and the customise page ask the same question) */
export const fitsSite = (type: string): boolean => !FRAMES.has(type) && !NOT_ON_A_SITE_GROUPS.has(metaOf(type)?.group ?? "") && !NOT_ON_A_SITE.has(type);
