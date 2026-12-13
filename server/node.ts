/**
 * Local server: API + built frontend on one port, data in ./kumi.db (SQLite).
 *   npm run build && npm run server        → http://localhost:8787
 */
import { existsSync, readFileSync } from "node:fs";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { createApp } from "./app";
import { pageRunner } from "./pages";
import { sqliteStore } from "./store";

if (existsSync(".env")) process.loadEnvFile(".env");
import("../src/custom/node").then((m) => m.loadCustomFromEnv());
const store = await sqliteStore(process.env.KUMI_DB ?? "kumi.db", readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
const root = new Hono<{ Bindings: { incoming: import("node:http").IncomingMessage } }>();
// the client's address, from the socket, in a header only this server sets (sign-in rate limits key on it)
root.use("*", async (c, next) => {
  c.req.raw.headers.delete("x-kumi-client-ip");
  const ip = c.env?.incoming?.socket?.remoteAddress;
  if (ip) c.req.raw.headers.set("x-kumi-client-ip", ip);
  await next();
});
// only this machine by default; KUMI_HOST=0.0.0.0 opens it to the network and then KUMI_ACCESS_TOKEN is required
const hostname = process.env.KUMI_HOST ?? "127.0.0.1";
const local = ["127.0.0.1", "localhost", "::1"].includes(hostname);
if (!local && !process.env.KUMI_ACCESS_TOKEN) console.warn(`注意：服务对网络开放（${hostname}），但没有设置 KUMI_ACCESS_TOKEN，除 /api/status 外的接口都会拒绝。`); // i18n-skip: operator console
root.route("/", createApp({ store, env: { ...process.env, KUMI_LOCAL: local ? "1" : "", KUMI_IP_HEADER: "x-kumi-client-ip" }, pages: pageRunner() }));
root.use("/*", serveStatic({ root: "./dist" }));
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: root.fetch, port, hostname });
console.log(`KumiUI → http://${local ? "localhost" : hostname}:${port}  （${local ? "只限本机" : "对网络开放，需要访问口令"}）   数据库：${process.env.KUMI_DB ?? "kumi.db"}   模型：${process.env.ANTHROPIC_API_KEY || process.env.KUMI_PRESET ? "已配置" : "未配置（只有规则功能）"}`); // i18n-skip: operator console
