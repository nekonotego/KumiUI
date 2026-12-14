/**
 * KumiUI kit — the module system.
 *
 * Everything is a pack. A pack can contribute any of:
 *   components  catalog definition (Zod props + usage meta) + React implementation
 *   recipes     page patterns the rule composer can pick
 *   rules       design-lint rules (with a default level the human can override in Taste)
 *   palettes    60/30/10 palettes
 *
 * Built-in packs (core, motion, site, astryx, shadcn) are registered statically;
 * external packs call registerPack() — that's how a third-party or a paid pack plugs in
 * without forking (see packs/funnel and docs/architecture.md).
 */
import type { ComponentType } from "react";
import { defs, type Def, type Meta } from "../catalog/defs";
import { recipes, type Recipe } from "../engine/recipes";
import { palettes, type Palette } from "../theme/palettes";
import type { Spec, UIElement } from "../engine/spec";
import type { Row } from "../engine/infer";
import { trIn } from "../i18n/ui";
const tr = trIn("data");

export type Level = "off" | "warn" | "error";

export interface RuleContext {
  spec: Spec;
  data?: Record<string, Row[]>;
  /** every element reachable from root: [key, element, parentKey] */
  elements: [string, UIElement, string | null][];
  report: (at: string, message: string) => void;
}

export interface PackRule {
  id: string;
  title: string;
  level: Exclude<Level, "off">;
  check: (ctx: RuleContext) => void;
}

export interface PackComponent extends Def {
  impl: ComponentType<any>;
}

export interface KumiPack {
  id: string;
  name: string;
  version: string;
  /** SPDX id or "commercial" — shown in the Packs view so users know what they ship */
  license: string;
  description?: string;
  components?: Record<string, PackComponent>;
  recipes?: Recipe[];
  rules?: PackRule[];
  palettes?: Palette[];
}

export interface PackInfo {
  id: string;
  name: string;
  version: string;
  license: string;
  description?: string;
  builtin: boolean;
  components: string[];
  recipes: string[];
  rules: string[];
  palettes: string[];
}

const BUILTIN_GROUPS: Record<string, { name: string; license: string; groups: Meta["group"][]; description: string }> = {
  core: { name: "Core", license: "MIT", groups: ["layout", "metric", "chart", "table", "workflow", "detail"], description: tr("布局、指标、图表、表格、看板、时间线") },
  motion: { name: "Motion", license: "MIT", groups: ["motion"], description: tr("上传、标签栏、Cover Flow、倾斜卡片、方案选择等交互动效") },
  site: { name: "Site", license: "MIT", groups: ["site"], description: tr("官网 / 内容页区块") },
  astryx: { name: "Astryx bridge", license: "MIT (Astryx by Meta)", groups: ["astryx"], description: tr("Meta Astryx 组件的薄包装") },
  shadcn: { name: "shadcn bridge", license: "Apache-2.0 (json-render)", groups: ["control", "feedback"], description: tr("从 @json-render/shadcn 借来的表单与反馈组件") },
};

const external: KumiPack[] = [];
export const packImpls: Record<string, ComponentType<any>> = {};
export const packRules: PackRule[] = [];
let version = 0;
const listeners = new Set<() => void>();

export const kitVersion = () => version;
export const onKitChange = (f: () => void) => (listeners.add(f), () => listeners.delete(f));

export function registerPack(p: KumiPack) {
  if (external.some((x) => x.id === p.id)) return; // idempotent (HMR, double import)
  for (const [name, c] of Object.entries(p.components ?? {})) {
    if (defs[name] && !defs[name].pack) throw new Error(`pack ${p.id}: component ${name} already exists in the built-in catalog`);
    const { impl, ...def } = c;
    defs[name] = { ...def, pack: p.id };
    packImpls[name] = impl;
  }
  (p.recipes ?? []).forEach((r) => !recipes.some((x) => x.id === r.id) && recipes.push(r));
  (p.palettes ?? []).forEach((x) => !palettes.some((y) => y.id === x.id) && palettes.push(x));
  (p.rules ?? []).forEach((r) => packRules.push(r));
  external.push(p);
  version++;
  listeners.forEach((f) => f());
}

/** the registered external pack object (for `npm run pack:check`) */
export const getPack = (id: string) => external.find((p) => p.id === id);

export function listPacks(): PackInfo[] {
  const builtin = Object.entries(BUILTIN_GROUPS).map(([id, g]) => ({
    id,
    name: g.name,
    version: "0.3.0",
    license: g.license,
    description: g.description,
    builtin: true,
    components: Object.entries(defs).filter(([, d]) => !d.pack && g.groups.includes(d.meta.group)).map(([n]) => n),
    recipes: id === "core" ? recipes.filter((r) => !external.some((p) => p.recipes?.includes(r))).map((r) => r.id) : [],
    rules: [],
    palettes: id === "core" ? palettes.filter((p) => !external.some((e) => e.palettes?.includes(p))).map((p) => p.id) : [],
  }));
  const ext = external.map((p) => ({
    id: p.id,
    name: p.name,
    version: p.version,
    license: p.license,
    description: p.description,
    builtin: false,
    components: Object.keys(p.components ?? {}),
    recipes: (p.recipes ?? []).map((r) => r.id),
    rules: (p.rules ?? []).map((r) => r.id),
    palettes: (p.palettes ?? []).map((x) => x.id),
  }));
  return [...builtin, ...ext];
}
