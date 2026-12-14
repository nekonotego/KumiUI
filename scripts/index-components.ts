/**
 * Index YOUR component library so the agent, the editor, the checks and A2UI export can use it.
 * KumiUI never edits your components; it only reads their exported names, prop types and doc comments.
 *
 *   npm run index-components -- ./path/to/your-ds          (entry: index.tsx / index.ts in that folder)
 *   → writes <folder>/kumi.components.json
 *
 * Then point KumiUI at it: KUMI_COMPONENTS=./path/to/your-ds in .env (dev server, MCP, scripts all pick it up).
 *
 * What is read
 *   - every exported function / const whose name starts with a capital letter and takes one props object
 *   - prop types → JSON Schema (string, number, boolean, string-literal unions → enum, arrays, nested objects, optional)
 *   - the doc comment → description; prop doc comments → property descriptions
 *   - optional tags:  @kumi group=data useWhen="…" avoidWhen="…"
 *                     @kumiExample {"label":"销售额","value":"¥12,400"}   (what the editor inserts; otherwise generated)
 * Anything the indexer can't express (functions, ReactNode, generics) is left out and listed as skipped.
 */
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import ts from "typescript-api";

const dir = resolve(process.argv[2] ?? ".");
const entry = ["index.tsx", "index.ts"].map((f) => join(dir, f)).find(existsSync);
if (!entry) {
  console.error(`在 ${dir} 里没找到 index.tsx / index.ts`);
  process.exit(1);
}
const program = ts.createProgram([entry], { jsx: ts.JsxEmit.ReactJSX, strict: true, skipLibCheck: true, noEmit: true, allowJs: false, esModuleInterop: true });
const checker = program.getTypeChecker();
const sf = program.getSourceFile(entry)!;
const skipped: string[] = [];

function schemaOf(t: ts.Type, where: string, depth = 0): any | null {
  if (depth > 4) return {};
  const flags = t.getFlags();
  if (flags & ts.TypeFlags.StringLike && !(flags & ts.TypeFlags.StringLiteral)) return { type: "string" };
  if (flags & ts.TypeFlags.NumberLike) return { type: "number" };
  if (flags & ts.TypeFlags.BooleanLike) return { type: "boolean" };
  if (t.isUnion()) {
    const parts = t.types.filter((x) => !(x.getFlags() & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    if (parts.every((x) => x.isStringLiteral())) return { type: "string", enum: parts.map((x) => (x as ts.StringLiteralType).value) };
    if (parts.every((x) => x.getFlags() & ts.TypeFlags.BooleanLiteral)) return { type: "boolean" };
    if (parts.length === 1) return schemaOf(parts[0], where, depth);
    skipped.push(`${where}: 联合类型 ${checker.typeToString(t)}`);
    return null;
  }
  if (t.isStringLiteral()) return { type: "string", enum: [t.value] };
  if (checker.isArrayType(t)) {
    const item = schemaOf(checker.getTypeArguments(t as ts.TypeReference)[0], where + "[]", depth + 1);
    return item ? { type: "array", items: item } : null;
  }
  if (t.getCallSignatures().length) {
    skipped.push(`${where}: 函数（事件处理由你的代码负责，Agent 不传）`);
    return null;
  }
  const name = checker.typeToString(t);
  if (/ReactNode|ReactElement|JSX\.Element/.test(name)) {
    skipped.push(`${where}: ${name}（子内容用 children 槽位）`);
    return null;
  }
  if (flags & ts.TypeFlags.Object) {
    const props: Record<string, any> = {};
    const required: string[] = [];
    for (const p of checker.getPropertiesOfType(t)) {
      const decl = p.valueDeclaration ?? p.declarations?.[0];
      if (!decl) continue;
      const s = schemaOf(checker.getTypeOfSymbolAtLocation(p, decl), `${where}.${p.name}`, depth + 1);
      if (!s) continue;
      const doc = ts.displayPartsToString(p.getDocumentationComment(checker));
      props[p.name] = doc ? { ...s, description: doc } : s;
      if (!(p.getFlags() & ts.SymbolFlags.Optional)) required.push(p.name);
    }
    return { type: "object", properties: props, ...(required.length ? { required } : {}), additionalProperties: false };
  }
  skipped.push(`${where}: ${name}`);
  return null;
}

function kumiTag(sym: ts.Symbol) {
  const tag = sym.getJsDocTags(checker).find((t) => t.name === "kumi");
  const text = tag ? ts.displayPartsToString(tag.text) : "";
  const meta: Record<string, string> = {};
  for (const m of text.matchAll(/(\w+)=("([^"]*)"|\S+)/g)) meta[m[1]] = m[3] ?? m[2];
  return meta;
}

const components: Record<string, any> = {};
const exports = checker.getExportsOfModule(checker.getSymbolAtLocation(sf)!);
for (const sym of exports) {
  const name = sym.getName();
  if (!/^[A-Z]/.test(name)) continue;
  const real = sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
  const decl = real.valueDeclaration;
  if (!decl) continue;
  const sig = checker.getTypeOfSymbolAtLocation(real, decl).getCallSignatures()[0];
  if (!sig || sig.parameters.length > 1) continue;
  const param = sig.parameters[0];
  const schema = param ? schemaOf(checker.getTypeOfSymbolAtLocation(param, decl), name) : { type: "object", properties: {} };
  if (!schema || schema.type !== "object") {
    skipped.push(`${name}: props 不是对象`);
    continue;
  }
  const meta = kumiTag(real);
  const exTag = real.getJsDocTags(checker).find((t) => t.name === "kumiExample");
  let example: any;
  try {
    example = exTag ? JSON.parse(ts.displayPartsToString(exTag.text)) : undefined;
  } catch {
    skipped.push(`${name}: @kumiExample 不是合法 JSON`);
  }
  const hasChildren = param ? !!checker.getPropertiesOfType(checker.getTypeOfSymbolAtLocation(param, decl)).find((p) => p.name === "children") : false;
  components[name] = {
    description: ts.displayPartsToString(real.getDocumentationComment(checker)) || name,
    meta: { group: meta.group ?? "custom", useWhen: meta.useWhen ?? "-", avoidWhen: meta.avoidWhen ?? "-" },
    schema,
    slots: hasChildren ? ["default"] : undefined,
    example,
  };
}

const out = { $schema: "https://kumiui.dev/schema/components-v1.json", entry: "index", indexedAt: new Date().toISOString(), components, skipped };
writeFileSync(join(dir, "kumi.components.json"), JSON.stringify(out, null, 2));
console.log(`${Object.keys(components).length} 个组件 → ${join(dir, "kumi.components.json")}`);
for (const [n, c] of Object.entries<any>(components)) console.log(`  ${n}  ${Object.keys(c.schema.properties).join(", ")}  [${c.meta.group}]`);
if (skipped.length) console.log(`跳过：\n  ${skipped.join("\n  ")}`);
