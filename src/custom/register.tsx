/**
 * Registers a customer's own components (indexed by scripts/index-components.ts) as a KumiUI pack.
 * Their code and styles are used as-is; KumiUI only adds a schema so the agent, the editor, the checks and A2UI
 * export know what each component accepts.
 */
import type { ComponentType, ReactNode } from "react";
import { z } from "zod";
import { registerPack } from "../kit";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

export interface ComponentsManifest {
  components: Record<string, { description: string; meta: { group: string; useWhen: string; avoidWhen: string }; schema: any; slots?: string[]; example?: Record<string, unknown> }>;
}

/** The subset of JSON Schema the indexer writes → zod (so the same validation runs on agent output). */
export function zodOf(s: any): z.ZodTypeAny {
  if (!s || typeof s !== "object") return z.any();
  let t: z.ZodTypeAny;
  switch (s.type) {
    case "string":
      t = s.enum ? z.enum(s.enum as [string, ...string[]]) : z.string();
      break;
    case "number":
      t = z.number();
      break;
    case "boolean":
      t = z.boolean();
      break;
    case "array":
      t = z.array(zodOf(s.items));
      break;
    case "object": {
      const req = new Set<string>(s.required ?? []);
      const shape = Object.fromEntries(Object.entries<any>(s.properties ?? {}).map(([k, v]) => [k, req.has(k) ? zodOf(v) : zodOf(v).nullish()]));
      t = s.additionalProperties === false ? z.object(shape).strict() : z.object(shape);
      break;
    }
    default:
      t = z.any();
  }
  return s.description ? t.describe(s.description) : t;
}

/** Placeholder props when the component has no @kumiExample: enough to render and to be edited. */
export function exampleOf(s: any, key = ""): any {
  if (!s) return null;
  if (s.enum) return s.enum[0];
  switch (s.type) {
    case "string":
      return /value|amount|price/i.test(key) ? "123" : (s.description && s.description.length < 16 ? s.description : key || tr("文字"));
    case "number":
      return 1;
    case "boolean":
      return false;
    case "array":
      return [exampleOf(s.items, key), exampleOf(s.items, key)];
    case "object":
      return Object.fromEntries((s.required ?? Object.keys(s.properties ?? {})).map((k: string) => [k, exampleOf(s.properties?.[k], k)]));
    default:
      return null;
  }
}

export function registerCustom(manifest: ComponentsManifest | null, impls: Record<string, ComponentType<any>> = {}, label = tr("你的组件")) {
  if (!manifest?.components) return [];
  const components: Record<string, any> = {};
  for (const [name, c] of Object.entries(manifest.components)) {
    const Impl = impls[name];
    components[name] = {
      props: zodOf(c.schema),
      slots: c.slots,
      description: `${c.description} (customer component${c.meta.group !== "custom" ? `, ${c.meta.group}` : ""})`,
      meta: { group: "custom", useWhen: c.meta.useWhen, avoidWhen: c.meta.avoidWhen },
      example: c.example ?? exampleOf(c.schema),
      impl: Impl
        ? ({ props, children }: { props: any; children?: ReactNode }) => <Impl {...Object.fromEntries(Object.entries(props ?? {}).filter(([, v]) => v !== null))}>{children}</Impl>
        : () => <div className="k-empty">{tr("{name}（服务器端没有加载组件代码）", { name })}</div>,
    };
  }
  registerPack({ id: "custom", name: label, version: "1.0.0", license: tr("客户自有"), description: tr("通过 npm run index-components 接入的自有组件。组UI 不修改它们的代码。"), components });
  return Object.keys(components);
}
