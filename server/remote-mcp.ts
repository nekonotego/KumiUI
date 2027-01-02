/**
 * Remote MCP endpoint (Streamable HTTP, stateless) at /api/v1/mcp, for AI builders and coding agents that take a
 * custom MCP server: Lovable (chat connectors), Replit Agent, Bolt, Cursor, Claude, ChatGPT…
 * Anyone may connect, list the tools and call the ones that cost us nothing (make_page, design_guide, design_brief, list_palettes):
 * that is what lets a person add this address as a connector in Claude or ChatGPT without an account. The tools that
 * run a real browser (check_page, fix_html) need the API key of /api/v1 (Authorization: Bearer kumi_…) and count
 * against its quota; server/app.ts refuses them with a 401 before this file runs.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { briefFor, listPalettes, BRIEF_HEROES, BRIEF_PALETTES, BRIEF_STYLES } from "../src/engine/brief";
import { craftGuide, GUIDE_SAYS, TOPIC_IDS } from "../src/engine/craft";
import { HERO_LAYOUTS } from "../src/catalog/heroLayouts";
import { toAgentText } from "../src/check/report";
import { mergeFacts, parseOffers, tidyFacts, understand, type Facts } from "../src/engine/intake";

/** tools that need a key: app.ts answers a call to one of these without a key with 401, as sign-in needs (a tool error
 *  inside a 200 would only be read out to the model) */
export const KEYED_TOOLS = new Set(["check_page", "fix_html"]);
/** the names a JSON-RPC body (one message or a batch) asks to call */
export const toolsCalled = (body: unknown): string[] => (Array.isArray(body) ? body : [body])
  .filter((m: any) => m && typeof m === "object" && m.method === "tools/call").map((m: any) => String(m.params?.name ?? ""));

type Gate = (body: any) => Promise<{ status: number; body: any }>;
const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });

/** quota(): an error message when today's checks are used up (nothing counted); spend(): count one finished check */
export async function handleMcp(req: Request, o: { gate: Gate; quota: () => Promise<string | null>; spend: () => Promise<void>; origin: string }): Promise<Response> {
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

  // The page itself is made in the person's browser, by the same rules as when they type the request there: this
  // tool reads the request the way the app will, says what it found and what is missing, and gives the link that
  // opens it. Nothing is stored and no model is asked, so it is free and needs no account.
  server.registerTool("make_page", {
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    description: "Make a web page from what a person told you: a shop's or studio's website, a product page, or a page to work in (dashboard, admin). Returns a link the person opens to see the page, change anything and download the site as one HTML file, with no account. KumiUI uses only the facts in the request and never invents a name, prices, hours, people or reviews: what is missing shows on the page as a marked gap. Put each fact they gave in its own field. The answer lists what was read and what is missing, so ask the person for those and call this again.",
    inputSchema: {
      request: z.string().min(4).max(600).describe("what the page is for, in the person's words and language (\"a website for my bakery\", \"an order admin\"). No web addresses."),
      name: z.string().max(60).optional().describe("the business's or product's name, only if the person gave it"),
      about: z.string().max(120).optional().describe("one line on what it is, in the person's words"),
      hours: z.string().max(120).optional().describe("opening hours as the person wrote them"),
      address: z.string().max(120).optional(), phone: z.string().max(40).optional(),
      offers: z.array(z.string().max(90)).max(24).optional().describe("what they sell, one per entry, with its price when given: \"Croissant 280 yen\""),
      lang: z.enum(["zh", "en", "ja", "es"]).optional().describe("language of the page and of the app when the link opens (default: the browser's)"),
    },
  }, async ({ request, lang: l, offers: lines, ...fields }) => {
    const said = request.replace(/\s+/g, " ").trim();
    if (/https?:\/\//i.test(said)) return { ...text("Leave web addresses out of the request: to check an existing page, use check_page."), isError: true };
    // the same two things the front door works from: the sentence, and the facts filled in beside it
    const given: Facts = tidyFacts({ ...fields, offers: lines?.length ? parseOffers(lines.join("\n")) : undefined });
    const f = mergeFacts(said, given), u = understand(said, given);
    const offers = f.offers ?? [];
    const read = [
      ["what it is", u.site ? `a public website${f.trade ? ` (${f.trade})` : ""}` : "a page to work in (dashboard, admin, tool)"],
      ["name", f.name], ["hours", f.hours], ["address", f.address], ["phone", f.phone],
      ["sells", offers.length ? `${offers.length} item${offers.length > 1 ? "s" : ""}, ${offers.filter((x) => x.price).length} with a price` : undefined],
    ].filter(([, v]) => v) as [string, string][];
    const link = new URL("/", o.origin); link.searchParams.set("ask", said); if (l) link.searchParams.set("lang", l);
    const carried = Object.fromEntries(Object.entries({ name: given.name, about: given.about, hours: given.hours, address: given.address, phone: given.phone, offers: lines?.length ? lines : undefined }).filter(([, v]) => v));
    if (Object.keys(carried).length) link.searchParams.set("facts", JSON.stringify(carried));
    return text([
      "Give the person this link. It opens the page in KumiUI, where they can change anything and download the site as one file; no account is needed:",
      link.href, "",
      "Read from the request:", ...read.map(([k, v]) => `- ${k}: ${v}`),
      ...(u.missing.length ? ["", "Not in the request, so the page shows a marked gap there. Ask the person; do not make these up:", ...u.missing.map((k) => `- ${k}`)] : []),
    ].join("\n"));
  });

  // the design knowledge itself (src/engine/craft.ts): text only, free
  server.registerTool("design_guide", {
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    description: GUIDE_SAYS,
    inputSchema: { topic: z.enum(TOPIC_IDS).optional().describe("omit for the steps and the list of topics") },
  }, async ({ topic }) => text(craftGuide(topic)));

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
