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

/** put `key` right before `target` (same container as target). If target is a Row, append into it. */
export function moveBefore(spec: Spec, key: string, target: string): Spec {
  if (key === target) return spec;
  const s = clone(spec);
  // refuse to drop a container into itself
  let p: string | null = target;
  while (p) {
    if (p === key) return spec;
    p = parentOf(s, p);
  }
  const tEl = s.elements[target];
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
  const loc = rowHostOf(s, after);
  if (!loc) return spec;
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
  let anchor = after && s.elements[after] ? after : null;
  // on a website the page is a run of sections: a whole section (a first screen, a band, a foot) goes between
  // sections, after the one holding the selection; anything else with nothing selected goes into a new section of
  // its own, ahead of the closing band and the foot
  const site = Object.entries(s.elements).find(([, e]) => e.type === "Site");
  if (site && (SITE_PARTS.includes(type) || !anchor)) {
    const kids = site[1].children;
    let at = kids.length;
    if (anchor) { let cur: string | null = anchor; while (cur && !kids.includes(cur)) cur = parentOf(s, cur); if (cur) at = kids.indexOf(cur) + 1; }
    else while (at > 0 && ["Band", "Footer"].includes(s.elements[kids[at - 1]]?.type)) at--;
    let put = key;
    if (!SITE_PARTS.includes(type)) {
      const rowKey = newKey("Row"), secKey = newKey("Section");
      s.elements[rowKey] = { type: "Row", props: { spans: [12] }, children: [key] };
      rebalance(s, rowKey);
      s.elements[secKey] = { type: "Section", props: fillNullable("Section", {}), children: [rowKey] };
      put = secKey;
    }
    kids.splice(at, 0, put);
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
