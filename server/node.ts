/**
 * Local server: API + built frontend on one port, data in ./kumi.db (SQLite).
 *   npm run build && npm run server        → http://localhost:8787
 */
import { existsSync, readFileSync } from "node:fs";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { createApp } from "./app";
import { sqliteStore } from "./store";

if (existsSync(".env")) process.loadEnvFile(".env");
import("../src/custom/node").then((m) => m.loadCustomFromEnv());
const store = await sqliteStore(process.env.KUMI_DB ?? "kumi.db", readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
const root = new Hono();
root.route("/", createApp({ store, env: process.env }));
root.use("/*", serveStatic({ root: "./dist" }));
const port = Number(process.env.PORT ?? 8787);
serve({ fetch: root.fetch, port });
console.log(`KumiUI → http://localhost:${port}   数据库：${process.env.KUMI_DB ?? "kumi.db"}   模型：${process.env.ANTHROPIC_API_KEY || process.env.KUMI_PRESET ? "已配置" : "未配置（只有规则功能）"}`);
