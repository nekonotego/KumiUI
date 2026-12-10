/**
 * Cloudflare Workers entry: API on /api/*, the built frontend from the [assets] binding, data in D1.
 *   npx wrangler d1 create kumiui            → put the id into wrangler.toml
 *   npx wrangler d1 execute kumiui --file server/schema.sql --remote
 *   npx wrangler secret put ANTHROPIC_API_KEY
 *   npx wrangler secret put KUMI_ACCESS_TOKEN     → required: without it every API call except /api/status is refused
 *   npm run build && npm run deploy
 */
import { createApp } from "./app";
import { d1Store } from "./store";

export default {
  async fetch(req: Request, env: Record<string, any>) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) return createApp({ store: d1Store(env.DB), env }).fetch(req);
    return env.ASSETS.fetch(req);
  },
};
