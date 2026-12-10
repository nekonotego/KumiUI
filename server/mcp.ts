/**
 * KumiUI MCP server (stdio). Lets coding agents (Claude Code, Cursor, Codex…) use KumiUI directly:
 *
 *   list_components     the catalog: what each component is for / not for, min width
 *   profile_data        what each field of a dataset is, and which components fit
 *   compose_page        intent (+ optional data) → json-render spec, scored, with the human taste applied
 *   check_page          lint a spec: anti-AI-look + layout + data-binding rules
 *   export_a2ui         spec → Google A2UI v1.0 messages
 *
 * Claude Code:   claude mcp add kumiui -- npx tsx /path/to/kumiui/server/mcp.ts
 * Optional env:  KUMI_TASTE=/path/kumi.taste.json   (settings exported from the playground)
 *
 * This is the natural paid tier (open core): the free build runs locally; a hosted endpoint with
 * premium packs / rule sets / audit could sit behind a license key.
 */
import { metricById } from "../src/engine/metrics";
import { existsSync, readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { evaluate } from "../src/engine/evaluator";
import { fromEnv, makeCallModel } from "../src/engine/providers";
const judgeModel = () => { const c = fromEnv(process.env as any); return c ? makeCallModel(c) : undefined; };
import { z } from "zod";
import "../src/packs";
import { loadCustomFromEnv } from "../src/custom/node";
if (typeof process !== "undefined" && process.loadEnvFile && (await import("node:fs")).existsSync(".env")) process.loadEnvFile(".env");
loadCustomFromEnv();
import { defs } from "../src/catalog/defs";
import { ZH } from "../src/views/galleryCopy";
import { profileAll, suggestComponents } from "../src/engine/infer";
import { compose } from "../src/engine/compose";
import { applyTaste } from "../src/engine/pipeline";
import { lint } from "../src/engine/lint";
import { score } from "../src/engine/score";
import { toA2UI } from "../src/engine/a2ui";
import { withData, type Spec } from "../src/engine/spec";
import { samples } from "../src/data/samples";
import { DEFAULT_TASTE, brandPalette, type Taste } from "../src/taste/taste";
import { coach, fixAll } from "../src/editor/coach";
import { rolesFromColors } from "../src/theme/brandImport";

const taste: Taste | undefined = process.env.KUMI_TASTE && existsSync(process.env.KUMI_TASTE) ? { ...DEFAULT_TASTE, ...JSON.parse(readFileSync(process.env.KUMI_TASTE, "utf8")) } : undefined;
const text = (v: unknown) => ({ content: [{ type: "text" as const, text: typeof v === "string" ? v : JSON.stringify(v, null, 2) }] });
const dataArg = z.record(z.string(), z.array(z.record(z.string(), z.unknown()))).optional().describe("datasets: { name: [ {row}, … ] }. Omit to use the built-in samples.");

const server = new McpServer({ name: "kumiui", version: "0.4.0" });

server.registerTool(
  "list_components",
  { description: "List KumiUI components with what each is for, what to avoid, and minimum width on the 12-column grid.", inputSchema: { group: z.string().optional() } },
  async ({ group }) =>
    text(
      Object.entries(defs)
        .filter(([, d]) => !group || d.meta.group === group)
        .map(([name, d]) => ({ name, group: d.meta.group, title: ZH[name]?.title, useWhen: ZH[name]?.use ?? d.meta.useWhen, avoidWhen: ZH[name]?.avoid ?? d.meta.avoidWhen, minSpan: d.meta.span?.min, needsData: !!d.meta.needsData })),
    ),
);

server.registerTool(
  "profile_data",
  { description: "Classify every field of each dataset (date, currency, percent, status, category, person, text…) and suggest components that fit.", inputSchema: { data: dataArg } },
  async ({ data }) => text(profileAll((data as any) ?? samples).map((p) => ({ ...p, fits: suggestComponents(p) }))),
);

server.registerTool(
  "compose_page",
  {
    description: "Build a page from a plain-language intent with fixed rules (no LLM). Returns a json-render spec (without data), its score, and remaining issues. Score < 80 means the agent should improve it and re-check with check_page.",
    inputSchema: { intent: z.string(), data: dataArg, product: z.string().optional() },
  },
  async ({ intent, data, product }) => {
    const ds = (data as any) ?? samples;
    const r = compose(intent, ds, { product });
    const spec = applyTaste(r.spec, taste);
    const issues = lint(spec, ds, taste);
    return text({ spec: { ...spec, state: { ...spec.state, data: undefined } }, used: r.used, score: score(spec, intent, issues), issues });
  },
);

server.registerTool(
  "check_page",
  { description: "Lint a json-render spec against KumiUI's anti-AI-look, layout and data-binding rules. Returns issues with rule ids and fixes in plain words.", inputSchema: { spec: z.any(), data: dataArg, intent: z.string().optional() } },
  async ({ spec, data, intent }) => {
    const ds = (data as any) ?? samples;
    const full = withData(spec as Spec, ds);
    const issues = lint(full, ds, taste);
    return text({ score: score(full, intent ?? "", issues), issues });
  },
);

server.registerTool(
  "evaluate_page",
  { description: "Judge a page the way a skeptical design reviewer would, separate from whoever built it: scores 1–5 on hierarchy, density, palette, copy, component fit, AI look, accessibility and data correctness, plus keep/reject. Rules only unless the server has a model configured.", inputSchema: { spec: z.any(), data: dataArg, intent: z.string().optional() } },
  async ({ spec, data, intent }) => {
    const ds = (data as any) ?? samples;
    const full = withData(spec as Spec, ds);
    const ev = await evaluate(spec as Spec, intent ?? "", { issues: lint(full, ds, taste), define: (id: string) => metricById(id)?.define }, judgeModel());
    return text(ev);
  },
);

server.registerTool(
  "check",
  {
    description:
      "Quality gate for any generated page. Give ONE of: spec (a json-render spec on any catalog), a2ui (A2UI 1.0 messages), or url (a live page or local HTML file, e.g. made with Lovable or v0). Returns findings (data, layout, design, accessibility, copy, AI-look) each with where + how to fix, what the page already does well, and what could not be checked. Add intent (what the page is for) to compare it with good pages of that kind.",
    inputSchema: { spec: z.any().optional(), a2ui: z.array(z.any()).optional(), url: z.string().optional(), intent: z.string().optional(), lang: z.enum(["zh", "en", "ja"]).optional() },
  },
  async ({ spec, a2ui, url, intent, lang = "zh" }) => {
    const { checkSpec, checkA2UI, fromRendered, toMarkdown } = await import("../src/check/report");
    if (spec) return text(toMarkdown(checkSpec(spec, { intent, name: "spec", lang })));
    if (a2ui) return text(toMarkdown(checkA2UI(a2ui as any, { intent, name: "a2ui", lang })));
    if (url) {
      if (/^-/.test(url) || (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(https?|file):\/\//i.test(url) && !/^[a-z]:[\\/]/i.test(url))) return text({ error: "只检查 http(s) 网页或本机 HTML 文件" });
      const { execFileSync } = await import("node:child_process");
      const { mkdtempSync, readFileSync } = await import("node:fs");
      const { join } = await import("node:path");
      const { tmpdir } = await import("node:os");
      const out = join(mkdtempSync(join(tmpdir(), "kumi-check-")), "r.json");
      execFileSync("python3", [new URL("../scripts/check_url.py", import.meta.url).pathname, "--json", out, "--lang", lang, "--", url], { stdio: "ignore", timeout: 300_000 });
      return text(toMarkdown(fromRendered(JSON.parse(readFileSync(out, "utf8")), url)));
    }
    return text({ error: "给 spec、a2ui 或 url 其中一个" });
  },
);

server.registerTool(
  "check_url",
  { description: "Check ANY rendered page (a live URL or a local HTML file, e.g. a site made with Lovable or v0) for WCAG 2.2 AA problems and common AI-made-look signals. Each finding has a selector and a fix. Needs Python + Playwright on the machine running this server.", inputSchema: { url: z.string() } },
  async ({ url }) => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const out = join(mkdtempSync(join(tmpdir(), "kumi-check-")), "r.json");
    // a web page or a local file path only; "--" stops the URL from being read as one of the script's own options
    if (/^-/.test(url) || (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(https?|file):\/\//i.test(url) && !/^[a-z]:[\\/]/i.test(url))) return text({ error: "只检查 http(s) 网页或本机 HTML 文件" });
    execFileSync("python3", [new URL("../scripts/check_url.py", import.meta.url).pathname, "--json", out, "--", url], { stdio: "ignore", timeout: 300_000 });
    return text(JSON.parse(readFileSync(out, "utf8")));
  },
);

server.registerTool(
  "fix_page",
  { description: "Apply every deterministic fix that raises the score (strip emoji/hype, widen blocks, rebalance rows, swap missing fields…). Returns the fixed spec, what changed, and what still needs a model.", inputSchema: { spec: z.any(), data: dataArg, intent: z.string().optional() } },
  async ({ spec, data, intent }) => {
    const ds = (data as any) ?? samples;
    const before = withData(spec as Spec, ds);
    const r = fixAll(before, intent ?? "", taste, ds);
    const after = coach(r.spec, intent ?? "", taste, ds);
    return text({ spec: { ...r.spec, state: { ...r.spec.state, data: undefined } }, applied: r.applied, score: after.score, remaining: after.suggestions.map(({ apply, ...x }) => x) });
  },
);

server.registerTool(
  "brand_palette",
  { description: "Turn 1–6 brand hex colors into a checked 60/30/10 palette (accent darkened until it passes contrast). Returns CSS variables to apply on .k-theme.", inputSchema: { colors: z.array(z.string()).min(1).max(6), name: z.string().optional() } },
  async ({ colors, name }) => {
    const roles = rolesFromColors(colors);
    if (!roles) return text("没有可用的颜色");
    const pal = brandPalette({ ...DEFAULT_TASTE, brand: { ...DEFAULT_TASTE.brand, ...roles, enabled: true, name: name ?? "brand" } } as Taste)!;
    return text(pal);
  },
);

server.registerTool(
  "export_a2ui",
  { description: "Convert a json-render spec into Google A2UI v1.0 messages (createSurface, updateComponents, updateDataModel).", inputSchema: { spec: z.any() } },
  async ({ spec }) => text(toA2UI(spec as Spec)),
);

await server.connect(new StdioServerTransport());
