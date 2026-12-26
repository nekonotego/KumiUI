import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { kumiLive } from "./vite.live.ts";

/**
 * `npm run dev` mounts the real backend (server/app.ts, Hono) at /api, with data in ./kumi.db.
 * Same code as `npm run server` (Node) and `npm run deploy` (Cloudflare Workers + D1).
 * Model keys come from .env and stay on the server.
 */
/** Font packages list a .woff twin beside every .woff2. Only the .woff2 is kept, which halves the files a build carries. */
function woff2Only(): Plugin {
  return { name: "kumi-woff2-only", enforce: "pre", transform(code, id) { return /@fontsource(-variable)?[\\/].*\.css/.test(id) ? code.replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, "") : null; } };
}

function kumiBackend(): Plugin {
  return {
    name: "kumi-backend",
    configureServer(server) {
      const env = { ...process.env, ...loadEnv(server.config.mode, process.cwd(), "") };
      let handler: ((req: any, res: any) => void) | null = null;
      const getHandler = async () => {
        if (handler) return handler;
        const { getRequestListener } = await import("@hono/node-server");
        const { createApp } = await server.ssrLoadModule("/server/app.ts");
        const { sqliteStore } = await server.ssrLoadModule("/server/store.ts");
        const store = await sqliteStore(env.KUMI_DB ?? "kumi.db", readFileSync("server/schema.sql", "utf8"));
        handler = getRequestListener(createApp({ store, env }).fetch);
        return handler;
      };
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/")) return next();
        try {
          (await getHandler())(req, res);
        } catch (e) {
          res.statusCode = 500;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: (e as Error).message }));
        }
      });
    },
  };
}

/**
 * KUMI_COMPONENTS=./path/to/your-ds (in .env) → the customer's components are bundled as `virtual:kumi-custom`.
 * Their folder must contain kumi.components.json (npm run index-components -- <folder>).
 */
function kumiCustom(): Plugin {
  const ID = "\0virtual:kumi-custom";
  let dir = "";
  return {
    name: "kumi-custom",
    configResolved(c) {
      const env = { ...process.env, ...loadEnv(c.mode, process.cwd(), "") };
      dir = env.KUMI_COMPONENTS ? resolve(env.KUMI_COMPONENTS) : "";
    },
    resolveId: (id) => (id === "virtual:kumi-custom" ? ID : null),
    load(id) {
      if (id !== ID) return null;
      if (!dir || !existsSync(resolve(dir, "kumi.components.json"))) return "export const manifest = null; export const impls = {}; export const label = '';";
      const label = /acme-ds$/.test(dir) ? "你的组件（示例：Acme 设计系统）" : "你的组件";
      return `import manifest from ${JSON.stringify(resolve(dir, "kumi.components.json"))};\nimport * as impls from ${JSON.stringify(resolve(dir, "index"))};\nexport { manifest, impls };\nexport const label = ${JSON.stringify(label)};`;
    },
  };
}

/** index.html names the share picture by its full address (link previews do not resolve a relative one). The site's own
 *  address comes from KUMI_PUBLIC_ORIGIN at build time; without it the picture is named from the site's root. */
function shareAddress() {
  return { name: "kumi-share-address", transformIndexHtml: (html: string) => html.replaceAll("__KUMI_ORIGIN__", (process.env.KUMI_PUBLIC_ORIGIN ?? "").trim().replace(/\/$/, "")) };
}

export default defineConfig({
  plugins: [woff2Only(), react(), tailwindcss(), kumiBackend(), kumiCustom(), kumiLive(), shareAddress()],
  base: "./",
  // the preview build is opened where no server can be reached (a request from it is refused, not answered)
  define: { __KUMI_ALONE__: JSON.stringify(process.env.KUMI_INLINE_CJK === "1") },
  // KUMI_INLINE_CJK=1 (preview builds only, into dist-preview): the Chinese and Japanese display faces come as about a
  // hundred small files a family; a host that takes files one by one gets each family inside its stylesheet instead.
  // A normal build keeps the small files, so a visitor downloads only the characters the page uses.
  ...(process.env.KUMI_INLINE_CJK === "1" ? { build: { outDir: "dist-preview", assetsInlineLimit: (file: string) => (/(noto-serif-sc|noto-sans-sc|noto-sans-jp|shippori-mincho|dela-gothic-one|zcool-|zen-maru-gothic)[^/]*\.woff2$/.test(file) ? true : undefined) } } : {}),
});
