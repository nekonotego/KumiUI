/**
 * Human locks: an element the person locked keeps its type, props and children through
 * every automatic change (rule variants, model re-layout, visual-critique fixes).
 * Position may change; content may not. A locked element the AI dropped is put back.
 */
import type { Spec, UIElement } from "./spec";

const parentIn = (s: Spec, key: string) => Object.entries(s.elements).find(([, e]) => e.children?.includes(key))?.[0] ?? null;

export function enforceLocks(before: Spec, after: Spec): { spec: Spec; restored: string[] } {
  const locks = before.meta?.locks ?? [];
  if (!locks.length) return { spec: { ...after, meta: before.meta }, restored: [] };
  const s: Spec = { ...after, elements: { ...after.elements }, meta: before.meta };
  const restored: string[] = [];
  const copyTree = (k: string) => {
    const el = before.elements[k];
    if (!el) return;
    s.elements[k] = JSON.parse(JSON.stringify(el)) as UIElement;
    el.children?.forEach(copyTree);
  };
  for (const k of locks) {
    const old = before.elements[k];
    if (!old) continue;
    const cur = s.elements[k];
    const same = cur && cur.type === old.type && JSON.stringify(cur.props) === JSON.stringify(old.props) && JSON.stringify(cur.children ?? []) === JSON.stringify(old.children ?? []);
    if (same) continue;
    restored.push(k);
    copyTree(k);
    if (!cur) {
      // re-attach where it was if that parent still exists, otherwise as its own row on the first page
      const p = parentIn(before, k);
      if (p && s.elements[p]) {
        const parent = { ...s.elements[p], children: [...s.elements[p].children] };
        const i = Math.min(before.elements[p].children.indexOf(k), parent.children.length);
        parent.children.splice(i, 0, k);
        if (parent.type === "Row") {
          const spans = [...((parent.props.spans as number[]) ?? [])];
          spans.splice(i, 0, ((before.elements[p].props.spans as number[]) ?? [])[before.elements[p].children.indexOf(k)] ?? 4);
          parent.props = { ...parent.props, spans };
        }
        s.elements[p] = parent;
      } else {
        const host = Object.entries(s.elements).find(([, e]) => e.type === "Page" || e.type === "Section");
        if (host) {
          const rk = `${k}-lockrow`;
          s.elements[rk] = { type: "Row", props: { spans: [12] }, children: [k] };
          s.elements[host[0]] = { ...host[1], children: [...host[1].children, rk] };
        }
      }
    }
  }
  return { spec: s, restored };
}

export const isLocked = (s: Spec, k: string) => !!s.meta?.locks?.includes(k);
export function toggleLock(s: Spec, k: string): Spec {
  const locks = new Set(s.meta?.locks ?? []);
  locks.has(k) ? locks.delete(k) : locks.add(k);
  return { ...s, meta: { ...(s.meta ?? {}), locks: [...locks] } };
}
