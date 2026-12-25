/**
 * Recipes = page patterns for a scenario. They bind to fields by *kind*
 * (from infer.ts), so the same recipe works on any data with the right shape.
 *
 * Each recipe: keywords (match the user's words) + select (match the data) + build (layout).
 */
import { money } from "../lib/data";
import { has, orderStages, pick, pickNamed, type DatasetProfile } from "./infer";
import type { SpecBuilder } from "./spec";
import { metricById } from "./metrics";
import { trIn, UI_LANG } from "../i18n/ui";
import { tradesOf } from "../theme/trades";
import { defaultProps } from "../editor/defaults";
const tr = trIn("recipes");

// data values the pages filter on (the sample data is Chinese), and language names that are always written in their own language
const URGENT = "紧急"; // i18n-skip
const STOCK_OK = "正常"; // i18n-skip
const LANG_NAMES = ["中文", "日本語", "English"]; // i18n-skip

export interface Recipe<S = any> {
  id: string;
  label: string;
  icon: string;
  /** palette family this page wants (see theme/palettes.ts) */
  kind: "tool" | "marketing" | "content" | "commerce";
  /** only used when the user asks for it (no data shape can trigger it) */
  needsIntent?: boolean;
  keywords: RegExp;
  select(ps: DatasetProfile[]): S | null;
  /** intent: the user's own words, so a recipe can lean the page toward what was asked (a list vs. a dashboard) */
  build(b: SpecBuilder, s: S, intent?: string): string;
}

/** hero layout a trade calls for when there are no pictures to show (picture layouts are a person's choice) */
export function heroLayoutFor(intent: string): "editorial" | "statement" | null {
  const t = tradesOf(intent);
  if (t.some((x) => x === "agency" || x === "studio" || x === "law" || x === "wedding" || x === "hotel")) return "editorial";
  if (t.some((x) => x === "game" || x === "consumer-product" || x === "hardware")) return "statement";
  return null;
}

/**
 * The hero layout when the person has real pictures: one or two → a full picture behind the words for places people
 * visit, the product shot for things people use; three → a collage, or three in a row for work that is shown.
 * Never chosen without pictures: a layout built around a photograph with no photograph is an empty frame.
 */
export function heroLayoutForImages(intent: string, n: number): "photo" | "product" | "collage" | "triptych" | null {
  if (n < 1) return null;
  const t = tradesOf(intent);
  // three or more: a place to stay or eat opens on one picture edge to edge (the others follow as a mosaic), a studio on
  // three in a row, a café or a shop on a tall one with two beside it. Different trades should not open the same way.
  if (n >= 3) return t.some((x) => x === "hotel" || x === "restaurant" || x === "wellness") ? "photo" : t.some((x) => x === "studio" || x === "wedding" || x === "agency" || x === "workshop") ? "triptych" : "collage";
  return t.some((x) => ["hotel", "restaurant", "cafe", "bakery", "wedding", "wellness"].includes(x)) ? "photo" : "product";
}

const LABELS: Record<string, string> = { symbol: tr("代码"), name: tr("名称"), qty: tr("数量"), cost: tr("成本"), last: tr("现价"), weight: tr("权重"), pnl: tr("浮动盈亏"), price: tr("价格"), side: tr("方向") };
const label = (f: string) => LABELS[f] ?? f;

const signedMoney = (p: DatasetProfile) => p.fields.find((f) => f.kind === "currency" && f.signed);

// ───────────────────────── 收支 / 记账 ─────────────────────────
export const finance: Recipe<{ ds: DatasetProfile; date: string; amt: string; cat?: string; desc?: string; account?: string }> = {
  id: "finance",
  label: tr("收支"),
  icon: "wallet",
  kind: "tool",
  keywords: /(钱|记账|收支|财务|预算|开销|花销|账本|money|budget|finance|expense|家計|支出|dinero|gastos|finanzas)/i,
  select(ps) {
    // a ledger has money going both ways (signed amounts), or says so in its field names; plain sales data is not a ledger
    const ds = ps.find((p) => has(p, "date") && signedMoney(p)) ?? ps.find((p) => has(p, "date") && has(p, "currency") && p.fields.some((f) => /收支|支出|expense|income|记账|家計|支払/i.test(f.name)));
    if (!ds) return null;
    return {
      ds,
      date: pick(ds, "date")!,
      amt: signedMoney(ds)?.name ?? pick(ds, "currency", /amount|金额/)!,
      cat: pickNamed(ds, "category", /categ|类|分类/) ?? pick(ds, "category"),
      desc: pickNamed(ds, ["text", "category"], /desc|note|memo|备注|说明|payee/),
      account: pick(ds, ["category", "person"], /account|账户|card/),
    };
  },
  build(b, s) {
    const src = s.ds.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { periods: ["30d", "90d", "ytd", "all"], search: true, placeholder: tr("搜索备注、分类") })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: tr("收入"), field: s.amt, agg: "sumPositive", format: "currency" },
            { label: tr("支出"), field: s.amt, agg: "sumNegative", format: "currency" },
            { label: tr("结余"), field: s.amt, agg: "sum", format: "currency", tone: "auto" },
            { label: tr("笔数"), agg: "count", format: "integer" },
          ],
        }),
      ]),
    );
    const trend = b.el("LineChart", { title: tr("每周净收支（累计）"), source: src, x: s.date, y: [s.amt], labels: [tr("结余")], bucket: "week", agg: "sum", cumulative: true, format: "currency" });
    kids.push(
      s.cat
        ? b.row([8, trend], [4, b.el("BarList", { title: tr("支出去向"), source: src, category: s.cat, value: s.amt, agg: "sum", where: { field: s.amt, op: "lt", value: 0 }, absolute: true, format: "currency", limit: 7 })])
        : b.row([12, trend]),
    );
    if (s.ds.rows > 60) kids.push(b.row([12, b.el("MonthGrid", { title: tr("月度净额"), source: src, date: s.date, value: s.amt, agg: "sum", format: "currency" })]));
    const cols = [
      { field: s.date, label: tr("日期"), format: "date" },
      s.desc && { field: s.desc, label: tr("说明") },
      s.cat && { field: s.cat, label: tr("分类") },
      s.account && { field: s.account, label: tr("账户") },
      { field: s.amt, label: tr("金额"), format: "currency" },
    ].filter(Boolean);
    kids.push(b.row([12, b.el("DataTable", { title: tr("明细"), source: src, columns: cols, sort: { field: s.date, desc: true }, pageSize: 12 })]));
    return b.el("Page", { title: tr("收支"), subtitle: tr("{n} 笔记录", { n: s.ds.rows }), actions: [{ label: tr("导出") }, { label: tr("记一笔"), primary: true }] }, kids);
  },
};

// ───────────────────────── 客户 / CRM ─────────────────────────
export const crm: Recipe<{ deals: DatasetProfile; stage: string; stages?: string[]; title: string; amt?: string; owner?: string; won?: string; acts?: DatasetProfile }> = {
  id: "crm",
  label: tr("客户"),
  icon: "deal",
  kind: "tool",
  // one customer's page ("客户详情") belongs to the customer-detail recipe; this one is the whole pipeline
  keywords: /^(?!.*(客户详情|客户页|客户档案|单个客户|customer detail|customer profile|顧客詳細|取引先詳細|detalles? del cliente|ficha del cliente)).*(客户|销售|商机|crm|deal|pipeline|lead|顾客|営業|clientes|ventas|embudo|oportunidades)/i,
  select(ps) {
    // a pipeline needs pipeline-like stages (lead → won), not order/ticket statuses
    const PIPE = /lead|qualif|propos|negot|won|lost|线索|需求|报价|方案|谈判|成交|丢单|赢单|商談|受注|失注/i;
    const deals = ps.find((p) => p.fields.some((f) => f.kind === "status" && (f.values ?? []).filter((v) => PIPE.test(v)).length >= 2) && (has(p, "text") || has(p, "category")));
    if (!deals) return null;
    const stageF = deals.fields.find((f) => f.kind === "status")!;
    const acts = ps.find((p) => p !== deals && has(p, "date") && has(p, "text") && !has(p, "currency"));
    return {
      deals,
      stage: stageF.name,
      stages: stageF.values && orderStages(stageF.values),
      title: pick(deals, "text", /company|name|title|客户|公司/) ?? pick(deals, "category")!,
      amt: pick(deals, "currency"),
      owner: pick(deals, "person", /owner|负责人/),
      won: stageF.values?.find((v) => /won|成交|赢/i.test(v)),
      acts,
    };
  },
  build(b, s) {
    const src = s.deals.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: tr("搜索客户、负责人") })]));
    if (s.amt) {
      const items: any[] = [
        { label: tr("商机总额"), field: s.amt, agg: "sum", format: "currency" },
        { label: tr("商机数"), agg: "count", format: "integer" },
        { label: tr("平均单额"), field: s.amt, agg: "avg", format: "currency" },
      ];
      if (s.won) items.splice(1, 0, { label: tr("已成交"), field: s.amt, agg: "sum", format: "currency", where: { field: s.stage, op: "eq", value: s.won } });
      kids.push(b.row([12, b.el("StatGroup", { source: src, items })]));
    }
    kids.push(b.row([12, b.el("Kanban", { title: tr("销售管道"), source: src, stage: s.stage, stages: s.stages, cardTitle: s.title, cardMeta: s.owner ? [s.owner] : undefined, value: s.amt, format: "currency" })]));
    const table = b.el("DataTable", {
      title: tr("商机"),
      source: src,
      columns: [{ field: s.title, label: tr("客户") }, { field: s.stage, label: tr("阶段"), format: "status" }, s.owner && { field: s.owner, label: tr("负责人") }, s.amt && { field: s.amt, label: tr("金额"), format: "currency" }].filter(Boolean),
      sort: s.amt ? { field: s.amt, desc: true } : undefined,
      pageSize: 8,
    });
    if (s.acts) {
      const a = s.acts;
      kids.push(b.row([8, table], [4, b.el("Timeline", { title: tr("最近跟进"), source: a.name, date: pick(a, "date")!, label: pick(a, "text", /note|summary|内容|title/)!, detail: pick(a, "category", /type|类型/), actor: pick(a, "person"), limit: 8 })]));
    } else if (s.owner && s.amt) {
      kids.push(b.row([8, table], [4, b.el("BarList", { title: tr("按负责人"), source: src, category: s.owner, value: s.amt, agg: "sum", format: "currency" })]));
    } else kids.push(b.row([12, table]));
    return b.el("Page", { title: tr("客户"), subtitle: tr("{n} 个商机", { n: s.deals.rows }), actions: [{ label: tr("新建商机"), primary: true }] }, kids);
  },
};

// ───────────────────────── 量化 / 策略 ─────────────────────────
export const quant: Recipe<{ eq: DatasetProfile; date: string; nav: string; bench?: string; ret?: string; pos?: DatasetProfile; trades?: DatasetProfile }> = {
  id: "quant",
  label: tr("策略"),
  icon: "chart",
  kind: "tool",
  keywords: /(量化|策略|回测|持仓|交易|股票|基金|quant|backtest|portfolio|trading|投資|cuantitativ|estrategia|cartera de inversi|inversi[oó]n)/i,
  select(ps) {
    const eq = ps.find((p) => has(p, "date") && p.fields.some((f) => /equity|nav|净值/i.test(f.name)));
    if (!eq) return null;
    const pos = ps.find((p) => p !== eq && !has(p, "date") && p.fields.some((f) => /symbol|ticker|代码/i.test(f.name)));
    const trades = ps.find((p) => p !== eq && p !== pos && has(p, "date") && p.fields.some((f) => /symbol|ticker|代码/i.test(f.name)));
    return {
      eq,
      date: pick(eq, "date")!,
      nav: eq.fields.find((f) => /equity|nav|净值/i.test(f.name))!.name,
      bench: eq.fields.find((f) => /bench|基准|index/i.test(f.name))?.name,
      ret: pick(eq, "percent", /ret|return|收益/),
      pos,
      trades,
    };
  },
  build(b, s) {
    const src = s.eq.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { periods: ["30d", "90d", "ytd", "all"] })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: tr("净值"), field: s.nav, agg: "last", format: "number" },
            { label: tr("区间收益"), field: s.nav, agg: "change", format: "percent", tone: "auto" },
            { label: tr("最大回撤"), field: s.nav, agg: "maxDrawdown", format: "percent", tone: "auto" },
            { label: tr("交易日"), agg: "count", format: "integer" },
          ],
        }),
      ]),
    );
    const chart = b.el("LineChart", { title: tr("净值"), source: src, x: s.date, y: s.bench ? [s.nav, s.bench] : [s.nav], labels: s.bench ? [tr("策略"), tr("基准")] : [tr("策略")], bucket: "day", agg: "last", format: "number" });
    const posW = s.pos && pick(s.pos, "percent", /weight|占比/);
    kids.push(s.pos && posW ? b.row([8, chart], [4, b.el("BarList", { title: tr("持仓权重"), source: s.pos.name, category: pick(s.pos, ["text", "category", "id"], /symbol|ticker|代码/) ?? "symbol", value: posW, agg: "sum", format: "percent" })]) : b.row([12, chart]));
    if (s.ret) kids.push(b.row([12, b.el("MonthGrid", { title: tr("月度收益（日收益相加）"), source: src, date: s.date, value: s.ret, agg: "sum", format: "percent" })]));
    if (s.pos) {
      const p = s.pos;
      const posTable = b.el("DataTable", {
        title: tr("持仓"),
        source: p.name,
        // the sample holdings are A-shares, priced in yuan in every language (zh shows CNY by default anyway)
        ...(p.name === "positions" ? { currency: "CNY" } : {}),
        columns: p.fields.filter((f) => f.kind !== "id" || /symbol/i.test(f.name)).slice(0, 7).map((f) => ({ field: f.name, label: label(f.name), format: f.kind === "currency" ? "currency" : f.kind === "percent" ? "percent" : f.kind === "number" ? "number" : undefined })),
        sort: posW ? { field: posW, desc: true } : undefined,
        pageSize: 10,
      });
      if (s.trades) {
        const t = s.trades;
        kids.push(b.row([7, posTable], [5, b.el("Timeline", { title: tr("成交记录"), source: t.name, date: pick(t, "date")!, label: pick(t, "text", /desc|note|说明/) ?? "symbol", limit: 8 })]));
      } else kids.push(b.row([12, posTable]));
    }
    return b.el("Page", { title: tr("策略"), subtitle: tr("{n} 个交易日", { n: s.eq.rows }), actions: [{ label: tr("导出报告") }] }, kids);
  },
};

// ───────────────────────── 官网 / 落地页 / 定价（混合页面）─────────────────────────
export const landing: Recipe<{ proof?: DatasetProfile; date?: string; amt?: string; cat?: string }> = {
  id: "landing",
  label: tr("官网"),
  icon: "globe",
  kind: "marketing",
  needsIntent: true,
  keywords: /(官网|落地页|首页|landing|产品页|宣传|网站|homepage|ランディング|aterrizaje|p[aá]gina de producto)/i,
  select(ps) {
    const proof = ps.find((p) => has(p, "date") && p.fields.some((f) => f.kind === "currency" && f.signed));
    return proof ? { proof, date: pick(proof, "date"), amt: proof.fields.find((f) => f.kind === "currency" && f.signed)?.name, cat: pickNamed(proof, "category", /categ|类/) } : {};
  },
  build(b, s, intent) {
    const kids: string[] = [];
    kids.push(
      b.el("Hero", {
        // the trade decides how the page opens: firms and studios lead with type in an editorial layout, consumer
        // brands with one statement; product pages keep the split layout with the carousel
        ...(heroLayoutFor(intent ?? "") ? { layout: heroLayoutFor(intent ?? "") } : {}),
        title: tr("AI 出的页面，先过检查再上线"),
        lead: tr("不管页面是 json-render、A2UI 出的，还是 Lovable、v0 做的网址，组UI 都检查数据口径、排版、无障碍和文案，给出带改法的报告，能直接放进 CI。也自带一套过了检查的组件。"),
        actions: [{ label: tr("连上数据试试"), primary: true, icon: "upload" }, { label: tr("看示例"), icon: "forward" }],
        proof: tr("核心开源（MIT）。20 个示例页无障碍自动检查 0 违规；A2UI 导出通过 Google 官方校验。"),
        covers: [
          { title: tr("收支"), caption: tr("趋势、去向、月度净额"), meta: tr("4 个组件") },
          { title: tr("客户"), caption: tr("销售管道看板 + 跟进记录"), meta: tr("5 个组件") },
          { title: tr("策略"), caption: tr("净值、回撤、月度收益格"), meta: tr("6 个组件") },
          { title: tr("导入"), caption: tr("分步上传和字段核对"), meta: tr("3 步") },
          { title: tr("官网"), caption: tr("就是你正在看的这一页"), meta: tr("7 个区块") },
        ],
      }),
    );
    kids.push(
      b.el("Section", {}, [
        b.el("FeatureTabs", {
          title: tr("它做什么"),
          items: [
            { label: tr("按数据挑组件"), title: tr("先看字段，再决定放什么"), body: tr("每一列是日期、金额、状态还是分类，决定了放趋势图、看板还是表格。没有对应字段的组件不会出现。"), points: [tr("自动识别字段类型"), tr("按场景挑页面模式"), tr("支持连接 Shopify / 数据库")] },
            { label: tr("去 AI 味"), title: tr("40 多条规则，渲染后再测一遍"), body: tr("emoji、营销腔、卡片墙、渐变、侧边彩条都会被指出来，并附带改法和分数变化。"), points: [tr("点一下就按规则改正"), tr("锁定的块 AI 不碰")] },
            { label: tr("无障碍"), title: tr("按 WCAG 2.2 AA 实测"), body: tr("对比度、按钮名称、键盘操作、焦点顺序，在真实渲染的页面上检查，而不是靠 AI 自己说“已经无障碍”。"), points: [tr("组件本身就通过检查"), tr("问题定位到具体区块")] },
            { label: tr("给 Agent 用"), title: tr("导出 A2UI，接进 MCP"), body: tr("Agent 只能用你注册过的组件出界面，不会再自己发明按钮和卡片。导出的 A2UI 1.0 消息用 Google 官方的 @a2ui/web_core 校验过：类型不对、缺必填项都会被拦下。"), points: [tr("14 个示例页全部通过官方校验"), tr("Claude Code、Cursor 通过 MCP 组装和检查页面")] },
            { label: tr("连你的后端"), title: tr("数据留在原系统，只读取"), body: tr("Shopify、Postgres、MySQL、GraphQL、OpenAPI、Stripe、Airtable、Notion，或者任何返回 JSON 的接口。密钥只放在你自己的服务器上，连接是只读的：用有写权限的账号也写不进去。"), points: [tr("真实数据库实测，报告在仓库里"), tr("小数、字符集、Shopify 应用订单这类坑已经踩过")] },
          ],
        }),
      ]),
    );
    // StickyStory removed (v0.12): it repeated what FeatureTabs already says and pushed pricing far down.
    kids.splice(
      1,
      0,
      b.el("Band", { title: tr("为什么要在出页面时就检查") }, [
        b.el("EvidenceStrip", {
          items: [
            { value: "15/15", label: tr("个 AI 工具做的网站，连 WCAG 最低的 A 级都没过（OpenAI、Anthropic、Google、xAI、Lovable）"), source: tr("AudioEye，2026 年 10 月"), href: "https://venturebeat.com/technology/we-asked-five-ai-tools-to-build-accessible-websites-all-15-sites-failed" },
            { value: "81%", label: tr("的开发者以为 AI 写的代码已经符合无障碍标准"), source: tr("AudioEye 调查"), href: "https://venturebeat.com/ai/we-asked-five-ai-tools-to-build-accessible-websites-all-15-sites-failed" },
            { value: "46%", label: tr("用 AI 写代码的机构两年内收到过无障碍投诉、律师函或诉讼"), source: tr("AudioEye 调查"), href: "https://venturebeat.com/ai/we-asked-five-ai-tools-to-build-accessible-websites-all-15-sites-failed" },
          ],
        }),
      ]),
    );
    kids.splice(
      2,
      0,
      b.el("Section", { title: tr("三条命令试试"), intro: tr("不用注册，不用密钥。先查查你现在的网站。") }, [
        b.el("CommandSnippet", {
          lines: [
            { cmd: tr("npm run check:url -- https://你的网站"), note: tr("无障碍 + AI 味报告，每条问题带位置和改法；Lovable、v0 做的站也能查") },
            { cmd: tr("npm run index-components -- ./你的组件库"), note: tr("把你自己的组件接进目录，Agent 之后只用它们出页面") },
            { cmd: "npm run mcp", note: tr("接进 Claude Code / Cursor：组页、检查、评审、导出 A2UI") },
          ],
        }),
      ]),
    );
    // (removed in v0.12) a sample bookkeeping chart used to sit here; the model judge flagged it as off-topic on a
    // product site, which it is. Real product screens belong in the README / screenshots, not in fake data blocks.
    kids.push(
      b.el("Section", { title: tr("价格"), intro: tr("检查工具和核心组件开源，自己部署免费。付费买的是按你的判断校准的评审、团队共享的规范和行业口径。（价格为示意）") }, [
        b.el("PlanPicker", {
          yearlyLabel: tr("按年（省 2 个月）"),
          plans: [
            { id: "free", name: tr("开源"), monthly: 0, features: [tr("检查任何页面：json-render、A2UI、网址"), tr("数据口径、排版规范、无障碍、文案规则"), tr("核心组件和规则组页"), tr("命令行和 CI 关卡")] },
            { id: "team", name: tr("团队"), monthly: 99, yearly: 990, features: [tr("按团队的“采用 / 不要”校准评审，给出一致率"), tr("共享设计规范和回归基线"), tr("模型评审（看截图打分）"), tr("Pro 组件和区块")], recommended: true, note: tr("每席位") },
            { id: "org", name: tr("企业"), monthly: 399, yearly: 3990, features: [tr("私有部署"), tr("行业口径包（电商、SaaS、门店）"), tr("自定义检查规则"), tr("审计日志")], note: tr("每席位，10 席起") },
          ],
          cta: tr("选这个方案"),
        }),
        b.el("CompareTable", {
          title: tr("三档差在哪"),
          options: [{ name: tr("开源") }, { name: tr("团队"), note: tr("多数团队") }, { name: tr("企业") }],
          rows: [
            { feature: tr("检查页面（规则、无障碍、交互）"), values: [true, true, true] },
            { feature: tr("按团队判断校准的评审"), values: [false, true, true] },
            { feature: tr("共享设计规范和回归基线"), values: [false, true, true] },
            { feature: tr("私有部署"), values: [true, false, true] },
            { feature: tr("审计日志"), values: [false, false, true] },
          ],
          highlight: 1,
        }),
      ]),
    );
    kids.push(
      b.el("Section", { title: tr("常见问题") }, [
        b.el("Accordion", {
          items: [
            { q: tr("必须接大模型吗？"), a: tr("不用。常见场景由固定规则组装；只有规则给出的页面分数太低，或者你的需求没有对应模板时，才会调用大模型。") },
            { q: tr("我的数据会发给模型吗？"), a: tr("不会发原始数据。模型只看到字段名、字段类型和行数。") },
            { q: tr("能换成我们自己的品牌色吗？"), a: tr("可以。改 palettes.ts 里的三种角色色（60/30/10）和字体，所有组件会一起变。") },
            { q: tr("自动检查就等于无障碍了吗？"), a: tr("不等于。自动检查只能查出一部分问题，读屏和键盘流程最后还要真人测。组UI 做的是让每个页面上线前至少过一遍自动检查，并把问题标到具体区块上。") },
            { q: tr("能做完整的应用吗？"), a: tr("能做应用的界面：多屏、侧栏导航、表单、对话、数据绑定。登录、权限、写数据库这些后端逻辑不做，交给你现有的后端。") },
          ],
        }),
      ]),
    );
    // final CTA before the footer: one sentence, one button (Evil Martians, 100 dev tool landing pages)
    kids.push(b.el("Band", { title: tr("先跑一条命令看看"), intro: tr("拿你自己的一份 CSV 试，十分钟内能看到它出的页面和检查结果。") }, [b.el("Button", { label: tr("打开 GitHub 仓库"), variant: "primary", disabled: false })]));
    kids.push(b.el("Footer", { product: "KumiUI", note: tr("MIT 许可，源码在 GitHub。"), columns: [{ title: tr("产品"), links: [tr("组件"), tr("模板"), tr("价格")] }, { title: tr("开发"), links: [tr("文档"), tr("A2UI 导出"), tr("更新记录")] }] }));
    return b.el("Site", { product: "KumiUI", nav: [{ label: tr("它做什么") }, { label: tr("价格") }, { label: tr("常见问题") }], cta: tr("连上数据试试") }, kids);
  },
};

// ───────────────────────── 导入 / 上传 / 设置 ─────────────────────────
export const onboarding: Recipe<{ ds?: DatasetProfile }> = {
  id: "onboarding",
  label: tr("导入"),
  icon: "upload",
  kind: "tool",
  needsIntent: true,
  keywords: /(上传|导入|import|upload|onboarding|引导|设置向导|取り込み|importar|subir datos|carga de datos)/i,
  select(ps) {
    return { ds: ps[0] };
  },
  build(b, s) {
    const kids: string[] = [];
    kids.push(b.row([12, b.el("Stepper", { steps: [{ label: tr("选择文件"), detail: "CSV / Excel" }, { label: tr("核对字段"), detail: tr("确认每列的类型") }, { label: tr("完成"), detail: tr("生成页面") }] })]));
    const step = (n: number) => ({ visible: { $state: "/ui/step", eq: n } });
    const up = b.el("Upload", { title: tr("上传文件"), accept: ".csv,.xlsx", maxSizeMB: 20, hint: tr("第一行需要是表头") });
    const tips = b.el("KeyValue", { title: tr("支持的格式"), items: [{ label: "CSV", value: "UTF-8 / GBK" }, { label: "Excel", value: tr(".xlsx 第一个工作表") }, { label: tr("大小"), value: tr("单个 20 MB 以内") }, { label: tr("行数"), value: tr("10 万行以内") }] });
    kids.push(b.el("Row", { spans: [8, 4] }, [up, tips], step(0)));
    if (s.ds) {
      const fields = s.ds.fields.slice(0, 6);
      const preview = b.el("DataTable", { title: tr("预览：{name}", { name: s.ds.name }), source: s.ds.name, columns: fields.map((f) => ({ field: f.name, label: f.name })), pageSize: 6 });
      const kinds = b.el("AxMetadata", { title: tr("识别出的字段类型"), items: s.ds.fields.slice(0, 10).map((f) => ({ label: f.name, value: f.kind })) });
      kids.push(b.el("Row", { spans: [8, 4] }, [preview, kinds], step(1)));
    }
    kids.push(b.el("Row", { spans: [12] }, [b.el("AxEmptyState", { title: tr("数据已导入"), description: tr("回到首页选择一个场景，或者直接描述你想看的页面。") })], step(2)));
    return b.el("Page", { title: tr("导入数据"), subtitle: tr("三步完成，可以随时返回上一步") }, kids);
  },
};


const named = (p: DatasetProfile, re: RegExp) => p.fields.find((f) => re.test(f.name))?.name;

// ───────────────────────── 电商后台 / 订单 ─────────────────────────
export const commerce: Recipe<{ ds: DatasetProfile; time: string; amt: string; status?: string; channel?: string; product?: string; city?: string; id?: string; customer?: string; inv?: DatasetProfile; hasTime: boolean }> = {
  id: "commerce",
  label: tr("电商"),
  icon: "cart",
  kind: "commerce",
  // one order's page ("订单详情") belongs to the order-detail recipe; this one is the whole shop
  keywords: /^(?!.*(订单详情|订单页|单个订单|发货详情|order detail|order page|注文詳細|店铺主页|店铺首页|店铺页面|门店|实体店|shop page|storefront|detalles? del pedido)).*(电商|订单|店铺|商城|销售额|销售报表|销售周报|门店销售|\bgmv\b|sales (?:report|dashboard)|weekly sales|売上|ventas (?:semanales|por tienda)|\bshop|\border|e-?commerce|\bEC\b|注文|pedidos?|tienda online|comercio electr[oó]nico)/i,  // word boundaries: "ec" inside "project" is not e-commerce
  select(ps) {
    const ORDERISH = /已完成|已发货|待发货|待付款|退款|paid|shipped|fulfilled|refund|発送|返品/i;
    const ds = ps.find((p) => has(p, "date") && has(p, "currency") && has(p, "status") && (!!named(p, /order|订单|注文/) || (p.fields.find((f) => f.kind === "status")?.values ?? []).some((v) => ORDERISH.test(v))));
    if (!ds) return null;
    return {
      ds,
      time: pick(ds, "date")!,
      amt: pick(ds, "currency")!,
      status: pick(ds, "status"),
      channel: named(ds, /channel|渠道|平台|门店|店铺|store|shop|店舗/),
      product: named(ds, /product|商品|item|sku|品名|产品/),
      city: named(ds, /city|城市|region/),
      id: named(ds, /order_id|订单号/),
      customer: named(ds, /customer|客户/),
      inv: ps.find((p) => named(p, /reorder|stock/) && p !== ds),
      hasTime: !!ds.fields.find((f) => f.kind === "date")?.hasTime,
    };
  },
  build(b, s, intent = "") {
    // "订单列表 / 搜索筛选" asks for a list, not a dashboard: table right under the filters, no analysis charts
    const listMode = /(列表|清单|一览|list|搜索|筛选)/i.test(intent) && !/(后台|看板|仪表|dashboard|分析|趋势)/i.test(intent);
    const src = s.ds.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { periods: ["7d", "30d", "90d", "all"], search: true, placeholder: tr("搜索订单号、商品、客户") })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            metricById("ecom.gmv")!.bind(s.ds) ?? { label: tr("销售额"), field: s.amt, agg: "sum", format: "currency" },
            { label: tr("订单数"), agg: "count", format: "integer" },
            metricById("ecom.aov")!.bind(s.ds) ?? { label: tr("客单价"), field: s.amt, agg: "avg", format: "currency" },
            metricById("ecom.refund_rate")!.bind(s.ds),
          ].filter(Boolean),
        }),
      ]),
    );
    const cols = [
      s.id && { field: s.id, label: tr("订单号") },
      { field: s.time, label: tr("时间"), format: "date" },
      s.product && { field: s.product, label: tr("商品") },
      s.customer && { field: s.customer, label: tr("客户") },
      s.channel && { field: s.channel, label: tr("渠道") },
      s.status && { field: s.status, label: tr("状态"), format: "status" },
      { field: s.amt, label: tr("金额"), format: "currency" },
    ].filter(Boolean);
    if (listMode) {
      kids.push(b.row([12, b.el("DataTable", { title: tr("订单"), source: src, columns: cols, sort: { field: s.time, desc: true }, pageSize: 20 })]));
      return b.el("Page", { title: tr("订单"), subtitle: tr("{n} 笔订单 · 用上面的筛选缩小范围", { n: s.ds.rows }), actions: [{ label: tr("导出") }, { label: tr("批量发货"), primary: true }] }, kids);
    }
    kids.push(
      b.row(
        [8, b.el("LineChart", { title: tr("每日销售额"), source: src, x: s.time, y: [s.amt], labels: [tr("销售额")], bucket: "day", agg: "sum", format: "currency" })],
        [4, b.el("BarList", { title: s.channel && /门店|店|store|shop/i.test(s.channel) ? tr("门店") : tr("渠道"), source: src, category: s.channel ?? pick(s.ds, "category")!, value: s.amt, agg: "sum", format: "currency", limit: 6 })],
      ),
    );
    const other = s.ds.fields.find((f) => f.kind === "category" && f.name !== (s.channel ?? "") && f.name !== s.product)?.name;
    const heat = s.hasTime
      ? b.el("Heatmap", { title: tr("下单时段"), source: src, time: s.time, agg: "count", hours: [8, 23] })
      : b.el("BarList", { title: other ? tr("按{field}", { field: other }) : tr("按品类"), source: src, category: s.product ?? other ?? pick(s.ds, "category")!, value: s.amt, agg: "sum", format: "currency", limit: 8 });
    const side = s.inv
      ? b.el("ProgressList", { title: tr("库存和补货点（低的在前）"), source: s.inv.name, label: named(s.inv, /name|名称/) ?? pick(s.inv, "text")!, value: named(s.inv, /^stock|库存/)!, target: named(s.inv, /reorder|补货/)!, limit: 6 })
      : s.product && s.hasTime
        ? b.el("BarList", { title: tr("热卖商品"), source: src, category: s.product, value: s.amt, agg: "sum", format: "currency", limit: 6 })
        : b.el("Anomalies", { title: tr("异常的日子"), source: src, x: s.time, y: s.amt, agg: "sum", by: s.channel ?? other, format: "currency", limit: 5 });
    kids.push(b.row([8, heat], [4, side]));
    kids.push(b.row([12, b.el("DataTable", { title: tr("订单"), source: src, columns: cols, sort: { field: s.time, desc: true }, pageSize: 10 })]));
    return b.el("Page", { title: tr("订单"), subtitle: tr("{n} 笔订单", { n: s.ds.rows }), actions: [{ label: tr("导出") }, { label: tr("批量发货"), primary: true }] }, kids);
  },
};

// ───────────────────────── SaaS 指标 ─────────────────────────
export const saasMetrics: Recipe<{ ds: DatasetProfile; date: string; mrr: string; users?: string; signups?: string; churn?: string }> = {
  id: "saas",
  label: tr("SaaS 指标"),
  icon: "chart",
  kind: "tool",
  keywords: /(saas|mrr|arr|订阅|留存|流失|churn|增长|活跃|指标|KPI|サブスク|suscripci|retenci[oó]n|m[eé]tricas)/i,
  select(ps) {
    const ds = ps.find((p) => named(p, /mrr|arr|revenue|收入/) && has(p, "date") && !has(p, "status"));
    if (!ds) return null;
    return { ds, date: pick(ds, "date")!, mrr: named(ds, /mrr|arr|revenue|收入/)!, users: named(ds, /active|活跃|users/), signups: named(ds, /signup|注册|new/), churn: named(ds, /churn|流失/) };
  },
  build(b, s) {
    const src = s.ds.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { periods: ["30d", "90d", "ytd", "all"] })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            metricById("saas.mrr")!.bind(s.ds) ?? { label: "MRR", field: s.mrr, agg: "last", format: "currency" },
            s.users && (metricById("saas.active")!.bind(s.ds) ?? { label: tr("活跃用户"), field: s.users, agg: "last", format: "integer" }),
            s.signups && { label: tr("新注册"), field: s.signups, agg: "sum", format: "integer" },
            s.churn && { label: tr("日均流失率"), field: s.churn, agg: "avg", format: "percent" },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(b.row([12, b.el("LineChart", { title: "MRR", source: src, x: s.date, y: [s.mrr], labels: ["MRR"], bucket: "week", agg: "last", format: "currency" })]));
    if (s.users && s.signups)
      kids.push(
        b.row(
          [6, b.el("LineChart", { title: tr("活跃用户"), source: src, x: s.date, y: [s.users], labels: [tr("活跃用户")], bucket: "week", agg: "last", format: "integer" })],
          [6, b.el("LineChart", { title: tr("每周新注册"), source: src, x: s.date, y: [s.signups], labels: [tr("新注册")], bucket: "week", agg: "sum", format: "integer" })],
        ),
      );
    kids.push(b.row([12, b.el("MonthGrid", { title: tr("每月新注册"), source: src, date: s.date, value: s.signups ?? s.mrr, agg: "sum", format: "integer" })]));
    return b.el("Page", { title: tr("订阅指标"), subtitle: tr("按周汇总，数字取每段的最后一天") }, kids);
  },
};

// ───────────────────────── 客服工单 ─────────────────────────
export const support: Recipe<{ ds: DatasetProfile; status: string; stages?: string[]; subject: string; priority?: string; owner?: string; hours?: string; date?: string; customer?: string }> = {
  id: "support",
  label: tr("工单"),
  icon: "message",
  kind: "tool",
  keywords: /(工单|客服|售后|支持|ticket|support|helpdesk|问い合わせ|サポート|atenci[oó]n al cliente|soporte|incidencias)/i,
  select(ps) {
    const ds = ps.find((p) => named(p, /ticket|工单/) && has(p, "status"));
    if (!ds) return null;
    const st = ds.fields.find((f) => f.kind === "status")!;
    return { ds, status: st.name, stages: st.values && orderStages(st.values), subject: named(ds, /subject|title|主题/) ?? pick(ds, "category")!, priority: named(ds, /priority|优先/), owner: pick(ds, "person"), hours: named(ds, /response|hours|时长/), date: pick(ds, "date"), customer: named(ds, /customer|客户/) };
  },
  build(b, s) {
    const src = s.ds.name;
    const open = s.stages?.filter((x) => !/解决|关闭|closed|resolved/i.test(x)) ?? [];
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: tr("搜索主题、客户") })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: tr("未关闭"), agg: "count", format: "integer", where: open.length ? { field: s.status, op: "in", value: open } : undefined },
            s.priority && { label: tr("紧急"), agg: "count", format: "integer", where: { field: s.priority, op: "eq", value: URGENT } },
            s.hours && metricById("support.first_response")!.bind(s.ds),
            { label: tr("全部工单"), agg: "count", format: "integer" },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(b.row([12, b.el("Kanban", { title: tr("工单"), source: src, stage: s.status, stages: s.stages, cardTitle: s.subject, cardMeta: [s.customer, s.priority].filter(Boolean) })]));
    const table = b.el("DataTable", {
      title: tr("全部工单"),
      source: src,
      columns: [s.date && { field: s.date, label: tr("创建"), format: "date" }, { field: s.subject, label: tr("主题") }, s.customer && { field: s.customer, label: tr("客户") }, s.priority && { field: s.priority, label: tr("优先级") }, { field: s.status, label: tr("状态"), format: "status" }, s.hours && { field: s.hours, label: tr("响应(时)"), format: "number" }].filter(Boolean),
      sort: s.date ? { field: s.date, desc: true } : undefined,
      pageSize: 8,
    });
    kids.push(s.owner ? b.row([8, table], [4, b.el("BarList", { title: tr("按处理人"), source: src, category: s.owner, agg: "count", value: s.subject, format: "integer" })]) : b.row([12, table]));
    return b.el("Page", { title: tr("客服工单"), subtitle: tr("{n} 张工单", { n: s.ds.rows }), actions: [{ label: tr("新建工单"), primary: true }] }, kids);
  },
};

// ───────────────────────── 项目任务 ─────────────────────────
export const tasks: Recipe<{ ds: DatasetProfile; status: string; stages?: string[]; title: string; owner?: string; due?: string; project?: string; est?: string }> = {
  id: "tasks",
  label: tr("任务"),
  icon: "board",
  kind: "tool",
  keywords: /(任务|项目|待办|看板|迭代|sprint|task|todo|project|タスク|tareas?|proyectos?|tablero|pendientes)/i,
  select(ps) {
    const ds = ps.find((p) => named(p, /task|任务/) && has(p, "status"));
    if (!ds) return null;
    const st = ds.fields.find((f) => f.kind === "status")!;
    return { ds, status: st.name, stages: st.values && orderStages(st.values), title: named(ds, /title|标题|name/) ?? pick(ds, "category")!, owner: pick(ds, "person"), due: pick(ds, "date"), project: named(ds, /project|项目/), est: named(ds, /estimate|点数|工时/) };
  },
  build(b, s) {
    const src = s.ds.name;
    const done = s.stages?.find((x) => /完成|done/i.test(x));
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: tr("搜索任务、负责人") })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: tr("任务"), agg: "count", format: "integer" },
            done && { label: tr("已完成"), agg: "count", format: "integer", where: { field: s.status, op: "eq", value: done } },
            s.est && { label: tr("剩余点数"), field: s.est, agg: "sum", format: "integer", where: done ? { field: s.status, op: "neq", value: done } : undefined },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(b.row([12, b.el("Kanban", { title: tr("看板"), source: src, stage: s.status, stages: s.stages, cardTitle: s.title, cardMeta: [s.owner, s.due].filter(Boolean), value: s.est, format: "integer" })]));
    const table = b.el("DataTable", {
      title: tr("按截止日期"),
      source: src,
      columns: [{ field: s.title, label: tr("任务") }, s.project && { field: s.project, label: tr("项目") }, s.owner && { field: s.owner, label: tr("负责人") }, { field: s.status, label: tr("状态"), format: "status" }, s.due && { field: s.due, label: tr("截止"), format: "date" }].filter(Boolean),
      sort: s.due ? { field: s.due, desc: false } : undefined,
      pageSize: 8,
    });
    kids.push(s.owner && s.est ? b.row([8, table], [4, b.el("BarList", { title: tr("每人的点数"), source: src, category: s.owner, value: s.est, agg: "sum", format: "integer" })]) : b.row([12, table]));
    return b.el("Page", { title: tr("项目任务"), subtitle: tr("{n} 个任务", { n: s.ds.rows }), actions: [{ label: tr("新建任务"), primary: true }] }, kids);
  },
};

// ───────────────────────── 库存 ─────────────────────────
export const stock: Recipe<{ ds: DatasetProfile; name: string; qty: string; reorder: string; weekly?: string; cost?: string; status?: string; wh?: string; sku?: string }> = {
  id: "inventory",
  label: tr("库存"),
  icon: "package",
  kind: "tool",
  keywords: /(库存|仓库|补货|进销存|inventory|stock|warehouse|在庫|inventario|existencias|almac[eé]n|reposici[oó]n)/i,
  select(ps) {
    const ds = ps.find((p) => named(p, /reorder|补货/) && named(p, /^stock|库存/));
    if (!ds) return null;
    return { ds, name: named(ds, /^name|名称/) ?? pick(ds, "text")!, qty: named(ds, /^stock|库存/)!, reorder: named(ds, /reorder|补货/)!, weekly: named(ds, /weekly|周销/), cost: pick(ds, "currency"), status: pick(ds, "status"), wh: named(ds, /warehouse|仓/), sku: named(ds, /sku/) };
  },
  build(b, s) {
    const src = s.ds.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: tr("搜索 SKU、商品") })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: "SKU", agg: "count", format: "integer" },
            { label: tr("总库存"), field: s.qty, agg: "sum", format: "integer" },
            s.status && { label: tr("需要补货"), agg: "count", format: "integer", where: { field: s.status, op: "neq", value: STOCK_OK } },
            s.weekly && { label: tr("每周出库"), field: s.weekly, agg: "sum", format: "integer" },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(
      b.row(
        [5, b.el("ProgressList", { title: tr("库存 / 补货点"), source: src, label: s.name, value: s.qty, target: s.reorder, status: s.status, limit: 8 })],
        [
          7,
          b.el("DataTable", {
            title: tr("全部商品"),
            source: src,
            columns: [s.sku && { field: s.sku, label: "SKU" }, { field: s.name, label: tr("商品") }, s.wh && { field: s.wh, label: tr("仓库") }, { field: s.qty, label: tr("库存"), format: "integer" }, s.weekly && { field: s.weekly, label: tr("周销"), format: "integer" }, s.status && { field: s.status, label: tr("状态"), format: "status" }].filter(Boolean),
            sort: { field: s.qty, desc: false },
            pageSize: 12,
          }),
        ],
      ),
    );
    return b.el("Page", { title: tr("库存"), subtitle: tr("{n} 个 SKU", { n: s.ds.rows }), actions: [{ label: tr("导出") }, { label: tr("生成补货单"), primary: true }] }, kids);
  },
};

// ───────────────────────── 团队工作台（交互组件集中展示） ─────────────────────────
export const studio: Recipe<{}> = {
  id: "studio",
  label: tr("工作台"),
  icon: "layers",
  kind: "tool",
  needsIntent: true,
  keywords: /(动效|展厅|交互|工作台|评审|showcase|motion|studio|inbox|收件箱|movimiento|espacio de equipo|bandeja de entrada)/i,
  select() {
    return {};
  },
  build(b) {
    const kids: string[] = [];
    kids.push(
      b.row([
        12,
        b.el("Dock", { items: [{ label: tr("概览"), value: "home", icon: "home" }, { label: tr("订单"), value: "cart", icon: "cart", badge: 4 }, { label: tr("客户"), value: "deal", icon: "deal" }, { label: tr("报表"), value: "chart", icon: "chart" }, { label: tr("日历"), value: "cal", icon: "calendar" }, { label: tr("消息"), value: "msg", icon: "message", badge: 12 }, { label: tr("设置"), value: "set", icon: "settings" }] }),
      ]),
    );
    kids.push(
      b.row(
        [4, b.el("GoalRing", { title: tr("十二月目标"), items: [{ label: tr("销售额"), value: 82862, target: 120000, unit: tr(" 元") }, { label: tr("新客户"), value: 41, target: 50 }, { label: tr("工单解决"), value: 23, target: 64 }] })],
        [4, b.el("Ticker", { title: tr("自选行情"), items: [{ symbol: "600519", name: tr("贵州茅台"), price: 1458.2 }, { symbol: "300750", name: tr("宁德时代"), price: 214.36 }, { symbol: "AAPL", name: "Apple", price: 231.5 }, { symbol: "NVDA", name: "NVIDIA", price: 138.9 }] })],
        [4, b.el("LiveFeed", { title: tr("店铺动态"), limit: 5, items: [{ actor: tr("林女士"), action: tr("下单了"), target: tr("龙井 250g"), icon: "cart" }, { actor: tr("王敏"), action: tr("回复了工单"), target: "T-3108", icon: "message" }, { actor: tr("周先生"), action: tr("申请退款"), target: "SO240322", icon: "receipt" }, { actor: tr("杭州仓"), action: tr("发出了"), target: tr("12 个包裹"), icon: "shipping" }, { actor: tr("李哲"), action: tr("把商机推进到"), target: tr("谈判"), icon: "deal" }] })],
      ),
    );
    kids.push(
      b.row([
        12,
        b.el("Inbox", {
          title: tr("待处理"),
          items: [
            { id: "1", from: tr("青木设计"), subject: tr("发票抬头需要修改"), preview: tr("上周的发票抬头写成了旧公司名，麻烦重开一张…"), time: "09:12", tag: tr("账单"), body: tr("上周的发票抬头写成了旧公司名，麻烦重开一张。新抬头和税号在附件里，谢谢。") },
            { id: "2", from: tr("北辰物流"), subject: tr("API 返回 429"), preview: tr("从昨晚开始批量同步时频繁出现 429…"), time: "08:40", tag: tr("技术"), body: tr("从昨晚开始批量同步时频繁出现 429，每分钟大约 200 次请求。是不是限额调整了？") },
            { id: "3", from: tr("禾田食品"), subject: tr("想升级到团队版"), preview: tr("目前 6 个人在用，想了解团队版的价格…"), time: tr("昨天"), tag: tr("销售"), body: tr("目前 6 个人在用，想了解团队版的价格，以及能不能按年付。") },
            { id: "4", from: tr("白鹭酒店"), subject: tr("子账号权限"), preview: tr("前台的账号能不能只看订单不看报表？"), time: tr("昨天") },
            { id: "5", from: tr("云杉医疗"), subject: tr("数据导出格式"), preview: tr("导出的 CSV 用 Excel 打开是乱码…"), time: tr("周一"), tag: tr("技术") },
          ],
        }),
      ]),
    );
    kids.push(
      b.row(
        [5, b.el("SwipeDeck", { title: tr("挑首页方案"), items: [tr("账本"), tr("港湾"), tr("石墨"), tr("抹茶"), tr("钢灰"), tr("陶土")].map((t, i) => ({ title: tr("方案 {letter} · {name}", { letter: "ABCDEF"[i], name: t }), body: [tr("米白底，深绿结构色，衬线标题"), tr("浅灰底，海军蓝侧栏，橙色强调"), tr("深色顶栏，暖橙主按钮"), tr("浅绿结构色，墨绿强调"), tr("冷灰底，青柠强调"), tr("暖白底，陶土色标题")][i], meta: tr("得分 {n}", { n: 96 - i * 2 }) })) })],
        [7, b.el("CompareSlider", { title: tr("同一份数据：AI 默认生成 vs 组UI"), before: { label: tr("AI 默认生成"), image: `./compare/before${UI_LANG === "zh" ? "" : "." + (UI_LANG === "es" ? "en" : UI_LANG)}.webp` }, after: { label: tr("组UI 规则组装"), image: `./compare/after${UI_LANG === "zh" ? "" : "." + (UI_LANG === "es" ? "en" : UI_LANG)}.webp` } })],
      ),
    );
    kids.push(
      b.row(
        [4, b.el("SortableList", { title: tr("本季度优先级"), items: [{ id: "a", label: tr("支付接入"), meta: tr("8 点") }, { id: "b", label: tr("官网改版"), meta: tr("5 点") }, { id: "c", label: tr("数据看板"), meta: tr("5 点") }, { id: "d", label: tr("工单自动分派"), meta: tr("3 点") }, { id: "e", label: tr("移动端适配"), meta: tr("8 点") }] })],
        [8, b.el("ExpandGrid", { title: tr("页面模板"), items: [tr("收支"), tr("客户管道"), tr("量化回测"), tr("电商订单"), tr("客服工单"), tr("库存补货")].map((t, i) => ({ title: t, meta: tr("{n} 个组件", { n: 4 + (i % 3) }), caption: tr("规则组装 · 得分 100"), body: tr("按数据形状自动挑组件和布局，配色按 60/30/10 分配，可以在编辑器里继续改。") })) })],
      ),
    );
    return b.el("Page", { title: tr("团队工作台"), subtitle: tr("每个块都能操作：拖、甩、扫、点"), actions: [{ label: tr("邀请成员") }, { label: tr("新建"), primary: true }] }, kids);
  },
};

// ───────────────────────── AI 助手应用 ─────────────────────────
export const aiApp: Recipe<{ shop: ReturnType<typeof commerce.select> }> = {
  id: "ai-app",
  label: tr("AI 助手"),
  icon: "message",
  kind: "tool",
  needsIntent: true,
  keywords: /(ai ?助手|助手|聊天|对话|chat|agent|copilot|机器人|assistant|アシスタント|チャット|asistente|conversaci[oó]n)/i,
  // works without data; with an orders dataset the app gets real Orders and Reports screens
  select: (ps) => ({ shop: commerce.select(ps) }),
  build(b, s) {
    const shop = s.shop;
    const nav = [
      { label: tr("助手"), value: "chat", icon: "message" },
      ...(shop ? [{ label: tr("订单"), value: "orders", icon: "cart" }, { label: tr("报表"), value: "reports", icon: "chart" }] : []),
      { label: tr("自动任务"), value: "runs", icon: "layers" },
    ];
    const side = b.el("AppSidebar", { product: tr("茶路"), user: tr("王敏"), sections: [{ items: nav }, { title: tr("设置"), items: [{ label: tr("团队"), value: "team", icon: "users" }] }] });
    const chat = b.el("ChatThread", {
      title: tr("店铺助手"),
      suggestions: [tr("上周退款为什么变多了？"), tr("帮我写一条新品通知"), tr("哪些商品快缺货了？")],
      messages: [
        { role: "user", text: tr("这周哪个渠道卖得最好？") },
        { role: "assistant", text: tr("这周天猫最好，销售额 ¥18,420，占 46%；京东 ¥9,860 排第二。小红书虽然只有 ¥2,100，但比上周涨了 38%，主要来自周三那篇种草笔记。"), tools: [{ name: "query_orders", detail: "range: 2026-12-01..07\ngroup_by: channel\nrows: 96", status: "ok" }], sources: [{ title: tr("订单表 · 12 月第 1 周") }, { title: tr("小红书笔记 #1204") }] },
      ],
    });
    const screens: { value: string; label: string; el: string }[] = [{ value: "chat", label: tr("助手"), el: b.el("Screen", {}, [chat]) }];
    if (shop) {
      const src = shop.ds.name;
      const cols = [
        shop.id && { field: shop.id, label: tr("订单号") },
        { field: shop.time, label: tr("时间"), format: "date" },
        shop.customer && { field: shop.customer, label: tr("客户") },
        shop.channel && { field: shop.channel, label: tr("渠道") },
        shop.status && { field: shop.status, label: tr("状态") },
        { field: shop.amt, label: tr("金额"), format: "currency" },
      ].filter(Boolean);
      screens.push({
        value: "orders",
        label: tr("订单"),
        el: b.el("Screen", { title: tr("订单") }, [
          b.row([12, b.el("StatGroup", { source: src, items: [metricById("ecom.gmv")!.bind(shop.ds) ?? { label: tr("销售额"), field: shop.amt, agg: "sum", format: "currency" }, { label: tr("订单数"), agg: "count", format: "integer" }, metricById("ecom.refund_rate")!.bind(shop.ds)].filter(Boolean) })]),
          b.row([12, b.el("DataTable", { title: tr("最近订单"), source: src, columns: cols, sort: { field: shop.time, desc: true }, pageSize: 10 })]),
        ]),
      });
      screens.push({
        value: "reports",
        label: tr("报表"),
        el: b.el("Screen", { title: tr("报表") }, [
          b.row([12, b.el("LineChart", { title: tr("每日销售额"), source: src, x: shop.time, y: [shop.amt], labels: [tr("销售额")], bucket: "day", agg: "sum", format: "currency" })]),
          ...(shop.channel ? [b.row([12, b.el("BarList", { title: tr("渠道"), source: src, category: shop.channel, value: shop.amt, agg: "sum", format: "currency", limit: 6 })])] : []),
        ]),
      });
    }
    const run = b.el("AgentRun", { title: tr("每周一自动生成周报"), steps: [{ label: tr("读取本周订单"), tool: "query_orders", detail: "rows: 96" }, { label: tr("对比上周"), tool: "compare_periods", detail: "+6.8%" }, { label: tr("找出异常日"), tool: "detect_anomalies", detail: tr("12-03 偏低：新宿店") }, { label: tr("写摘要"), tool: "draft_summary" }, { label: tr("发到团队频道"), tool: "post_message" }], result: tr("周报已发到 #运营，3 人已读") });
    const check = b.el("Checklist", { title: tr("让助手更懂你的店"), items: [{ label: tr("连接订单数据"), detail: tr("Shopify 或数据库"), done: !!shop }, { label: tr("上传商品说明"), detail: tr("助手回答商品问题时会引用"), action: tr("上传") }, { label: tr("设定回复语气"), action: tr("去设置") }, { label: tr("邀请客服同事"), detail: tr("可以只给看对话的权限") }] });
    screens.push({ value: "runs", label: tr("自动任务"), el: b.el("Screen", { title: tr("自动任务") }, [b.row([7, run], [5, check])]) });
    const body = b.el("Screens", { screens: screens.map(({ value, label }) => ({ value, label })) }, screens.map((x) => x.el));
    return b.el("Page", { title: tr("助手"), subtitle: tr("问数据、写文案、跑定时任务"), actions: [{ label: tr("新对话"), primary: true }] }, [b.row([3, side], [9, body])]);
  },
};

// ───────────────────────── 排班 / 日程 ─────────────────────────
export const schedule: Recipe<{}> = {
  id: "schedule",
  label: tr("日程"),
  icon: "calendar",
  kind: "tool",
  needsIntent: true,
  // customer-facing booking ("诊所在线预约") belongs to the booking recipe, not to staff scheduling
  keywords: /^(?!.*(挂号|门诊|诊所|牙科|医院预约|理发|美发|美容|美甲|按摩|订位|餐厅预约|顾客预约|在线预约|网上预约|预约页|salon|clinic|dentist|reservation|appointment|クリニック|美容室|予約ページ|ネット予約|cl[ií]nica|dentista|peluquer[ií]a|sal[oó]n de belleza|reserva online|reservas online|pedir cita|reservar mesa|citas online)).*(日程|排班|预约|日历|会议|calendar|schedule|booking|シフト|予約|turnos|cuadrante|agenda|calendario)/i,
  select: () => ({}),
  build(b) {
    const cal = b.el("WeekCalendar", { title: tr("本周排班"), today: 2, events: [{ title: tr("新宿店早班"), day: 0, start: 9, end: 13, who: tr("佐藤"), tone: "a" }, { title: tr("供应商会议"), day: 1, start: 14, end: 15.5, tone: "b" }, { title: tr("新宿店晚班"), day: 2, start: 13, end: 18, who: tr("铃木"), tone: "a" }, { title: tr("盘点"), day: 2, start: 9.5, end: 11, tone: "c" }, { title: tr("新品拍摄"), day: 3, start: 10, end: 12.5, tone: "b" }, { title: tr("涩谷店早班"), day: 3, start: 9, end: 13, who: tr("高桥"), tone: "a" }, { title: tr("周会"), day: 4, start: 16, end: 17, tone: "c" }] });
    const form = b.el("SlideOver", { trigger: tr("新建日程"), title: tr("新建日程"), fields: [{ label: tr("标题"), required: true, placeholder: tr("例如：新宿店早班") }, { label: tr("日期"), type: "select", options: [tr("周一"), tr("周二"), tr("周三"), tr("周四"), tr("周五")] }, { label: tr("负责人"), placeholder: tr("名字") }, { label: tr("备注"), type: "textarea" }], submit: tr("保存") });
    const notes = b.el("NotificationCenter", { items: [{ id: "1", title: tr("铃木申请换班"), body: tr("周三晚班 → 周四早班"), time: tr("10 分钟前"), icon: "calendar", unread: true }, { id: "2", title: tr("盘点提醒"), body: tr("周三 9:30"), time: tr("1 小时前"), icon: "package", unread: true }] });
    return b.el("Page", { title: tr("排班"), subtitle: tr("12 月第 2 周") }, [b.row([9, form], [3, notes]), b.row([12, cal])]);
  },
};


// ───────────────────────── 表单页：报名 / 联系 / 申请 ─────────────────────────
export const formPage: Recipe<Record<string, never>> = {
  id: "form",
  label: tr("表单"),
  icon: "edit",
  kind: "content",
  needsIntent: true,
  keywords: /(报名|联系我们|表单|问卷|申请|留言|反馈表|contact|form|survey|apply|申し込み|お問い合わせ|アンケート|formulario|encuesta|inscripci[oó]n|contacto|opini[oó]n)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const survey = /(问卷|调查|survey|アンケート|反馈)/i.test(intent);
    const fields = survey
      ? [{ label: tr("你主要用它做什么"), kind: "radio", options: [tr("日常工作"), tr("偶尔查一下"), tr("还在试用")], required: true }, { label: tr("满意程度（1–10）"), kind: "number", min: 1, max: 10, required: true }, { label: tr("最想改进的一点"), kind: "textarea", hint: tr("一两句话就够") }, { label: tr("可以联系我追问"), kind: "checkbox" }, { label: tr("邮箱"), kind: "email", hint: tr("只在勾选上面一项时需要") }]
      : [{ label: tr("称呼"), required: true }, { label: tr("邮箱"), kind: "email", required: true }, { label: tr("公司或团队") }, { label: tr("想聊什么"), kind: "select", options: [tr("了解产品"), tr("报价"), tr("技术支持"), tr("合作")], required: true }, { label: tr("详细说明"), kind: "textarea" }, { label: tr("同意按隐私政策处理这些信息"), kind: "checkbox", required: true }];
    const form = b.el("Form", { title: survey ? tr("使用反馈") : tr("联系我们"), description: survey ? tr("大约 2 分钟。") : tr("工作日 24 小时内回复。"), fields, submit: survey ? tr("提交反馈") : tr("发送"), success: survey ? tr("收到了，谢谢。") : tr("收到了，我们会尽快回复。") });
    const side = b.el("KeyValue", { title: survey ? tr("关于这份问卷") : tr("其他联系方式"), items: survey ? [{ label: tr("用途"), value: tr("只用于改进产品") }, { label: tr("匿名"), value: tr("不留邮箱就是匿名") }] : [{ label: tr("邮箱"), value: "hello@example.com" }, { label: tr("回复时间"), value: tr("工作日 24 小时内") }] });
    return b.el("Page", { title: survey ? tr("使用反馈") : tr("联系我们") }, [b.row([8, form], [4, side])]);
  },
};

// ───────────────────────── 顾客预约（诊所、美发、餐厅、咨询） ─────────────────────────
export const booking: Recipe<Record<string, never>> = {
  id: "booking",
  label: tr("顾客预约"),
  icon: "calendar",
  kind: "content",
  needsIntent: true,
  keywords: /(挂号|门诊|诊所|牙科|医院预约|理发|美发|美容|美甲|按摩|订位|餐厅预约|顾客预约|在线预约|网上预约|预约页|salon|clinic|dentist|reservation|appointment|クリニック|美容室|予約ページ|ネット予約|cl[ií]nica|dentista|peluquer[ií]a|sal[oó]n de belleza|reserva online|reservas online|pedir cita|reservar mesa|citas online)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const salon = /(理发|美发|美容|美甲|按摩|salon|美容室)/i.test(intent);
    const table = /(订位|餐厅|reservation)/i.test(intent) && !/(诊|医|clinic|dentist)/i.test(intent);
    const who = salon ? tr("发型师") : table ? "" : tr("医生");
    const slots = table ? ["17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"] : ["09:30", "10:00", "10:30", "11:00", "11:30", "14:00", "14:30", "15:00", "15:30", "16:00"];
    const pick = b.el("BookingSlots", {
      title: table ? tr("选日期和时间") : tr("选时间"),
      duration: table ? 90 : salon ? 60 : 15,
      days: [
        { label: tr("今天"), date: "12/11", slots, taken: slots.filter((_, i) => i % 3 !== 2) },
        { label: tr("明天"), date: "12/12", slots, taken: [slots[1], slots[4]] },
        { label: tr("周六"), date: "12/13", slots: slots.slice(0, 5), taken: slots.slice(0, 5) },
        { label: tr("周一"), date: "12/15", slots, taken: [] },
      ],
      note: table ? tr("超过 15 分钟没到，座位会让给其他客人。改约请打电话。") : salon ? tr("改约或取消请提前一天。") : tr("请提前 10 分钟到，带上保险证和正在吃的药。改约或取消请提前一天。"),
      confirm: table ? tr("确认订位") : tr("确认预约"),
      contact: true,
    });
    const info = b.el("KeyValue", {
      title: table || salon ? tr("店铺信息") : tr("诊所信息"),
      items: [
        { label: tr("地址"), value: tr("东京都 世田谷区 三轩茶屋 2-14-3") },
        { label: tr("电话"), value: "03-1234-5678" },
        { label: tr("营业时间"), value: table ? tr("17:00–23:00，周二休息") : tr("9:00–12:00 / 14:00–18:00，周日休息") },
        { label: tr("支付"), value: tr("现金、信用卡、交通卡") },
      ],
    });
    const faq = table
      ? [{ q: tr("几个人可以订？"), a: tr("1–8 位。9 位以上请打电话。") }, { q: tr("可以带小孩吗？"), a: tr("可以，有儿童椅。") }]
      : salon
      ? [{ q: tr("第一次来要准备什么？"), a: tr("不用准备。可以带想要的发型照片。") }, { q: tr("迟到了怎么办？"), a: tr("超过 15 分钟可能要改时间，请提前打电话。") }, { q: tr("可以指定发型师吗？"), a: tr("可以，告诉前台就行。没有指定的话由店里安排。") }]
      : [{ q: tr("第一次来要带什么？"), a: tr("保险证、正在吃的药或药袋。有以前的检查结果也带上。") }, { q: tr("可以只做健康咨询吗？"), a: tr("可以，选内科的时间就行。") }, { q: tr("预约了还要排队吗？"), a: tr("按预约时间叫号，一般等 10 分钟以内。") }];
    const rows = [b.row([8, pick], [4, info])];
    // a table booking needs the party size; the stepper keeps it within what can be booked online (the FAQ says 1–8)
    if (table) rows.unshift(b.row([12, b.el("Quantity", { label: tr("人数"), value: 2, min: 1, max: 8, unit: tr("位") })]));
    if (who) {
      const people = salon
        ? [{ name: tr("高桥 翔"), role: tr("店长"), note: tr("擅长短发、男士理发"), available: true }, { name: tr("林 美玲"), role: tr("发型师"), note: tr("可以用中文"), available: true }, { name: tr("伊藤 葵"), role: tr("发型师"), note: tr("烫染"), available: false }]
        : [{ name: tr("田中 健"), role: tr("内科"), note: tr("周一、三、五上午"), available: true }, { name: tr("李 静"), role: tr("小儿科"), note: tr("可以用中文"), available: true }, { name: tr("佐藤 由美"), role: tr("皮肤科"), note: tr("周二、四"), available: false }];
      rows.push(b.row([5, b.el("PeopleList", { title: who, people })], [7, b.el("Accordion", { title: tr("常见问题"), items: faq })]));
    } else rows.push(b.row([12, b.el("Accordion", { title: tr("常见问题"), items: faq })]));
    return b.el("Page", { title: table ? tr("订位") : salon ? tr("预约") : tr("网上预约"), subtitle: tr("选好时间，留下姓名和电话就订好了") }, rows);
  },
};

// ───────────────────────── 订单详情（一条记录的详情页） ─────────────────────────
export const orderDetail: Recipe<Record<string, never>> = {
  id: "order-detail",
  label: tr("订单详情"),
  icon: "receipt",
  kind: "tool",
  needsIntent: true,
  keywords: /(订单详情|订单页|单个订单|发货详情|order detail|order page|注文詳細|detalles? del pedido)/i,
  select() {
    return {};
  },
  build(b) {
    const head = b.el("RecordHeader", {
      title: tr("订单 · 林女士"), id: "SO240417", status: { label: tr("已发货"), tone: "info" },
      meta: [{ label: tr("下单时间"), value: "2026-12-08 21:14" }, { label: tr("金额"), value: money(836) }, { label: tr("渠道"), value: tr("官网") }, { label: tr("支付"), value: tr("信用卡") }],
    });
    const log = b.el("Timeline", { title: tr("处理记录"), source: "order_events", date: "at", label: "event", detail: "detail", actor: "by" });
    const ship = b.el("KeyValue", { title: tr("收货信息"), items: [{ label: tr("收货人"), value: tr("林女士") }, { label: tr("电话"), value: "138 **** 2207" }, { label: tr("地址"), value: tr("浙江省 杭州市 西湖区 文三路 90 号") }, { label: tr("快递"), value: tr("顺丰 SF1408 2231 9054") }, { label: tr("送达"), value: tr("改约周六") }] });
    const items = b.el("KeyValue", { title: tr("商品"), items: [{ label: tr("正山小种 250g × 2"), value: money(576) }, { label: tr("陶瓷盖碗 × 1"), value: money(260) }, { label: tr("运费"), value: money(0) }, { label: tr("合计"), value: money(836) }] });
    const files = b.el("FileList", { title: tr("附件"), files: [{ name: tr("发票-SO240417.pdf"), size: 182000, updated: "2026-12-09", owner: tr("系统") }, { name: tr("快递面单.pdf"), size: 64000, updated: "2026-12-09", owner: tr("王敏") }] });
    return b.el("Page", { title: tr("订单详情"), subtitle: "SO240417" }, [
      b.row([12, b.el("Breadcrumb", { items: [tr("订单"), "SO240417"] })]),
      b.row([12, head]),
      b.row([8, log], [4, ship]),
      b.row([7, items], [5, files]),
    ]);
  },
};

// ───────────────────────── 设置页 ─────────────────────────
export const settingsPage: Recipe<Record<string, never>> = {
  id: "settings",
  label: tr("设置"),
  icon: "settings",
  kind: "tool",
  needsIntent: true,
  keywords: /(设置页|账号设置|个人设置|偏好设置|设置中心|settings|preferences|設定画面|アカウント設定|ajustes|preferencias|configuraci[oó]n)/i,
  select() {
    return {};
  },
  build(b) {
    const profile = b.el("Form", {
      title: tr("个人资料"), description: tr("改完点保存。邮箱改了以后要重新确认。"),
      fields: [
        { label: tr("显示名称"), required: true },
        { label: tr("邮箱"), kind: "email", required: true },
        { label: tr("时区"), kind: "select", options: ["Asia/Tokyo（UTC+9）", "Asia/Shanghai（UTC+8）", "UTC"], required: true },
        { label: tr("界面语言"), kind: "radio", options: LANG_NAMES },
      ],
      submit: tr("保存"), success: tr("已保存"),
    });
    const notify = b.el("SettingsList", { title: tr("通知"), items: [
      { key: "mail_daily", label: tr("每日摘要邮件"), detail: tr("早上 8 点发前一天的汇总"), on: true },
      { key: "mail_alert", label: tr("异常提醒"), detail: tr("检查出错误时马上发邮件"), on: true },
      { key: "push", label: tr("手机推送"), detail: tr("需要先装手机应用"), on: false },
    ] });
    const privacy = b.el("SettingsList", { title: tr("隐私"), items: [
      { key: "share_stats", label: tr("匿名使用统计"), detail: tr("帮助我们改进，不包含页面内容"), on: false },
      { key: "public_profile", label: tr("团队成员能看到我的邮箱"), on: true },
    ] });
    const account = b.el("KeyValue", { title: tr("账号"), items: [{ label: tr("套餐"), value: tr("免费（每天 5 次检查）") }, { label: tr("注册时间"), value: "2026-11-02" }, { label: tr("登录方式"), value: tr("邮箱 + 密码") }] });
    return b.el("Page", { title: tr("设置") }, [b.row([8, profile], [4, account]), b.row([6, notify], [6, privacy])]);
  },
};

// ───────────────────────── 客户详情 ─────────────────────────
export const customerDetail: Recipe<Record<string, never>> = {
  id: "customer-detail",
  label: tr("客户详情"),
  icon: "company",
  kind: "tool",
  needsIntent: true,
  keywords: /(客户详情|客户页|客户档案|单个客户|customer detail|customer profile|顧客詳細|取引先詳細|detalles? del cliente|ficha del cliente)/i,
  select() {
    return {};
  },
  build(b) {
    const head = b.el("RecordHeader", {
      title: tr("青木设计"), id: "C-1042", status: { label: tr("合同审核中"), tone: "warn" },
      meta: [{ label: tr("负责人"), value: tr("王敏") }, { label: tr("预计金额"), value: tr("¥ 86,400 / 年") }, { label: tr("预计成交"), value: "2026-12-20" }, { label: tr("行业"), value: tr("设计事务所，32 人") }],
    });
    const log = b.el("Timeline", { title: tr("跟进记录"), source: "customer_events", date: "at", label: "event", detail: "detail", actor: "by" });
    const people = b.el("PeopleList", { title: tr("对方联系人"), people: [{ name: tr("青木 遥"), role: tr("设计总监"), note: tr("决策人") }, { name: tr("中村 悠"), role: tr("财务"), note: tr("关心发票和分期") }] });
    const deal = b.el("KeyValue", { title: tr("这一单"), items: [{ label: tr("方案"), value: tr("团队版 · 20 席") }, { label: tr("报价"), value: tr("年付 ¥ 86,400") }, { label: tr("对方的顾虑"), value: tr("预算偏紧，想分两期") }, { label: tr("下一步"), value: tr("12/12 前确认付款条款") }] });
    const files = b.el("FileList", { title: tr("合同和报价"), files: [{ name: tr("报价单-青木设计.pdf"), size: 214000, updated: "2026-11-20", owner: tr("李哲") }, { name: tr("合同草案-v2.docx"), size: 96000, updated: "2026-12-09", owner: tr("赵一") }] });
    return b.el("Page", { title: tr("客户详情"), subtitle: tr("青木设计") }, [
      b.row([12, b.el("Breadcrumb", { items: [tr("客户"), tr("青木设计")] })]),
      b.row([12, head]),
      b.row([8, log], [4, people]),
      b.row([7, deal], [5, files]),
    ]);
  },
};

// ───────────────────────── 文件管理 ─────────────────────────
export const files: Recipe<Record<string, never>> = {
  id: "files", label: tr("文件"), icon: "folder", kind: "tool", needsIntent: true,
  keywords: /(文件管理|文件库|网盘|共享文件|附件库|资料库|file manager|shared files|documents library|ファイル管理|共有ファイル|gestor de archivos|archivos compartidos|biblioteca de documentos)/i,
  select() { return {}; },
  build(b) {
    const d = (t: string) => defaultProps(t, {} as never);
    return b.el("Page", { title: tr("文件") }, [
      b.row([7, b.el("SearchBox", { label: tr("找文件"), placeholder: tr("输入文件名"), options: (d("BulkList").items as { label: string; detail?: string }[]).map((x) => ({ label: x.label, detail: x.detail })) })], [5, b.el("Upload", d("Upload"))]),
      b.row([12, b.el("BulkList", d("BulkList"))]),
      // the count is the list's own: a page that lists six files does not say there are 128
      b.row([12, b.el("Pagination", { total: (d("BulkList").items as unknown[]).length, pageSize: 20, page: 1, sizes: [20, 50, 100], noun: tr("个文件") })]),
    ]);
  },
};

// ───────────────────────── 验证码 ─────────────────────────
export const verify: Recipe<Record<string, never>> = {
  id: "verify", label: tr("验证"), icon: "security", kind: "tool", needsIntent: true,
  keywords: /(验证码|两步验证|二次验证|短信验证|登录验证|verification code|one-time code|two-factor|2fa|otp|認証コード|二段階認証|c[oó]digo de verificaci[oó]n|verificaci[oó]n en dos pasos)/i,
  select() { return {}; },
  build(b) {
    return b.el("Page", { title: tr("验证身份"), subtitle: tr("我们给你的手机发了一条短信") }, [
      b.row([6, b.el("CodeInput", defaultProps("CodeInput", {} as never))], [6, b.el("Accordion", { title: tr("收不到验证码？"), items: [{ q: tr("等了一分钟还没收到"), a: tr("点“重新发送验证码”。短信有时会晚一两分钟。") }, { q: tr("换了手机号"), a: tr("用注册邮箱登录，在“设置”里改手机号。") }] })]),
    ]);
  },
};

// ───────────────────────── 评价 ─────────────────────────
export const reviews: Recipe<Record<string, never>> = {
  id: "reviews", label: tr("评价"), icon: "star", kind: "commerce", needsIntent: true,
  keywords: /(评价页|顾客评价|用户评价|口碑|评分页|星级|reviews page|customer reviews|ratings|レビュー|口コミ|opiniones|rese[nñ]as|valoraciones)/i,
  select() { return {}; },
  build(b) {
    return b.el("Page", { title: tr("顾客评价") }, [
      // no review data came with the request: the page starts at zero reviews rather than showing counts nobody gave
      b.row([5, b.el("Rating", { ...defaultProps("Rating", {} as never), counts: [0, 0, 0, 0, 0] })], [7, b.el("ChoiceGroup", { title: tr("只看"), mode: "multiple", layout: "chips", options: [{ label: tr("带照片") }, { label: tr("最近一个月") }, { label: tr("5 星") }, { label: tr("3 星以下") }] })]),
      b.row([12, b.el("Pagination", { total: 0, pageSize: 10, page: 1, noun: tr("条评价") })]),
    ]);
  },
};

// ───────────────────────── 购物车和付款 ─────────────────────────
export const cart: Recipe<Record<string, never>> = {
  id: "cart", label: tr("购物车"), icon: "cart", kind: "commerce", needsIntent: true,
  keywords: /(购物车|结账|结算页|付款页|下单页|收银台|shopping cart|\bcart\b|checkout|カート|購入手続き|レジ|carrito|finalizar compra)/i,
  select() { return {}; },
  build(b) {
    const cartProps = defaultProps("Cart", {} as never) as { items: { price: number; qty?: number }[]; shipping?: number; freeShippingAt?: number };
    // the amount to pay is worked out from the cart beside it, so the two always agree
    const goods = cartProps.items.reduce((a, x) => a + x.price * (x.qty ?? 1), 0);
    const total = goods + (cartProps.freeShippingAt != null && goods >= cartProps.freeShippingAt ? 0 : cartProps.shipping ?? 0);
    return b.el("Page", { title: tr("购物车") }, [b.row([7, b.el("Cart", cartProps)], [5, b.el("Checkout", { ...defaultProps("Checkout", {} as never), total })])]);
  },
};

// ───────────────────────── 后台：成员、权限、操作记录 ─────────────────────────
export const admin: Recipe<{ users: DatasetProfile; role?: string; status?: string; seen?: string; email?: string; name: string; log?: DatasetProfile }> = {
  id: "admin",
  label: tr("后台"),
  icon: "security",
  kind: "tool",
  needsIntent: true,
  keywords: /(后台|用户管理|成员管理|权限|角色|审计|操作日志|admin|user management|permissions?|roles?|audit|管理画面|権限|監査ログ|administraci[oó]n|permisos|roles de usuario|auditor[ií]a)/i,
  select(ps) {
    const users = ps.find((p) => named(p, /member|user|成员|用户/) && p.fields.some((f) => /role|角色/i.test(f.name)));
    if (!users) return null;
    const log = ps.find((p) => named(p, /audit|log|日志/) && has(p, "date"));
    return { users, role: named(users, /role|角色/), status: named(users, /status|状态/), seen: named(users, /seen|last|最近/), email: named(users, /mail|邮箱/), name: named(users, /^name$|名字|姓名/) ?? pick(users, "person") ?? users.fields[0].name, log };
  },
  build(b, s) {
    const src = s.users.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: tr("搜索名字、邮箱") })]));
    const table = b.el("DataTable", {
      title: tr("成员"),
      source: src,
      columns: [{ field: s.name, label: tr("名字") }, s.email && { field: s.email, label: tr("邮箱") }, s.role && { field: s.role, label: tr("角色") }, s.status && { field: s.status, label: tr("状态") }, s.seen && { field: s.seen, label: tr("最近登录"), format: "date" }].filter(Boolean),
      pageSize: 10,
    });
    kids.push(s.role ? b.row([8, table], [4, b.el("BarList", { title: tr("按角色"), source: src, category: s.role, agg: "count", value: s.name, format: "integer" })]) : b.row([12, table]));
    if (s.log) {
      const date = pick(s.log, "date")!;
      kids.push(b.row([12, b.el("Timeline", { title: tr("操作记录"), source: s.log.name, date, label: pick(s.log, "text", /action|操作/) ?? s.log.fields[1].name, limit: 10 })]));
    }
    return b.el("Page", { title: tr("成员和权限"), subtitle: tr("{n} 位成员", { n: s.users.rows }), actions: [{ label: tr("邀请成员"), primary: true }] }, kids);
  },
};


// ───────────────────────── 登录 / 注册（页面类型参考：Refero 的 Log In、Sign Up） ─────────────────────────
export const signin: Recipe<Record<string, never>> = {
  id: "signin",
  label: tr("登录和注册"),
  icon: "user",
  kind: "tool",
  needsIntent: true,
  keywords: /(登录页|登录界面|登入|注册页|注册界面|注册账号|sign[ -]?in|log[ -]?in|sign[ -]?up|ログイン|新規登録|サインイン|iniciar sesi[oó]n|registro de cuenta|crear cuenta)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const up = /(注册|sign[ -]?up|新規登録|crear cuenta|registro)/i.test(intent);
    // signing in: a plain password field (no rules shown, the browser may fill it); signing up: a new password with its
    // one rule, which the form checks before sending. Nothing is invented: no product name, no "trusted by" line.
    const form = up
      ? b.el("Form", { title: tr("创建账号"), fields: [
          { label: tr("称呼"), required: true },
          { label: tr("邮箱"), kind: "email", required: true },
          { label: tr("密码"), name: "new-password", kind: "password", required: true, min: 8, hint: tr("至少 8 位") },
          { label: tr("同意服务条款和隐私政策"), kind: "checkbox", required: true },
        ], submit: tr("创建账号"), success: tr("账号已创建。确认邮件已发到你的邮箱。") })
      : b.el("Form", { title: tr("登录账号"), fields: [
          { label: tr("邮箱"), kind: "email", required: true },
          { label: tr("密码"), kind: "password", required: true },
        ], submit: tr("登录账号"), success: tr("已登录。") });
    const other = b.el("KeyValue", { title: up ? tr("已经有账号") : tr("还没有账号"), items: up
      ? [{ label: tr("登录账号"), value: tr("用注册时的邮箱和密码") }]
      : [{ label: tr("注册"), value: tr("用邮箱创建一个账号") }, { label: tr("忘了密码"), value: tr("按邮箱重设") }] });
    return b.el("Page", { title: up ? tr("注册") : tr("登录账号") }, [b.row([6, form], [6, other])]);
  },
};

// ───────────────────────── 定价（只放请求里写明的价格） ─────────────────────────
/** plans written into the request ("免费版 0，专业版 49 元/月，团队版 199 元/月"): name, monthly price, currency (ISO code) */
export function plansFrom(intent: string): { plans: { id: string; name: string; monthly: number }[]; currency: string } {
  const body = intent.replace(/^[^:：]*[:：]/, "");
  const plans: { id: string; name: string; monthly: number }[] = []; let currency = "";
  for (const part of body.split(/[，,；;、\n]/)) {
    const m = part.trim().match(/^(.{1,16}?)\s*[:：]?\s*([¥￥$€])?\s*(\d+(?:\.\d+)?)\s*(元|円|日元|美元|欧元|dollars?|euros?|€|\$)?\s*(?:\/|每|一个|a|per)?\s*(?:月|month|mo|ヶ月|mes)?\s*$/i);
    if (!m) continue;
    const name = m[1].replace(/^(和|及|还有|and|y)\s*/i, "").trim(); if (!name || /^\d/.test(name)) continue;
    const c = m[2] ?? m[4] ?? ""; // an ISO code (the plan picker formats with Intl); a bare ¥ is yuan unless the request is written in Japanese
    if (c && !currency) currency = /円|日元/.test(c) || (/[¥￥]/.test(c) && /[\u3040-\u30ff]/.test(intent)) ? "JPY" : /元|[¥￥]/.test(c) ? "CNY" : /\$|美元|dollar/i.test(c) ? "USD" : /€|欧元|euro/i.test(c) ? "EUR" : "";
    plans.push({ id: `p${plans.length + 1}`, name, monthly: Number(m[3]) });
  }
  return { plans: plans.slice(0, 4), currency };
}
export const pricing: Recipe<Record<string, never>> = {
  id: "pricing",
  label: tr("定价"),
  icon: "tag",
  kind: "marketing",
  needsIntent: true,
  keywords: /(定价页|价格页|价目页|套餐页|收费标准|pricing page|pricing|plans and pricing|料金ページ|料金プラン|p[aá]gina de precios|planes y precios)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const { plans, currency } = plansFrom(intent);
    // the prices are the page: with two or more written into the request they are shown as plans to pick from; with
    // fewer, the page says what is missing instead of making prices up
    const body = plans.length >= 2
      ? b.el("PlanPicker", { title: tr("选一个套餐"), ...(currency ? { currency } : {}), plans: plans.map((p) => ({ ...p, features: [] })), cta: tr("选这个") })
      : b.el("AxEmptyState", { title: tr("还没有价格"), description: tr("在请求里写上每个套餐的名字和月价，比如“免费版 0，专业版 49 元/月，团队版 199 元/月”，页面就会按这些价格排出来。") });
    return b.el("Page", { title: tr("定价") }, [b.row([12, body])]);
  },
};

// ───────────────────────── 404 ─────────────────────────
export const notFound: Recipe<Record<string, never>> = {
  id: "not-found",
  label: tr("找不到页面"),
  icon: "search",
  kind: "content",
  needsIntent: true,
  keywords: /(404|找不到页面|页面不存在|page not found|not found page|ページが見つかりません|p[aá]gina no encontrada)/i,
  select() {
    return {};
  },
  build(b) {
    // what happened and what to do next, in the visitor's words; no joke, no illustration standing in for an answer
    const empty = b.el("AxEmptyState", { title: tr("找不到这个页面"), description: tr("地址可能打错了，或者这个页面已经移走或删掉。可以回到首页，或者用搜索找。") });
    const search = b.el("SearchBox", { label: tr("搜索这个网站"), placeholder: tr("输入要找的内容"), options: [] });
    return b.el("Page", { title: tr("找不到页面"), actions: [{ label: tr("回到首页"), primary: true }] }, [b.row([8, empty], [4, search])]);
  },
};

// ───────────────────────── 只用请求写下的条目：博客、关于、招聘、付费墙 ─────────────────────────
/** the things a request lists after its colon ("招聘页：前端工程师（东京，全职），设计师（远程）"): each a name and the
 * detail written with it, in the person's own words; nothing is added */
export function itemsFrom(intent: string): { name: string; detail: string }[] {
  const i = intent.search(/[:：]/); if (i < 0) return [];
  const out: { name: string; detail: string }[] = [];
  for (const raw of intent.slice(i + 1).split(/[，,；;、\n]+(?![^（(]*[）)])/)) {
    const t = raw.trim().replace(/[。.]$/, ""); if (!t) continue;
    const m = t.match(/^(.+?)\s*[（(](.+)[）)]$/) ?? t.match(/^(.+?)\s*(?:——|—|–| - |：|:)\s*(.+)$/);
    out.push(m ? { name: m[1].trim(), detail: m[2].trim() } : { name: t, detail: "" });
  }
  return out.slice(0, 10);
}
const askFor = (b: SpecBuilder, title: string, example: string) => b.el("AxEmptyState", { title, description: example });

export const blog: Recipe<Record<string, never>> = {
  id: "blog",
  label: tr("博客"),
  icon: "edit",
  kind: "content",
  needsIntent: true,
  keywords: /(博客|文章列表|文章页|blog|ブログ|記事一覧)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const posts = itemsFrom(intent);
    // the titles are the person's; no dates, authors or reading times are made up
    const body = posts.length
      ? b.el("PostList", { title: tr("文章"), posts: posts.map((p) => ({ title: p.name, ...(p.detail ? { note: p.detail } : {}) })) })
      : askFor(b, tr("还没有文章"), tr("在请求里写上文章标题，比如“博客：我们为什么只用当季的豆子，开店第一年学到的三件事”，页面会按这些标题排出来。"));
    return b.el("Page", { title: tr("博客") }, [b.row([12, body])]);
  },
};

export const about: Recipe<Record<string, never>> = {
  id: "about",
  label: tr("关于"),
  icon: "company",
  kind: "content",
  needsIntent: true,
  keywords: /(关于我们|关于页|公司介绍|团队介绍|about us|about page|会社概要|私たちについて|sobre nosotros|qui[eé]nes somos)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const facts = itemsFrom(intent).filter((f) => f.detail);
    const body = facts.length
      ? b.el("KeyValue", { title: tr("关于我们"), items: facts.map((f) => ({ label: f.name, value: f.detail })) })
      : askFor(b, tr("还没有介绍"), tr("在请求里写上要介绍的事，一项一行或用逗号分开，比如“关于我们：成立：2019 年，地点：大阪，做什么：手工皮具”。"));
    return b.el("Page", { title: tr("关于我们") }, [b.row([facts.length ? 8 : 12, body], ...(facts.length ? [[4, b.el("Form", { title: tr("联系我们"), fields: [{ label: tr("邮箱"), kind: "email", required: true }, { label: tr("想聊什么"), kind: "textarea", required: true }], submit: tr("发送"), success: tr("收到了，我们会尽快回复。") })] as [number, string]] : []))]);
  },
};

export const careers: Recipe<Record<string, never>> = {
  id: "careers",
  label: tr("招聘"),
  icon: "user",
  kind: "content",
  needsIntent: true,
  keywords: /(招聘|招人|职位列表|加入我们|careers|jobs page|we.?re hiring|採用|求人|empleo|trabaja con nosotros)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const roles = itemsFrom(intent);
    if (!roles.length) return b.el("Page", { title: tr("招聘") }, [b.row([12, askFor(b, tr("还没有职位"), tr("在请求里写上职位，括号里写地点和形式，比如“招聘：前端工程师（东京，全职），设计师（远程，兼职）”。"))])]);
    const list = b.el("KeyValue", { title: tr("在招的职位"), items: roles.map((r) => ({ label: r.name, value: r.detail || "—" })) });
    const apply = b.el("Form", { title: tr("申请"), fields: [
      { label: tr("称呼"), required: true },
      { label: tr("邮箱"), kind: "email", required: true },
      { label: tr("申请的职位"), kind: "select", options: roles.map((r) => r.name).slice(0, 12), required: true },
      { label: tr("作品或简历链接"), hint: tr("一个链接就行") },
      { label: tr("想说的话"), kind: "textarea" },
    ], submit: tr("提交申请"), success: tr("申请已提交。") });
    return b.el("Page", { title: tr("招聘") }, [b.row([5, list], [7, apply])]);
  },
};

export const paywall: Recipe<Record<string, never>> = {
  id: "paywall",
  label: tr("付费墙"),
  icon: "security",
  kind: "marketing",
  needsIntent: true,
  keywords: /(付费墙|会员专享|订阅后可看|付费阅读|paywall|subscribe to read|members only|有料会員|会員限定|muro de pago)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const { plans, currency } = plansFrom(intent);
    // what is behind the wall is said plainly; the prices are only the ones written into the request
    const note = b.el("Alert", { title: tr("后面的内容只给订阅的人看"), message: tr("订阅以后可以读完整篇。"), type: "info" });
    const pick = plans.length >= 2
      ? b.el("PlanPicker", { title: tr("选一个订阅方式"), ...(currency ? { currency } : {}), plans: plans.map((p) => ({ ...p, features: [] })), cta: tr("订阅") })
      : askFor(b, tr("还没有价格"), tr("在请求里写上每个套餐的名字和月价，比如“免费版 0，专业版 49 元/月，团队版 199 元/月”，页面就会按这些价格排出来。"));
    return b.el("Page", { title: tr("订阅后阅读"), actions: [{ label: tr("已经订阅，登录") }] }, [b.row([12, note]), b.row([12, pick])]);
  },
};

/** the person's own table with no scene of its own (chosen on the data page only): what its columns can answer, then every row.
 *  Only things that add up are added up: a unit price, an age or a score is averaged, and says so; money carries no sign,
 *  because the file does not say which */
const anyTable: Recipe = {
  id: "any-table",
  label: tr("看这张表"),
  icon: "table",
  kind: "tool",
  needsIntent: true,
  keywords: /(?!)/,
  select: (ps) => ps[0] ?? null,
  build(b, ds: DatasetProfile) {
    const src = ds.name, date = pick(ds, "date");
    // English and Spanish words whole ("storage_cost" is not an age, "discount" not a count), also inside unitPrice and unit_price
    const said = (name: string, cjk: RegExp, words: string) => cjk.test(name) || new RegExp(`(?<![a-záéíóúñ])(${words})s?(?![a-záéíóúñ])`).test(name.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_\-\s]+/g, " ").toLowerCase());
    const each = (n: string) => said(n, /单价|單價|價格|价格|単価|価格|年龄|年齢|评分|評価|温度|均价|平均|每|单位成本|単位原価/, "price|precio|unit cost|costo? unitario|per|por|avg|average|mean|promedio|media|rate|age|edad|score|rating|temp|temperature|temperatura"), counted = (n: string) => said(n, /数量|件数|个数|個数|库存|在庫|人数|次数|回数/, "qty|quantity|quantitie|count|unit|stock|cantidad|unidad|unidade");
    const nums = ds.fields.filter((f) => ["currency", "number"].includes(f.kind) && f.distinct > 1);
    const adds = (f: { name: string; kind: string }) => !each(f.name) && (f.kind === "currency" || counted(f.name));
    const lead = nums.find((f) => adds(f) && f.kind === "currency") ?? nums.find(adds), figures = lead ? [lead, ...nums.filter((f) => f !== lead)] : nums, groups = ds.fields.filter((f) => ["category", "status", "person"].includes(f.kind) && f.distinct > 1 && f.distinct <= 40);
    const kids = [b.row([12, b.el("FilterBar", { ...(date ? { periods: ["7d", "30d", "90d", "all"] } : {}), search: true, placeholder: tr("搜索这张表") })])];
    kids.push(b.row([12, b.el("StatGroup", { source: src, items: [
      { label: tr("行数"), agg: "count", format: "integer" },
      ...figures.slice(0, 3).map((f) => ({ label: adds(f) ? tr("{name}合计", { name: f.name }) : tr("{name}平均", { name: f.name }), field: f.name, agg: adds(f) ? "sum" : "avg", format: "number" })),
    ] })]));
    const bars = groups.slice(0, 2).map((f) => b.el("BarList", { title: f.name, source: src, category: f.name, agg: lead ? "sum" : "count", ...(lead ? { value: lead.name } : {}), format: lead ? "number" : "integer", limit: 8 }));
    const line = date && lead && ds.fields.find((f) => f.name === date)!.distinct >= 6 ? b.el("LineChart", { title: tr("{name}走势", { name: lead.name }), source: src, x: date, y: [lead.name], labels: [lead.name], bucket: "day", agg: "sum", format: "number" }) : null;
    if (line && bars.length) { kids.push(b.row([8, line], [4, bars[0]])); if (bars[1]) kids.push(b.row([12, bars[1]])); }
    else if (line) kids.push(b.row([12, line]));
    else if (bars.length) kids.push(bars.length === 2 ? b.row([6, bars[0]], [6, bars[1]]) : b.row([12, bars[0]]));
    const form = (k: string) => (k === "date" ? "date" : k === "status" ? "status" : k === "percent" ? "percent" : k === "currency" || k === "number" ? "number" : undefined);
    kids.push(b.row([12, b.el("DataTable", { title: tr("全部记录"), source: src, columns: ds.fields.slice(0, 8).map((f) => ({ field: f.name, label: f.name, format: form(f.kind) })), ...(date ? { sort: { field: date, desc: true } } : {}), pageSize: 20, ...(ds.fields.length > 8 ? { detail: ds.fields.slice(8, 20).map((f) => f.name) } : {}) })]));
    return b.el("Page", { title: ds.name.replace(/_/g, " "), subtitle: tr("{n} 行", { n: ds.rows.toLocaleString("en-US") }) }, kids);
  },
};

export const recipes: Recipe[] = [signin, pricing, notFound, blog, about, careers, paywall, admin, studio, aiApp, schedule, commerce, saasMetrics, support, tasks, stock, finance, crm, quant, landing, onboarding, formPage, booking, orderDetail, customerDetail, settingsPage, files, verify, reviews, cart, anyTable];
