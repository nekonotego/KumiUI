// @ts-nocheck — run with: npx tsx scripts/test/sources.test.mts
import { createServer } from "node:http";
import { pullSource, parseCsv, openapiGets, notionValue, resolve } from "../../server/sources.ts";
import { mapStripeSubs } from "../../server/connectors.ts";
const srv = createServer((req, res) => {
  const u = new URL(req.url!, "http://x");
  if (req.headers.authorization !== "Bearer s3cret" && u.pathname !== "/sheet.csv") { res.statusCode = 401; return res.end("{}"); }
  res.setHeader("content-type", "application/json");
  if (u.pathname === "/orders") { const p = +(u.searchParams.get("page") ?? 1); return res.end(JSON.stringify({ data: { items: [{ id: p, total: 10 * p, customer: { city: "东京" }, tags: ["a", "b"] }] }, next: p < 3 ? p + 1 : null })); }
  if (u.pathname === "/gql") return res.end(JSON.stringify({ data: { shop: { orders: [{ id: 1, amount: 5 }] } } }));
  if (u.pathname === "/openapi.json") return res.end(JSON.stringify({ servers: [{ url: "http://127.0.0.1:7788" }], paths: { "/orders": { get: { operationId: "listOrders" } }, "/orders/{id}": { get: {} }, "/x": { post: {} } } }));
  if (u.pathname === "/sheet.csv") { res.setHeader("content-type", "text/csv"); return res.end('门店,销售额,备注\r\n新宿,"1,200",ok\n涩谷,900,"说""好"""\n'); }
  res.statusCode = 404; res.end("{}");
}).listen(7788);
const env = { TOK: "s3cret" };
const H = { authorization: "Bearer ${env:TOK}" };
const out: any = {};
out.rest = await pullSource({ id: "o", kind: "rest", url: "http://127.0.0.1:7788/orders?page=1", headers: H, path: "data.items", paginate: { param: "page", next: "next", max: 5 } }, env);
out.gql = await pullSource({ id: "g", kind: "graphql", url: "http://127.0.0.1:7788/gql", headers: H, query: "{shop{orders{id amount}}}", path: "shop.orders" }, env);
out.oa = await pullSource({ id: "a", kind: "openapi", url: "http://127.0.0.1:7788/openapi.json", headers: H }, env);
out.csv = await pullSource({ id: "c", kind: "csv_url", url: "http://127.0.0.1:7788/sheet.csv" }, env);
try { resolve({ h: "${env:NOPE}" }, env); } catch (e: any) { out.missing = e.message; }
try { await pullSource({ id: "o", kind: "rest", url: "http://127.0.0.1:7788/orders", headers: { authorization: "Bearer bad" } }, env); } catch (e: any) { out.unauth = e.message.slice(0, 30); }
out.notion = [notionValue({ type: "title", title: [{ plain_text: "茶" }] }), notionValue({ type: "status", status: { name: "进行中" } }), notionValue({ type: "checkbox", checkbox: true })];
out.stripe = mapStripeSubs([{ id: "sub_1", customer: "cus_1", status: "active", start_date: 1764547200, items: { data: [{ quantity: 2, price: { unit_amount: 12000, recurring: { interval: "year" }, nickname: "Pro 年付" } }] } }]);
console.log(JSON.stringify(out, null, 1)); srv.close();
import { normalizeRows } from "../../server/sources.ts";
console.log("normalize:", JSON.stringify(normalizeRows([{ amount: "12.50", zip: "01234", no: "#1001", id: "7" }, { amount: "3", zip: "10001", no: "#1002", id: "8" }])));
