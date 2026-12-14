/**
 * Demo mode: when there is no backend (static build, published demo), the same API runs
 * inside the browser with the offline mock model. Every AI path still works — just not with real Claude.
 */
import { generate } from "../engine/pipeline";
import { editBlock, critique } from "../engine/ai";
import { mockModel } from "../engine/providers";
import { samples } from "../data/samples";
import { trIn } from "../i18n/ui";
const tr = trIn("data");

export const DEMO_MODEL = tr("浏览器内演示模型（mock）");

/* projects in localStorage (demo only: one browser, may be unavailable) */
type LP = { id: string; name: string; intent: string; palette: string | null; created_at: string; updated_at: string; versions: { id: number; spec: unknown; note: string; author: string; created_at: string }[] };
const KEY = "kumi.demo.projects";
const read = (): LP[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
};
const write = (v: LP[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* storage unavailable: the demo still works for this session */
  }
};
const now = () => new Date().toISOString();

function projects(path: string, body: any, method: string): any {
  const all = read();
  const m = path.match(/^\/api\/projects(?:\/([^/]+))?(\/versions)?$/);
  const vm = path.match(/^\/api\/versions\/(\d+)$/);
  if (vm) {
    for (const p of all) {
      const v = p.versions.find((x) => x.id === Number(vm[1]));
      if (v) return { ...v, project_id: p.id };
    }
    throw new Error(tr("没有这个版本"));
  }
  if (!m) return undefined;
  const [, id, versions] = m;
  if (!id && method === "GET") return all.map(({ versions: v, ...p }) => ({ ...p, versions: v.length })).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  if (!id && method === "POST") {
    const p: LP = { id: Math.random().toString(36).slice(2, 10), name: body.name || body.intent || tr("未命名页面"), intent: body.intent ?? "", palette: body.palette ?? null, created_at: now(), updated_at: now(), versions: [] };
    if (body.spec) p.versions.push({ id: Date.now(), spec: body.spec, note: body.note ?? tr("第一版"), author: "human", created_at: now() });
    write([...all, p]);
    return { id: p.id, version: p.versions[0]?.id ?? 0 };
  }
  const p = all.find((x) => x.id === id);
  if (!p) throw new Error(tr("没有这个项目"));
  if (versions && method === "GET") return [...p.versions].reverse().map(({ spec: _s, ...v }) => ({ ...v, project_id: p.id }));
  if (versions && method === "POST") {
    const v = { id: Date.now(), spec: body.spec, note: body.note ?? "", author: body.author ?? "human", created_at: now() };
    p.versions.push(v);
    p.updated_at = now();
    write(all);
    return { id: v.id, check: null };
  }
  if (method === "GET") return { ...p, latest: p.versions.at(-1) ?? null, versions: p.versions.length };
  if (method === "PATCH") {
    Object.assign(p, body, { updated_at: now() });
    write(all);
    return { ok: true };
  }
  if (method === "DELETE") {
    write(all.filter((x) => x.id !== id));
    return { ok: true };
  }
}

export async function localApi(path: string, body: any, method = "POST"): Promise<any> {
  await new Promise((r) => setTimeout(r, 250)); // feel like a request
  const pr = projects(path, body, method);
  if (pr !== undefined) return pr;
  switch (path) {
    case "/api/status":
      return { model: DEMO_MODEL, ready: true, demo: true, storage: false };
    case "/api/connectors":
      return [
        { id: "shopify", name: "Shopify", for: tr("电商：订单、商品、库存"), env: ["SHOPIFY_STORE", "SHOPIFY_ADMIN_TOKEN"], configured: false, planned: false },
        { id: "postgres", name: tr("Postgres（Neon / Supabase）"), for: tr("任何业务数据库：只读读取指定的表"), env: ["DATABASE_URL"], configured: false, planned: false },
        { id: "stripe", name: "Stripe", for: tr("订阅：MRR、新订阅、流失（只读 key 即可）"), env: ["STRIPE_SECRET_KEY"], configured: false, planned: false },
        { id: "generic", name: tr("其他任何后端"), for: tr("REST / GraphQL / OpenAPI / MySQL / Supabase / Firebase / Airtable / Notion / 已发布的表格"), env: ["kumi.sources.json"], configured: false, planned: false, generic: true },
      ];
    case "/api/taste":
      return method === "GET" ? null : body;
    case "/api/feedback":
      return null;
    case "/api/evaluate": {
      const { judgeLocal } = await import("../engine/judge");
      return { ...judgeLocal(body.spec, body.intent ?? ""), by: "rules", model: null };
    }
    case "/api/judgments":
      return method === "GET" ? [] : { id: 0 };
    case "/api/generate": {
      const r = await generate(body.intent ?? "", samples, { callModel: mockModel, forceLLM: body.forceLLM, taste: body.taste, base: body.base });
      return { spec: { ...r.spec, state: { ...r.spec.state, data: undefined } }, path: r.path, log: r.log, model: DEMO_MODEL };
    }
    case "/api/edit-block":
      return { ...(await editBlock(body.spec, body.key, body.instruction, mockModel, { datasets: samples, taste: body.taste })), model: DEMO_MODEL };
    case "/api/critique":
      return { ...(await critique(body.spec, body.image, mockModel, { intent: body.intent, taste: body.taste })), model: DEMO_MODEL };
    default:
      throw new Error(tr("演示模式不支持 {path}", { path }));
  }
}
