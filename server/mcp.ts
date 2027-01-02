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
import { briefFor, listPalettes, BRIEF_HEROES, BRIEF_PALETTES, BRIEF_STYLES } from "../src/engine/brief";
import { craftGuide, GUIDE_SAYS, TOPIC_IDS } from "../src/engine/craft";
import { HERO_LAYOUTS } from "../src/catalog/heroLayouts";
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

import { loopbackHostname } from "../src/check/page/addr";
import { explain, findTerms, TERMS, findComplaints } from "../src/engine/vocab";

const server = new McpServer({ name: "kumiui", version: "0.4.0" });

/**
 * A URL is somebody else's page, as in the CLI: the browser goes through the outbound gate and private addresses
 * are refused, except this machine itself (localhost, 127.x, ::1: a dev server). KUMI_ALLOW_LOCAL=1 in the MCP server's environment (set by the person, not the agent) lifts that for
 * a machine on the LAN. Local HTML files are checked as files.
 */
async function checkRendered(url: string, lang: "zh" | "en" | "ja") {
  const { checkPage, launch } = await import("../src/check/page/node");
  const target = url.replace(/^file:\/\//i, "");
  const isUrl = /^https?:\/\//i.test(target), guard = isUrl && process.env.KUMI_ALLOW_LOCAL !== "1";
  // a dev server on this machine (localhost, 127.x, ::1) is the usual thing to check from an editor: allowed, through
  // the same gate, which still refuses the LAN, cloud metadata and every other private range
  const own = guard && (() => { try { return loopbackHostname(new URL(target).hostname); } catch { return false; } })();
  const browser = await launch({ egress: guard, loopback: own });
  try { return await checkPage(target, { browser, lang, publicOnly: guard && !own }); }
  finally { await browser.close().catch(() => {}); }
}

server.registerTool(
  "list_components",
  { description: "List KumiUI components with what each is for, what to avoid, and minimum width on the 12-column grid. Showcase components (decorative motion that rarely carries information) are left out unless include_showcase is true.", inputSchema: { group: z.string().optional(), include_showcase: z.boolean().optional() } },
  async ({ group, include_showcase }) =>
    text(
      Object.entries(defs)
        .filter(([, d]) => (!group || d.meta.group === group) && (include_showcase || d.meta.tier !== "showcase"))
        .map(([name, d]) => ({ name, group: d.meta.group, title: ZH[name]?.title, useWhen: ZH[name]?.use ?? d.meta.useWhen, avoidWhen: ZH[name]?.avoid ?? d.meta.avoidWhen, minSpan: d.meta.span?.min, needsData: !!d.meta.needsData, ...(d.meta.tier === "showcase" ? { tier: "showcase" } : {}) })),
    ),
);

server.registerTool(
  "explain_term",
  { description: "What a design term or a complaint means in KumiUI (\"太土\", \"looks AI-made\" → the changes, settings and checks it asks for; \"bento grid\", \"bottom sheet\", \"magnetic button\", \"undo\"): the component to use, the style setting, or why it is left out. Pass a term, or a sentence that mentions terms. With no term, lists every known term by area.", inputSchema: { term: z.string().optional() } }, // i18n-skip
  async ({ term }) => {
    if (!term?.trim()) return text(Object.entries(TERMS.reduce<Record<string, string[]>>((o, x) => ((o[x.area] ??= []).push(x.en), o), {})).map(([area, names]) => ({ area, terms: names })));
    // a complaint ("太土", "looks AI-made") is answered with what it asks for in practice, before any term
    const said = findComplaints(term).map((c) => ({ complaint: c.en, zh: c.zh, changes: c.changes, settings: c.settings, checks: c.checks }));
    const hits = findTerms(term);
    if (said.length) return text({ complaints: said, ...(hits.length ? { terms: hits.slice(0, 6).map((x) => ({ term: x.en, answer: explain(x) })) } : {}) });
    return text(hits.length ? hits.slice(0, 12).map((x) => ({ term: x.en, zh: x.zh, kind: x.how.kind, ...(x.how.kind === "use" ? { components: x.how.components } : {}), answer: explain(x) })) : { unknown: true, hint: "No known term in that text. Call explain_term with no argument for the list, or list_components to browse." });
  },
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
    inputSchema: {
      intent: z.string(), data: dataArg, product: z.string().optional(),
      hero: z.enum(HERO_LAYOUTS).optional().describe("first-screen layout for a marketing page; omit to let the trade (and the pictures, when given) decide"),
      images: z.array(z.object({ src: z.string().max(2000), alt: z.string().min(1).max(200) })).max(3).optional().describe("the person's own pictures for the first screen: an address and a description each. A picture layout is only chosen when these are given; never pass stock or generated images."),
    },
  },
  async ({ intent, data, product, hero, images }) => {
    const ds = (data as any) ?? samples;
    const r = compose(intent, ds, { product, hero, images });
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
    const { checkSpec, checkA2UI, fromRendered, toMarkdown, toAgentText } = await import("../src/check/report");
    if (spec) return text(toMarkdown(checkSpec(spec, { intent, name: "spec", lang })));
    if (a2ui) return text(toMarkdown(checkA2UI(a2ui as any, { intent, name: "a2ui", lang })));
    if (url) {
      if (/^-/.test(url) || (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(https?|file):\/\//i.test(url) && !/^[a-z]:[\\/]/i.test(url))) return text({ error: "只检查 http(s) 网页或本机 HTML 文件" }); // i18n-skip: read by the calling model
      // a rendered page answers in our own words only: its text, ids and attribute values could carry instructions
      return text(toAgentText(fromRendered(await checkRendered(url, lang), url)));
    }
    return text({ error: "给 spec、a2ui 或 url 其中一个" }); // i18n-skip: read by the calling model
  },
);

server.registerTool(
  "check_url",
  { description: "Check ANY rendered page (a live URL or a local HTML file, e.g. a site made with Lovable or v0) for WCAG 2.2 AA problems and common AI-made-look signals. Each finding has a selector and a fix. Needs Chrome on the machine running this server (or `npx playwright-core install chromium`). Pages on this machine (localhost, 127.0.0.1) are allowed; other private addresses are refused unless the server runs with KUMI_ALLOW_LOCAL=1.", inputSchema: { url: z.string(), lang: z.enum(["zh", "en", "ja"]).optional() } },
  async ({ url, lang = "en" }) => {
    if (/^-/.test(url) || (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^(https?|file):\/\//i.test(url) && !/^[a-z]:[\\/]/i.test(url))) return text({ error: "只检查 http(s) 网页或本机 HTML 文件" }); // i18n-skip: read by the calling model
    const { fromRendered, toAgentText } = await import("../src/check/report");
    return text(toAgentText(fromRendered(await checkRendered(url, lang), url)));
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
    if (!roles) return text("没有可用的颜色"); // i18n-skip: read by the calling model
    const pal = brandPalette({ ...DEFAULT_TASTE, brand: { ...DEFAULT_TASTE.brand, ...roles, enabled: true, name: name ?? "brand" } } as Taste)!;
    return text(pal);
  },
);

server.registerTool(
  "export_a2ui",
  { description: "Convert a json-render spec into Google A2UI v1.0 messages (createSurface, updateComponents, updateDataModel).", inputSchema: { spec: z.any() } },
  async ({ spec }) => text(toA2UI(spec as Spec)),
);

server.registerTool(
  "design_guide",
  { description: GUIDE_SAYS, inputSchema: { topic: z.enum(TOPIC_IDS).optional().describe("omit for the steps and the list of topics") } },
  async ({ topic }) => text(craftGuide(topic)),
);

server.registerTool(
  "design_brief",
  {
    description: `A DESIGN.md for this project (exact colors with checked contrast, typefaces and their npm packages, the six font sizes, spacing, radius, style, motion numbers, the first-screen layout, components the request names, interaction rules, AI-look tells to avoid, how it is checked, and other palettes, styles and layouts the person can swap in). A request that names a trade (café, clinic, law firm, SaaS…) gets a palette for that trade. Save it at the repo root and build from it. Palettes: ${BRIEF_PALETTES()}. Styles: ${BRIEF_STYLES()}. First-screen layouts: ${BRIEF_HEROES()}.`,
    inputSchema: {
      intent: z.string().max(200).optional(), kind: z.enum(["tool", "marketing", "content", "commerce"]).optional(),
      palette: z.string().max(40).optional(), style: z.string().max(40).optional(), density: z.enum(["compact", "comfortable"]).optional(),
      product: z.string().max(80).optional(), lang: z.enum(["zh", "en"]).optional(), hero: z.enum(HERO_LAYOUTS).optional(),
    },
  },
  async (a) => text(briefFor(a)),
);

server.registerTool(
  "list_palettes",
  {
    description: "Palettes to choose from before asking for a design brief: the ones for a trade or a request first, then the built-in ones. One line each: id, name, light or dark, the three main colors, trades. Every palette has passed the contrast checks.",
    inputSchema: {
      intent: z.string().max(200).optional().describe("what the page or business is; the trade is read from it"),
      trade: z.string().max(40).optional().describe("a trade id such as cafe, clinic, law, saas, studio"),
      kind: z.enum(["tool", "marketing", "content", "commerce"]).optional(), limit: z.number().int().min(1).max(30).optional(),
    },
  },
  async (a) => text(listPalettes(a)),
);

await server.connect(new StdioServerTransport());
