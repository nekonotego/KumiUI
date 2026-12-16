/**
 * Access guard: who may call the workspace API (everything except /api/status and the paid /api/v1 routes).
 *   npx tsx scripts/test/security.test.mts
 */
import { readFileSync } from "node:fs";
import { createApp } from "../../server/app";
import { sqliteStore } from "../../server/store";

const schema = readFileSync(new URL("../../server/schema.sql", import.meta.url), "utf8");
let failed = 0;
const ok = (cond: boolean, label: string) => { console.log(`${cond ? "✓" : "✗"} ${label}`); if (!cond) failed++; };

async function make(env: Record<string, string>) {
  const app = createApp({ store: await sqliteStore(":memory:", schema), env });
  return (path: string, init: RequestInit & { host?: string } = {}) => {
    const headers = new Headers(init.headers);
    headers.set("host", init.host ?? "localhost:8787");
    return app.fetch(new Request(`http://${init.host ?? "localhost:8787"}${path}`, { ...init, headers }));
  };
}
const judgment = { method: "POST", body: JSON.stringify({ intent: "x", candidate: "a", decision: "reject", reasons: ["x"], spec: { root: "a", elements: {} } }), headers: { "content-type": "application/json" } };

// 1. local mode (bound to loopback, no token): open to this machine only
{
  const call = await make({ KUMI_LOCAL: "1" });
  ok((await call("/api/projects")).status === 200, "本机模式：本机打开的页面可以读项目");
  ok((await call("/api/projects", { host: "evil.example:8787" })).status === 403, "本机模式：域名被指到本机（DNS rebinding）时拒绝");
  ok((await call("/api/judgments", { ...judgment, headers: { ...judgment.headers, origin: "https://evil.example" } })).status === 403, "本机模式：别的网站跨站写人工判断时拒绝");
  ok((await call("/api/judgments", { ...judgment, headers: { ...judgment.headers, origin: "null" } })).status === 403, "本机模式：来源为 null（本地文件、沙盒）时拒绝");
  const wrote = await call("/api/judgments", { ...judgment, headers: { ...judgment.headers, origin: "http://localhost:8787" } });
  const saved = wrote.status === 200 ? ((await wrote.json()) as { id?: number }).id : undefined;
  const listed = (await (await call("/api/judgments")).json()) as { id: number; intent: string }[];
  ok(wrote.status === 200 && typeof saved === "number" && listed.some((r) => r.id === saved && r.intent === "x"), "本机模式：同源页面写人工判断成功，并且读得回来");
  ok((await call("/api/judgments", { method: "POST", body: JSON.stringify({ intent: "x", decision: "reject" }), headers: { "content-type": "application/json", origin: "http://localhost:8787" } })).status === 400, "本机模式：缺字段的人工判断返回 400，不是数据库报错");
}

// 2. reachable from the network (LAN bind / Workers) with no token configured: refuse, except status
{
  const call = await make({});
  ok((await call("/api/projects")).status === 403, "对外开放且没设口令：读项目被拒绝");
  ok((await call("/api/projects/abc", { method: "DELETE" })).status === 403, "对外开放且没设口令：删项目被拒绝");
  ok((await call("/api/connectors")).status === 403, "对外开放且没设口令：读数据源被拒绝");
  ok((await call("/api/evaluate", { method: "POST", body: "{}" })).status === 403, "对外开放且没设口令：调用模型评审被拒绝");
  ok((await call("/api/gate/check", { method: "POST", body: JSON.stringify({ content: "<html><body><p>x</p></body></html>" }) })).status === 403, "对外开放且没设口令：上传页面检查被拒绝");
  ok((await call("/api/status")).status === 200, "健康检查 /api/status 始终可用");
}

// 3. token configured: required everywhere (also on this machine)
{
  const call = await make({ KUMI_ACCESS_TOKEN: "s3cret-token", KUMI_LOCAL: "1" });
  ok((await call("/api/projects")).status === 401, "设了口令：不带口令被拒绝");
  ok((await call("/api/projects", { headers: { "x-kumi-token": "wrong" } })).status === 401, "设了口令：口令错误被拒绝");
  ok((await call("/api/gate/check", { method: "POST", body: "{}" })).status === 401, "设了口令：上传页面检查不带口令被拒绝");
  ok((await call("/api/projects", { headers: { "x-kumi-token": "s3cret-token" } })).status === 200, "设了口令：口令正确可以访问");
  ok((await call("/api/projects", { headers: { authorization: "Bearer s3cret-token" } })).status === 200, "设了口令：也接受 Authorization: Bearer");
}

// 4. the paid API keeps its own keys
{
  const call = await make({ KUMI_API_KEYS: "k1:free" });
  ok((await call("/api/v1/check", { method: "POST", body: "{}" })).status === 401, "付费接口：没有 API key 被拒绝");
}

// 5. the list of routes, not a hand-written list of examples: a route added outside the guard fails this
{
  const app = createApp({ store: await sqliteStore(":memory:", schema), env: {} });   // reachable from the network, no token
  const outside: string[] = [];
  const routes = ((app as any).routes ?? []) as { method: string; path: string }[];
  ok(routes.length > 20, `路由表读到了 ${routes.length} 条（空表会让下面这项白白通过）`);
  for (const r of routes) {
    if (r.path.endsWith("*")) continue;                                   // the guard itself and other middleware
    const path = r.path.replace(/:[^/]+/g, "x");
    // /api/status is the health check; /api/v1/* carries its own API keys (checked above)
    if (path === "/api/status" || path.startsWith("/api/v1/")) continue;
    const method = r.method === "ALL" ? "GET" : r.method;
    const res = await app.fetch(new Request(`http://kumi.example${path}`, { method, headers: { host: "kumi.example" } }));
    if (res.status !== 401 && res.status !== 403) outside.push(`${method} ${path} → ${res.status}`);
  }
  ok(outside.length === 0, `每个 /api 路由都在访问守卫之内${outside.length ? "，这些不是：" + outside.join(", ") : ""}`);
}

if (failed) { console.log(`\n${failed} 项失败`); process.exit(1); }
console.log("\n访问控制测试全部通过");
