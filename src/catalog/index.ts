import { defineCatalog } from "@json-render/core";
import { schema } from "@json-render/react/schema";
import { defs, describe } from "./defs";
import { kitVersion } from "../kit";

/** The json-render catalog, rebuilt whenever a pack registers new components. */
let cached: { v: number; c: ReturnType<typeof build> } | null = null;
function build() {
  const components = Object.fromEntries(
    Object.entries(defs).map(([name, d]) => {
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

export { defs, metaOf } from "./defs";
