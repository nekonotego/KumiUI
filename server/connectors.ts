/**
 * Connectors: pull the customer's real data from the systems they already use.
 * Runs on the server only; credentials come from env (.env locally, secrets on Cloudflare) and never reach the browser.
 *
 * Each connector maps the source's schema to KumiUI datasets with stable field names and the status words the
 * metric library (src/engine/metrics.ts) understands — that mapping is where "销售额 excludes refunds" becomes true
 * for real data, and it is the part that takes domain work to get right.
 *
 *   shopify   orders (+ status mapped from financial/fulfillment status), products with inventory
 *   postgres  any Postgres: Neon, Supabase, RDS… read-only, row-limited
 *   stripe    subscriptions → monthly-normalised MRR, status words the saas.* metrics read
 *   + any other backend through server/sources.ts (REST, GraphQL, OpenAPI, MySQL, Airtable, Notion, CSV URL)
 */
import type { Row } from "../src/engine/infer";
import { tr } from "./msg";

type Env = Record<string, string | undefined>;
export interface Connector {
  id: string;
  name: string;
  for: string;
  env: string[];
  configured(env: Env): boolean;
  pull(env: Env): Promise<Record<string, Row[]>>;
  planned?: boolean;
}

/* ───────── Shopify (Admin GraphQL) ───────── */
const ORDERS_Q = `query($cursor: String) {
  orders(first: 250, after: $cursor, sortKey: CREATED_AT, reverse: true) {
    pageInfo { hasNextPage endCursor }
    nodes {
      name createdAt sourceName displayFinancialStatus displayFulfillmentStatus cancelledAt
      totalPriceSet { shopMoney { amount } }
      totalRefundedSet { shopMoney { amount } }
      customer { displayName }
      shippingAddress { city }
      lineItems(first: 1) { nodes { title product { productType } } }
    }
  }
}`;
const PRODUCTS_Q = `query { products(first: 250) { nodes { title productType totalInventory variants(first: 1) { nodes { price sku } } } } }`;

/** Shopify statuses → the words the metric library treats as paid / unpaid / refunded / cancelled */
// i18n-skip-start: status, channel and category words are data the metric library matches; they stay as they are
export function shopifyStatus(fin: string, ful: string | null, cancelled: string | null): string {
  if (cancelled) return "已取消";
  if (/REFUNDED/.test(fin)) return fin === "PARTIALLY_REFUNDED" ? "部分退款" : "已退款";
  if (/PENDING|AUTHORIZED|EXPIRED/.test(fin)) return "待付款";
  if (fin === "VOIDED") return "已取消";
  return ful === "FULFILLED" ? "已完成" : ful === "PARTIALLY_FULFILLED" || ful === "IN_PROGRESS" ? "已发货" : "待发货";
}

/** sourceName is "web" / "pos" / "shopify_draft_order" / an app's numeric id / a sales channel handle. */
export function shopifyChannel(src?: string | null): string {
  if (!src) return "其他";
  if (src === "web") return "官网";
  if (src === "pos") return "门店";
  if (src === "shopify_draft_order") return "草稿订单";
  if (/^\d+$/.test(src)) return "应用创建"; // orders created by an installed app carry its numeric id
  return src;
}

export function mapShopifyOrders(nodes: any[]): Row[] {
  return nodes.map((o) => {
    const total = Number(o.totalPriceSet?.shopMoney?.amount ?? 0);
    const refunded = Number(o.totalRefundedSet?.shopMoney?.amount ?? 0);
    return {
      order_id: o.name,
      time: String(o.createdAt).slice(0, 16),
      channel: shopifyChannel(o.sourceName),
      product: o.lineItems?.nodes?.[0]?.title ?? "",
      category: o.lineItems?.nodes?.[0]?.product?.productType || "未分类",
      customer: o.customer?.displayName ?? "访客",
      city: o.shippingAddress?.city ?? "",
      amount: Math.round((total - refunded) * 100) / 100, // net of refunds: partially refunded orders count what was kept
      status: shopifyStatus(o.displayFinancialStatus ?? "", o.displayFulfillmentStatus ?? null, o.cancelledAt ?? null),
    };
  });
}
// i18n-skip-end

async function shopifyQuery(env: Env, query: string, variables: Record<string, unknown> = {}) {
  const r = await fetch(`https://${env.SHOPIFY_STORE}/admin/api/2025-10/graphql.json`, {
    method: "POST",
    headers: { "content-type": "application/json", "X-Shopify-Access-Token": env.SHOPIFY_ADMIN_TOKEN! },
    body: JSON.stringify({ query, variables }),
  });
  const j: any = await r.json();
  if (!r.ok || j.errors) throw new Error(`Shopify: ${JSON.stringify(j.errors ?? r.status).slice(0, 200)}`);
  return j.data;
}

const shopify: Connector = {
  id: "shopify",
  name: "Shopify",
  for: tr("电商：订单、商品、库存"),
  env: ["SHOPIFY_STORE", "SHOPIFY_ADMIN_TOKEN"],
  configured: (e) => !!(e.SHOPIFY_STORE && e.SHOPIFY_ADMIN_TOKEN),
  async pull(env) {
    const nodes: any[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 8; page++) {
      const d: any = await shopifyQuery(env, ORDERS_Q, { cursor });
      nodes.push(...d.orders.nodes);
      if (!d.orders.pageInfo.hasNextPage) break;
      cursor = d.orders.pageInfo.endCursor;
    }
    const p: any = await shopifyQuery(env, PRODUCTS_Q);
    // i18n-skip-next (category is data, see above)
    const inventory = p.products.nodes.map((x: any) => ({ sku: x.variants?.nodes?.[0]?.sku ?? "", name: x.title, category: x.productType || "未分类", stock: x.totalInventory ?? 0, unit_price: Number(x.variants?.nodes?.[0]?.price ?? 0) }));
    return { orders: mapShopifyOrders(nodes), inventory };
  },
};

/* ───────── Postgres (Neon / Supabase / any) ───────── */
const postgresC: Connector = {
  id: "postgres",
  name: "Postgres（Neon / Supabase）",
  for: tr("任何业务数据库：只读读取指定的表"),
  env: ["DATABASE_URL", tr("KUMI_PG_TABLES（可选，逗号分隔）")],
  configured: (e) => !!e.DATABASE_URL,
  async pull(env) {
    const { default: postgres } = await import("postgres");
    const sql = postgres(env.DATABASE_URL!, { max: 1, idle_timeout: 5, prepare: false });
    try {
      const wanted = (env.KUMI_PG_TABLES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const tables = wanted.length
        ? wanted
        : (await sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name limit 8`).map((r: any) => r.table_name as string);
      const out: Record<string, Row[]> = {};
      for (const t of tables) {
        if (!/^[a-zA-Z_][\w]*$/.test(t)) continue; // identifiers only; never interpolate anything else
        const rows = await sql.begin("read only", (tx) => tx.unsafe(`select * from "${t}" limit 5000`));
        out[t] = (rows as any[]).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 16) : typeof v === "bigint" ? Number(v) : (v as any)])));
      }
      return out;
    } finally {
      await sql.end({ timeout: 2 });
    }
  },
};

/* ───────── Stripe (subscriptions → rows the saas.* metrics read) ───────── */
export function mapStripeSubs(subs: any[]): Row[] {
  return subs.map((s) => {
    const item = s.items?.data?.[0];
    const unit = (item?.price?.unit_amount ?? 0) / 100;
    const iv = item?.price?.recurring?.interval;
    const monthly = iv === "year" ? unit / 12 : iv === "week" ? unit * 4.33 : unit;
    return {
      subscription_id: s.id,
      customer: typeof s.customer === "string" ? s.customer : s.customer?.id,
      plan: item?.price?.nickname ?? item?.price?.id ?? "",
      // i18n-skip-next: status words the saas.* metrics match
      status: { active: "活跃", trialing: "试用", past_due: "逾期", canceled: "已流失", unpaid: "逾期", incomplete: "未完成" }[s.status as string] ?? s.status,
      mrr: Math.round(monthly * (item?.quantity ?? 1) * 100) / 100,
      started_at: new Date(s.start_date * 1000).toISOString().slice(0, 10),
      canceled_at: s.canceled_at ? new Date(s.canceled_at * 1000).toISOString().slice(0, 10) : null,
    };
  });
}

const stripe: Connector = {
  id: "stripe",
  name: "Stripe",
  for: tr("订阅：MRR、新订阅、流失（只读 key 即可）"),
  env: [tr("STRIPE_SECRET_KEY（建议用 restricted key，只开订阅读权限）")],
  configured: (e) => !!e.STRIPE_SECRET_KEY,
  async pull(env) {
    const subs: any[] = [];
    let after: string | undefined;
    do {
      const u = new URL("https://api.stripe.com/v1/subscriptions");
      u.searchParams.set("limit", "100");
      u.searchParams.set("status", "all");
      if (after) u.searchParams.set("starting_after", after);
      const res = await fetch(u, { headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
      const j: any = await res.json();
      if (!res.ok) throw new Error(`Stripe：${j.error?.message ?? res.status}`);
      subs.push(...j.data);
      after = j.has_more ? j.data.at(-1)?.id : undefined;
    } while (after && subs.length < 5000);
    return { subscriptions: mapStripeSubs(subs) };
  },
};

export const CONNECTORS: Connector[] = [shopify, postgresC, stripe];
