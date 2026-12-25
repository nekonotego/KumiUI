/** Tiny builder for json-render flat specs, so recipes read like a layout. */
import type { Row } from "./infer";
import { defs } from "../catalog/defs";

/** fill keys that the schema requires but allows null (shadcn style) with null */
export function fillNullable(type: string, props: Record<string, unknown>): Record<string, unknown> {
  const shape = (defs[type]?.props as any)?.shape as Record<string, any> | undefined;
  if (!shape) return props;
  const out = { ...props };
  for (const [k, sch] of Object.entries(shape)) {
    if (out[k] !== undefined) continue;
    if (sch.safeParse(undefined).success) continue;
    if (sch.safeParse(null).success) out[k] = null;
  }
  return out;
}

export interface UIElement {
  type: string;
  props: Record<string, unknown>;
  children: string[];
  visible?: unknown;
}
export interface Spec {
  root: string;
  elements: Record<string, UIElement>;
  state?: Record<string, unknown>;
  /** editor metadata (never rendered): elements a human locked against AI / variant changes */
  meta?: { locks?: string[] };
}

export class SpecBuilder {
  elements: Record<string, UIElement> = {};
  private n = 0;
  constructor(private prefix = "") {}

  el(type: string, props: Record<string, unknown>, children: string[] = [], extra: Partial<UIElement> = {}): string {
    const key = `${this.prefix}${type.toLowerCase()}-${++this.n}`;
    // drop undefined props (keeps specs short); keep explicit nulls; fill schema-required nullables
    const clean = Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined));
    this.elements[key] = { type, props: fillNullable(type, clean), children, ...extra };
    return key;
  }

  /** Row with explicit widths: row([8, a], [4, b]) */
  row(...cells: [number, string][]): string {
    return this.el("Row", { spans: cells.map((c) => c[0]) }, cells.map((c) => c[1]));
  }
}

export function withData(spec: Spec, datasets: Record<string, Row[]>, ui: Record<string, unknown> = {}): Spec {
  return { ...spec, state: { ...(spec.state ?? {}), data: datasets, ui: { period: "all", query: "", step: 0, ...ui, ...((spec.state?.ui as object) ?? {}) } } };
}

/** amounts from a person's own file: the file does not say which money it is, so no ¥ or $ is put in front of them */
export const unsignedMoney = (spec: Spec): Spec => ({ ...spec, elements: JSON.parse(JSON.stringify(spec.elements), (k, v) => (k === "format" && v === "currency" ? "number" : v)) });

/** Walk from root; yields [key, element, depth, parentKey] */
export function* walk(spec: Spec): Generator<[string, UIElement, number, string | null]> {
  const seen = new Set<string>();
  function* go(key: string, depth: number, parent: string | null): Generator<[string, UIElement, number, string | null]> {
    const el = spec.elements[key];
    if (!el || seen.has(key)) return;
    seen.add(key);
    yield [key, el, depth, parent];
    for (const c of el.children ?? []) yield* go(c, depth + 1, key);
  }
  yield* go(spec.root, 0, null);
}
