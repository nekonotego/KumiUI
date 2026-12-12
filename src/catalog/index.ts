import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { defs, describe } from "./defs";
import { kitVersion } from "../kit";

/** The json-render catalog, rebuilt whenever a pack registers new components. */
let cached: { v: number; c: ReturnType<typeof build> } | null = null;
let cachedPrompt: { v: number; c: ReturnType<typeof build> } | null = null;
function build(forPrompt = false) {
  const components = Object.fromEntries(
    Object.entries(defs).filter(([, d]) => !forPrompt || d.meta.tier !== "showcase").map(([name, d]) => {
      const { meta: _meta, pack: _pack, ...rest } = d;
      return [name, { ...rest, description: describe(name, d) }];
    }),
  );
  return defineCatalog(schema, { components: components as any, actions: {} });
}
export function getCatalog() {
  if (!cached || cached.v !== kitVersion()) cached = { v: kitVersion(), c: build() };
  return cached.c;
}

/** What the page-writing model is offered: the full catalog minus "showcase" components (see Meta.tier). */
export function getPromptCatalog() {
  if (!cachedPrompt || cachedPrompt.v !== kitVersion()) cachedPrompt = { v: kitVersion(), c: build(true) };
  return cachedPrompt.c;
}

export { defs, metaOf } from "./defs";
