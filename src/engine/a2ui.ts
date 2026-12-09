/**
 * A2UI interop (Google, Apache-2.0) — https://github.com/google/A2UI, protocol v1.0.
 *
 *  toA2UI(spec)       → [createSurface, updateComponents, updateDataModel] messages
 *  fromA2UI(messages) → json-render spec (only components that exist in our catalog survive)
 *  a2uiCatalog()      → our catalog as an A2UI catalog definition (JSON Schema per component)
 *
 * Mapping: element key → component id (root renamed to "root", as A2UI requires),
 * type → "component", props spread flat, children kept as id lists.
 */
import { z } from "zod";
import { defs } from "../catalog/defs";
import type { Spec, UIElement } from "./spec";

export const KUMI_CATALOG_ID = "https://kumiui.dev/a2ui/catalog/v1.json";

type A2Comp = { id: string; component: string; children?: string[]; [k: string]: unknown };
export type A2UIMessage =
  | { version: "1.0"; createSurface: { surfaceId: string; catalogId: string } }
  | { version: "1.0"; updateComponents: { surfaceId: string; components: A2Comp[] } }
  | { version: "1.0"; updateDataModel: { surfaceId: string; path: string; value: unknown } };

export function toA2UI(spec: Spec, surfaceId = "kumi-main", opts: { includeData?: boolean } = {}): A2UIMessage[] {
  // A2UI 1.0 requires component ids to be UAX #31 identifiers (letters, digits, "_"; no "-"), checked by the
  // official MessageProcessor. Our keys look like "filterbar-1", so map them once and keep the map consistent.
  const used = new Set<string>(["root"]);
  const ids = new Map<string, string>();
  const rename = (k: string) => {
    if (k === spec.root) return "root";
    let id = ids.get(k);
    if (id) return id;
    id = k.replace(/[^\p{L}\p{N}_]+/gu, "_").replace(/^(?=[\p{N}_])/u, "c");
    while (used.has(id)) id += "_";
    used.add(id);
    ids.set(k, id);
    return id;
  };
  const components: A2Comp[] = Object.entries(spec.elements).map(([k, el]) => {
    const props = Object.fromEntries(Object.entries(el.props ?? {}).filter(([, v]) => v !== null && v !== undefined));
    const c: A2Comp = { id: rename(k), component: el.type, ...props };
    if (el.children?.length) c.children = el.children.map(rename);
    // conditional visibility travels as a vendor extension, the place A2UI 1.0 reserves for it
    if (el.visible) (c as any)["@metadata"] = { extensions: { kumiVisible: el.visible } };
    return c;
  });
  const out: A2UIMessage[] = [
    { version: "1.0", createSurface: { surfaceId, catalogId: KUMI_CATALOG_ID } },
    { version: "1.0", updateComponents: { surfaceId, components } },
  ];
  const ui = spec.state?.ui;
  if (ui) out.push({ version: "1.0", updateDataModel: { surfaceId, path: "/ui", value: ui } });
  if (opts.includeData && spec.state?.data) out.push({ version: "1.0", updateDataModel: { surfaceId, path: "/data", value: spec.state.data } });
  return out;
}

export function fromA2UI(messages: A2UIMessage[]): { spec: Spec; dropped: string[] } {
  const elements: Record<string, UIElement> = {};
  const state: Record<string, unknown> = {};
  const dropped: string[] = [];
  for (const m of messages) {
    if ("updateComponents" in m) {
      for (const c of m.updateComponents.components) {
        const { id, component, children, ["@visible"]: legacyVisible, ["@metadata"]: meta, ["@accessibility"]: _a11y, ["@catalogId"]: _cat, child, ...props } = c as A2Comp & { child?: string; "@visible"?: unknown; "@metadata"?: any; "@accessibility"?: unknown; "@catalogId"?: string };
        const visible = meta?.extensions?.kumiVisible ?? legacyVisible;
        if (!defs[component]) {
          dropped.push(`${id}(${component})`);
          continue;
        }
        elements[id] = { type: component, props, children: children ?? (child ? [child] : []), ...(visible ? { visible } : {}) };
      }
    }
    if ("updateDataModel" in m) {
      const key = m.updateDataModel.path.replace(/^\//, "");
      if (key) state[key] = m.updateDataModel.value;
    }
  }
  // drop dangling children that pointed at unknown components
  Object.values(elements).forEach((el) => (el.children = el.children.filter((c) => elements[c])));
  return { spec: { root: "root", elements, state }, dropped };
}

/**
 * zod's nullish() becomes anyOf [T, null]; A2UI validators treat such unions loosely, so an optional prop would
 * accept anything. In A2UI an optional prop is simply left out, so export T itself and drop nulls in toA2UI.
 */
function tighten(s: any): any {
  if (Array.isArray(s)) return s.map(tighten);
  if (!s || typeof s !== "object") return s;
  if (Array.isArray(s.anyOf)) {
    const rest = s.anyOf.filter((x: any) => x?.type !== "null");
    if (rest.length === 1) return tighten({ ...rest[0], ...(s.description ? { description: s.description } : {}) });
  }
  const o: any = {};
  for (const [k, v] of Object.entries(s)) {
    if ((k === "minimum" || k === "maximum") && Math.abs(v as number) >= Number.MAX_SAFE_INTEGER) continue;
    o[k] = tighten(v);
  }
  return o;
}

export function a2uiCatalog() {
  const components: Record<string, unknown> = {};
  for (const [name, d] of Object.entries(defs)) {
    let schema: any;
    try {
      schema = tighten(z.toJSONSchema(d.props as z.ZodType, { unrepresentable: "any" }));
    } catch {
      schema = { type: "object" };
    }
    components[name] = {
      type: "object",
      description: d.description,
      properties: { component: { const: name }, ...(schema.properties ?? {}), ...(d.slots ? { children: { type: "array", items: { type: "string" } } } : {}) },
      required: ["component", ...(schema.required ?? [])],
    };
  }
  return {
    $schema: "https://a2ui.org/specification/v1_0/catalog_definition.json",
    catalogId: KUMI_CATALOG_ID,
    protocolVersion: "1.0",
    title: "KumiUI catalog",
    description: "Data, layout, interaction and site components with built-in 60/30/10 theming and anti-AI-look rules.",
    components,
  };
}
