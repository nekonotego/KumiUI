/**
 * Cloudflare Workers entry: API on /api/*, the built frontend from the [assets] binding, data in D1.
 *   npx wrangler d1 create kumiui            → put the id into wrangler.toml
 *   npx wrangler d1 execute kumiui --file server/schema.sql --remote
 *   npx wrangler secret put ANTHROPIC_API_KEY
 *   npx wrangler secret put KUMI_ACCESS_TOKEN     → required: without it every API call except /api/status is refused
 *   Page checks (the “检查页面” view) use Browser Run: the `browser` binding in wrangler.toml, nothing else to set up.
 *   It needs the Workers Paid plan for real use (Free: 10 browser minutes a day, about ten checks).
 *   Accounts (docs/接入.md): npx wrangler secret put BETTER_AUTH_SECRET, then set KUMI_ACCOUNTS=1 and KUMI_PUBLIC_ORIGIN
 *   npm run build && npm run deploy
 */
import { createApp } from "./app";
import { d1Store } from "./store";
import { workerPageRunner } from "./worker-pages";

export default {
  async fetch(req: Request, env: Record<string, any>) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return createApp({ store: d1Store(env.DB), env, pages: env.BROWSER ? workerPageRunner(env.BROWSER) : undefined }).fetch(req);
    // Discovery documents (OAuth for the MCP endpoint, and whatever else lives under /.well-known) are looked up by
    // programs. There are none yet, and the app's page with a 200 is the wrong answer for a missing one.
    if (url.pathname.startsWith("/.well-known/")) return new Response("Not found\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
    return env.ASSETS.fetch(req);
  },
};
