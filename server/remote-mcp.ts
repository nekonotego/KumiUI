/**
 * Remote MCP endpoint (Streamable HTTP, stateless) at /api/v1/mcp, for AI builders and coding agents that take a
 * custom MCP server: Lovable (chat connectors), Replit Agent, Bolt, Cursor, Claude, ChatGPT…
 * Auth is the same API key as /api/v1 (Authorization: Bearer kumi_…); only tool calls count against the quota.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { briefFor, listPalettes, BRIEF_HEROES, BRIEF_PALETTES, BRIEF_STYLES } from "../src/engine/brief";
import { HERO_LAYOUTS } from "../src/catalog/heroLayouts";
import { toAgentText } from "../src/check/report";

type Gate = (body: any) => Promise<{ status: number; body: any }>;
const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

/** quota(): an error message when today's checks are used up (nothing counted); spend(): count one finished check */
export async function handleMcp(req: Request, o: { gate: Gate; quota: () => Promise<string | null>; spend: () => Promise<void> }): Promise<Response> {
  const server = new McpServer({ name: "kumiui-page-check", version: "1.0.0" });
  const call = async (body: any) => {
    const over = await o.quota();
    if (over) return { err: { ...text(over), isError: true } };
    const r = await o.gate(body);
    if (r.status !== 200) return { err: { ...text(r.body?.error ?? `error ${r.status}`), isError: true } };
    await o.spend();
    return { body: r.body };
  };
  const lang = z.enum(["zh", "en", "ja"]).optional().describe("report language (default zh)");

  // Every tool says what it touches (the ChatGPT and Claude directories require it): none of them changes anything
  // anywhere, they return text. Only check_page reaches outside, for the public page it is asked to look at.
  server.registerTool("check_page", {
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    description: "Check a web page the way a person would use it: WCAG 2.2 AA (axe), a real keyboard walk (Tab, opening menus and dialogs, Esc), phone and tablet widths, data that does not add up, placeholder content and AI-made-look signals. Give a public URL, or the page's HTML. Returns the fix-first list, every finding with where and how to fix, and a request you can act on directly.",
    inputSchema: { url: z.string().url().optional().describe("public http(s) address of the page"), html: z.string().max(2_000_000).optional().describe("the page's HTML, when it is not online yet"), lang },
  }, async ({ url, html, lang: l }) => {
    if (!url && !html) return { ...text("give url or html"), isError: true };
    const r = await call(url ? { url, lang: l } : { content: html, name: "page.html", lang: l });
    if (r.err) return r.err;
    // the agent gets our own words and structural locations only (toAgentText), never the Markdown report: that one
    // quotes the page (button labels, ids, axe's notes), and a page can write instructions there
    return text(toAgentText(r.body.report));
  });

  server.registerTool("fix_html", {
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    description: "Fix what has one right answer in a page's HTML (dialog roles and focus, aria-expanded, keyboard access for mouse-only elements, labels, focus rings, image sizes, overflow on phones…), re-check it, and return the fixed HTML plus what changed and what still needs a person. Never changes a page that has nothing to fix.",
    inputSchema: { html: z.string().max(2_000_000).describe("the page's full HTML"), lang },
  }, async ({ html, lang: l }) => {
    const r = await call({ content: html, name: "page.html", lang: l, fix: true });
    if (r.err) return r.err;
    const f = r.body.fixed;
    if (!f) return text("nothing to fix automatically");
    return text([`Before → after: ${f.before.errors}/${f.before.warns} → ${f.after.errors}/${f.after.warns} (errors/warnings)`, "", "Fixed:", ...f.done.map((d: string) => `- ${d}`),
      ...(f.left?.length ? ["", "Needs a person:", ...f.left.map((x: any) => `- ${x.safe ?? x.id}${x.why ? ` — ${x.why}` : ""}`)] : []), "", "```html", f.content, "```"].join("\n"));
  });

  // no browser, nothing to count: a design brief is free
  server.registerTool("design_brief", {
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    description: `A DESIGN.md for this project: exact colors (60/30/10 and text roles with checked contrast), typefaces, the six allowed font sizes, spacing, radius, style, the interaction rules AI builders usually skip, the AI-look tells to avoid, and how the result is checked. Save it as DESIGN.md in the repo or paste it into the builder's project knowledge, then build pages from it. Palettes: ${BRIEF_PALETTES()}. Styles: ${BRIEF_STYLES()}.`,
    inputSchema: {
      intent: z.string().max(200).optional().describe("what the page or product is, in a few words"),
      kind: z.enum(["tool", "marketing", "content", "commerce"]).optional().describe("tool = dashboards and apps (default)"),
      palette: z.string().max(40).optional().describe("palette id; omit to let the rules choose from the intent"),
      style: z.string().max(40).optional().describe("style preset id; omit to let the rules choose"),
      density: z.enum(["compact", "comfortable"]).optional(),
      product: z.string().max(80).optional(),
      lang: z.enum(["zh", "en"]).optional(),
      hero: z.enum(HERO_LAYOUTS).optional().describe(`first-screen layout for marketing pages (${BRIEF_HEROES()}); omit to let the trade decide`),
    },
  }, async (a) => text(briefFor(a)));

  // free as well: it only reads the palette list
  server.registerTool("list_palettes", {
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    description: "Palettes to choose from before asking for a design brief: the ones for a trade or a request first, then the built-in ones. One line each: id, name, light or dark, the three main colors, trades. Every palette has passed the contrast checks.",
    inputSchema: {
      intent: z.string().max(200).optional().describe("what the page or business is; the trade is read from it"),
      trade: z.string().max(40).optional().describe("a trade id such as cafe, clinic, law, saas, studio"),
      kind: z.enum(["tool", "marketing", "content", "commerce"]).optional(), limit: z.number().int().min(1).max(30).optional(),
    },
  }, async (a) => text(listPalettes(a)));

  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  return transport.handleRequest(req);
}
