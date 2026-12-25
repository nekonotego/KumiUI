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
      const host = parentOf(spec, p);
      detach(spec, p);
      delete spec.elements[p];
      // a section that held only this block goes with it, or a heading with nothing under it stays on the page
      if (host && spec.elements[host].type === "Section" && !spec.elements[host].children.length) { detach(spec, host); delete spec.elements[host]; }
    } else rebalance(spec, p);
  }
}

/** the website's own child that holds `key` (or is it); null on a page to work in */
function siteChildOf(spec: Spec, key: string): { site: UIElement; child: string } | null {
  for (let cur: string | null = key; cur; cur = parentOf(spec, cur)) {
    const p = parentOf(spec, cur);
    if (p && spec.elements[p].type === "Site") return { site: spec.elements[p], child: cur };
  }
  return null;
}
/** put a block that has no place yet between a website's parts: a part as it is, anything else in a section of its own */
function putOnSite(spec: Spec, site: UIElement, key: string, at: number) {
  let put = key;
  if (!SITE_PARTS.includes(spec.elements[key].type)) {
    const rowKey = newKey("Row"), secKey = newKey("Section");
    spec.elements[rowKey] = { type: "Row", props: { spans: [12] }, children: [key] };
    rebalance(spec, rowKey);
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

/** put `key` right before `target` (same container as target). If target is a Row, append into it. */
export function moveBefore(spec: Spec, key: string, target: string): Spec {
  if (key === target || alone(spec, key, target)) return spec;
  const s = clone(spec);
  // refuse to drop a container into itself
  let p: string | null = target;
  while (p) {
    if (p === key) return spec;
    p = parentOf(s, p);
  }
  const tEl = s.elements[target];
  // on a website: a part goes before the whole part that holds the target, and a block dropped before a part gets a section
  const top = siteChildOf(s, target), part = SITE_PARTS.includes(s.elements[key].type);
  if (top && (part || top.child === target)) {
    if (top.child === key) return spec;
    const was = top.site.children.indexOf(top.child);
    detach(s, key);
    const now = top.site.children.indexOf(top.child); // gone when the block was all its section held
    putOnSite(s, top.site, key, now < 0 ? was : now);
    return s;
  }
  detach(s, key);
  if (tEl.type === "Row" && s.elements[key].type !== "Row") {
    if (tEl.children.length >= 4) return spec;
    tEl.children.push(key);
    (tEl.props.spans as number[]).push(4);
    rebalance(s, target);
    return s;
  }
  const tp = parentOf(s, target);
  if (!tp) return spec;
  const parent = s.elements[tp];
  if (parent.type === "Row" && parent.children.length >= 4) return spec;
  const i = parent.children.indexOf(target);
  parent.children.splice(i, 0, key);
  if (parent.type === "Row") {
    (parent.props.spans as number[]).splice(i, 0, 4);
    rebalance(s, tp);
  }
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

export function moveStep(spec: Spec, key: string, d: -1 | 1): Spec {
  const s = clone(spec);
  const p = parentOf(s, key);
  if (!p) return spec;
  const parent = s.elements[p];
  const i = parent.children.indexOf(key);
  const j = i + d;
  if (j < 0 || j >= parent.children.length) return spec;
  [parent.children[i], parent.children[j]] = [parent.children[j], parent.children[i]];
  if (parent.type === "Row") {
    const sp = parent.props.spans as number[];
    [sp[i], sp[j]] = [sp[j], sp[i]];
  }
  return s;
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
const NOT_ON_A_SITE = new Set(["CommandSnippet", "AppSidebar", "Panel", "SlideOver", "NotificationCenter", "SettingsList", "BulkList", "Kanban", "Anomalies", "SlaBoard", "UnsavedBar", "Tour", "Checklist", "LiveFeed", "Inbox", "CommandMenu", "AgentRun", "Dock", "GoalRing", "RecordHeader", "FileList", "EditableList", "WeekCalendar", "FilterBar", "Pagination"]);
/** may this block be offered for a person's website (the editor's list and the customise page ask the same question) */
export const fitsSite = (type: string): boolean => !FRAMES.has(type) && !NOT_ON_A_SITE_GROUPS.has(metaOf(type)?.group ?? "") && !NOT_ON_A_SITE.has(type);
