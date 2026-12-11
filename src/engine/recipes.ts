/**
 * Recipes = page patterns for a scenario. They bind to fields by *kind*
 * (from infer.ts), so the same recipe works on any data with the right shape.
 *
 * Each recipe: keywords (match the user's words) + select (match the data) + build (layout).
 */
import { has, orderStages, pick, pickNamed, type DatasetProfile } from "./infer";
import type { SpecBuilder } from "./spec";
import { metricById } from "./metrics";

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

const LABELS: Record<string, string> = { symbol: "代码", name: "名称", qty: "数量", cost: "成本", last: "现价", weight: "权重", pnl: "浮动盈亏", price: "价格", side: "方向" };
const label = (f: string) => LABELS[f] ?? f;

const signedMoney = (p: DatasetProfile) => p.fields.find((f) => f.kind === "currency" && f.signed);

// ───────────────────────── 收支 / 记账 ─────────────────────────
export const finance: Recipe<{ ds: DatasetProfile; date: string; amt: string; cat?: string; desc?: string; account?: string }> = {
  id: "finance",
  label: "收支",
  icon: "wallet",
  kind: "tool",
  keywords: /(钱|记账|收支|财务|预算|开销|花销|账本|money|budget|finance|expense|家計|支出)/i,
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
    kids.push(b.row([12, b.el("FilterBar", { periods: ["30d", "90d", "ytd", "all"], search: true, placeholder: "搜索备注、分类" })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: "收入", field: s.amt, agg: "sumPositive", format: "currency" },
            { label: "支出", field: s.amt, agg: "sumNegative", format: "currency" },
            { label: "结余", field: s.amt, agg: "sum", format: "currency", tone: "auto" },
            { label: "笔数", agg: "count", format: "integer" },
          ],
        }),
      ]),
    );
    const trend = b.el("LineChart", { title: "每周净收支（累计）", source: src, x: s.date, y: [s.amt], labels: ["结余"], bucket: "week", agg: "sum", cumulative: true, format: "currency" });
    kids.push(
      s.cat
        ? b.row([8, trend], [4, b.el("BarList", { title: "支出去向", source: src, category: s.cat, value: s.amt, agg: "sum", where: { field: s.amt, op: "lt", value: 0 }, absolute: true, format: "currency", limit: 7 })])
        : b.row([12, trend]),
    );
    if (s.ds.rows > 60) kids.push(b.row([12, b.el("MonthGrid", { title: "月度净额", source: src, date: s.date, value: s.amt, agg: "sum", format: "currency" })]));
    const cols = [
      { field: s.date, label: "日期", format: "date" },
      s.desc && { field: s.desc, label: "说明" },
      s.cat && { field: s.cat, label: "分类" },
      s.account && { field: s.account, label: "账户" },
      { field: s.amt, label: "金额", format: "currency" },
    ].filter(Boolean);
    kids.push(b.row([12, b.el("DataTable", { title: "明细", source: src, columns: cols, sort: { field: s.date, desc: true }, pageSize: 12 })]));
    return b.el("Page", { title: "收支", subtitle: `${s.ds.rows} 笔记录`, actions: [{ label: "导出" }, { label: "记一笔", primary: true }] }, kids);
  },
};

// ───────────────────────── 客户 / CRM ─────────────────────────
export const crm: Recipe<{ deals: DatasetProfile; stage: string; stages?: string[]; title: string; amt?: string; owner?: string; won?: string; acts?: DatasetProfile }> = {
  id: "crm",
  label: "客户",
  icon: "deal",
  kind: "tool",
  // one customer's page ("客户详情") belongs to the customer-detail recipe; this one is the whole pipeline
  keywords: /^(?!.*(客户详情|客户页|客户档案|单个客户|customer detail|customer profile|顧客詳細|取引先詳細)).*(客户|销售|商机|crm|deal|pipeline|lead|顾客|営業)/i,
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
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: "搜索客户、负责人" })]));
    if (s.amt) {
      const items: any[] = [
        { label: "商机总额", field: s.amt, agg: "sum", format: "currency" },
        { label: "商机数", agg: "count", format: "integer" },
        { label: "平均单额", field: s.amt, agg: "avg", format: "currency" },
      ];
      if (s.won) items.splice(1, 0, { label: "已成交", field: s.amt, agg: "sum", format: "currency", where: { field: s.stage, op: "eq", value: s.won } });
      kids.push(b.row([12, b.el("StatGroup", { source: src, items })]));
    }
    kids.push(b.row([12, b.el("Kanban", { title: "销售管道", source: src, stage: s.stage, stages: s.stages, cardTitle: s.title, cardMeta: s.owner ? [s.owner] : undefined, value: s.amt, format: "currency" })]));
    const table = b.el("DataTable", {
      title: "商机",
      source: src,
      columns: [{ field: s.title, label: "客户" }, { field: s.stage, label: "阶段", format: "status" }, s.owner && { field: s.owner, label: "负责人" }, s.amt && { field: s.amt, label: "金额", format: "currency" }].filter(Boolean),
      sort: s.amt ? { field: s.amt, desc: true } : undefined,
      pageSize: 8,
    });
    if (s.acts) {
      const a = s.acts;
      kids.push(b.row([8, table], [4, b.el("Timeline", { title: "最近跟进", source: a.name, date: pick(a, "date")!, label: pick(a, "text", /note|summary|内容|title/)!, detail: pick(a, "category", /type|类型/), actor: pick(a, "person"), limit: 8 })]));
    } else if (s.owner && s.amt) {
      kids.push(b.row([8, table], [4, b.el("BarList", { title: "按负责人", source: src, category: s.owner, value: s.amt, agg: "sum", format: "currency" })]));
    } else kids.push(b.row([12, table]));
    return b.el("Page", { title: "客户", subtitle: `${s.deals.rows} 个商机`, actions: [{ label: "新建商机", primary: true }] }, kids);
  },
};

// ───────────────────────── 量化 / 策略 ─────────────────────────
export const quant: Recipe<{ eq: DatasetProfile; date: string; nav: string; bench?: string; ret?: string; pos?: DatasetProfile; trades?: DatasetProfile }> = {
  id: "quant",
  label: "策略",
  icon: "chart",
  kind: "tool",
  keywords: /(量化|策略|回测|持仓|交易|股票|基金|quant|backtest|portfolio|trading|投資)/i,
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
            { label: "净值", field: s.nav, agg: "last", format: "number" },
            { label: "区间收益", field: s.nav, agg: "change", format: "percent", tone: "auto" },
            { label: "最大回撤", field: s.nav, agg: "maxDrawdown", format: "percent", tone: "auto" },
            { label: "交易日", agg: "count", format: "integer" },
          ],
        }),
      ]),
    );
    const chart = b.el("LineChart", { title: "净值", source: src, x: s.date, y: s.bench ? [s.nav, s.bench] : [s.nav], labels: s.bench ? ["策略", "基准"] : ["策略"], bucket: "day", agg: "last", format: "number" });
    const posW = s.pos && pick(s.pos, "percent", /weight|占比/);
    kids.push(s.pos && posW ? b.row([8, chart], [4, b.el("BarList", { title: "持仓权重", source: s.pos.name, category: pick(s.pos, ["text", "category", "id"], /symbol|ticker|代码/) ?? "symbol", value: posW, agg: "sum", format: "percent" })]) : b.row([12, chart]));
    if (s.ret) kids.push(b.row([12, b.el("MonthGrid", { title: "月度收益（日收益相加）", source: src, date: s.date, value: s.ret, agg: "sum", format: "percent" })]));
    if (s.pos) {
      const p = s.pos;
      const posTable = b.el("DataTable", {
        title: "持仓",
        source: p.name,
        columns: p.fields.filter((f) => f.kind !== "id" || /symbol/i.test(f.name)).slice(0, 7).map((f) => ({ field: f.name, label: label(f.name), format: f.kind === "currency" ? "currency" : f.kind === "percent" ? "percent" : f.kind === "number" ? "number" : undefined })),
        sort: posW ? { field: posW, desc: true } : undefined,
        pageSize: 10,
      });
      if (s.trades) {
        const t = s.trades;
        kids.push(b.row([7, posTable], [5, b.el("Timeline", { title: "成交记录", source: t.name, date: pick(t, "date")!, label: pick(t, "text", /desc|note|说明/) ?? "symbol", limit: 8 })]));
      } else kids.push(b.row([12, posTable]));
    }
    return b.el("Page", { title: "策略", subtitle: `${s.eq.rows} 个交易日`, actions: [{ label: "导出报告" }] }, kids);
  },
};

// ───────────────────────── 官网 / 落地页 / 定价（混合页面）─────────────────────────
export const landing: Recipe<{ proof?: DatasetProfile; date?: string; amt?: string; cat?: string }> = {
  id: "landing",
  label: "官网",
  icon: "globe",
  kind: "marketing",
  needsIntent: true,
  keywords: /(官网|落地页|首页|landing|产品页|定价|价格页|pricing|宣传|网站|homepage|ランディング)/i,
  select(ps) {
    const proof = ps.find((p) => has(p, "date") && p.fields.some((f) => f.kind === "currency" && f.signed));
    return proof ? { proof, date: pick(proof, "date"), amt: proof.fields.find((f) => f.kind === "currency" && f.signed)?.name, cat: pickNamed(proof, "category", /categ|类/) } : {};
  },
  build(b, s) {
    const kids: string[] = [];
    kids.push(
      b.el("Hero", {
        title: "AI 出的页面，先过检查再上线",
        lead: "不管页面是 json-render、A2UI 出的，还是 Lovable、v0 做的网址，组UI 都检查数据口径、排版、无障碍和文案，给出带改法的报告，能直接放进 CI。也自带一套过了检查的组件。",
        actions: [{ label: "连上数据试试", primary: true, icon: "upload" }, { label: "看示例", icon: "forward" }],
        proof: "核心开源（MIT）。20 个示例页无障碍自动检查 0 违规；A2UI 导出通过 Google 官方校验。",
        covers: [
          { title: "收支", caption: "趋势、去向、月度净额", meta: "4 个组件" },
          { title: "客户", caption: "销售管道看板 + 跟进记录", meta: "5 个组件" },
          { title: "策略", caption: "净值、回撤、月度收益格", meta: "6 个组件" },
          { title: "导入", caption: "分步上传和字段核对", meta: "3 步" },
          { title: "官网", caption: "就是你正在看的这一页", meta: "7 个区块" },
        ],
      }),
    );
    kids.push(
      b.el("Section", {}, [
        b.el("FeatureTabs", {
          title: "它做什么",
          items: [
            { label: "按数据挑组件", title: "先看字段，再决定放什么", body: "每一列是日期、金额、状态还是分类，决定了放趋势图、看板还是表格。没有对应字段的组件不会出现。", points: ["自动识别字段类型", "按场景挑页面模式", "支持连接 Shopify / 数据库"] },
            { label: "去 AI 味", title: "40 多条规则，渲染后再测一遍", body: "emoji、营销腔、卡片墙、渐变、侧边彩条都会被指出来，并附带改法和分数变化。", points: ["点一下就按规则改正", "锁定的块 AI 不碰"] },
            { label: "无障碍", title: "按 WCAG 2.2 AA 实测", body: "对比度、按钮名称、键盘操作、焦点顺序，在真实渲染的页面上检查，而不是靠 AI 自己说“已经无障碍”。", points: ["组件本身就通过检查", "问题定位到具体区块"] },
            { label: "给 Agent 用", title: "导出 A2UI，接进 MCP", body: "Agent 只能用你注册过的组件出界面，不会再自己发明按钮和卡片。导出的 A2UI 1.0 消息用 Google 官方的 @a2ui/web_core 校验过：类型不对、缺必填项都会被拦下。", points: ["14 个示例页全部通过官方校验", "Claude Code、Cursor 通过 MCP 组装和检查页面"] },
            { label: "连你的后端", title: "数据留在原系统，只读取", body: "Shopify、Postgres、MySQL、GraphQL、OpenAPI、Stripe、Airtable、Notion，或者任何返回 JSON 的接口。密钥只放在你自己的服务器上，连接是只读的：用有写权限的账号也写不进去。", points: ["真实数据库实测，报告在仓库里", "小数、字符集、Shopify 应用订单这类坑已经踩过"] },
          ],
        }),
      ]),
    );
    // StickyStory removed (v0.12): it repeated what FeatureTabs already says and pushed pricing far down.
    kids.splice(
      1,
      0,
      b.el("Band", { title: "为什么要在出页面时就检查" }, [
        b.el("EvidenceStrip", {
          items: [
            { value: "15/15", label: "个 AI 工具做的网站，连 WCAG 最低的 A 级都没过（OpenAI、Anthropic、Google、xAI、Lovable）", source: "AudioEye，2026 年 10 月", href: "https://venturebeat.com/technology/we-asked-five-ai-tools-to-build-accessible-websites-all-15-sites-failed" },
            { value: "81%", label: "的开发者以为 AI 写的代码已经符合无障碍标准", source: "AudioEye 调查", href: "https://venturebeat.com/ai/we-asked-five-ai-tools-to-build-accessible-websites-all-15-sites-failed" },
            { value: "46%", label: "用 AI 写代码的机构两年内收到过无障碍投诉、律师函或诉讼", source: "AudioEye 调查", href: "https://venturebeat.com/ai/we-asked-five-ai-tools-to-build-accessible-websites-all-15-sites-failed" },
          ],
        }),
      ]),
    );
    kids.splice(
      2,
      0,
      b.el("Section", { title: "三条命令试试", intro: "不用注册，不用密钥。先查查你现在的网站。" }, [
        b.el("CommandSnippet", {
          lines: [
            { cmd: "npm run check:url -- https://你的网站", note: "无障碍 + AI 味报告，每条问题带位置和改法；Lovable、v0 做的站也能查" },
            { cmd: "npm run index-components -- ./你的组件库", note: "把你自己的组件接进目录，Agent 之后只用它们出页面" },
            { cmd: "npm run mcp", note: "接进 Claude Code / Cursor：组页、检查、评审、导出 A2UI" },
          ],
        }),
      ]),
    );
    // (removed in v0.12) a sample bookkeeping chart used to sit here; the model judge flagged it as off-topic on a
    // product site, which it is. Real product screens belong in the README / screenshots, not in fake data blocks.
    kids.push(
      b.el("Section", { title: "价格", intro: "检查工具和核心组件开源，自己部署免费。付费买的是按你的判断校准的评审、团队共享的规范和行业口径。（价格为示意）" }, [
        b.el("PlanPicker", {
          yearlyLabel: "按年（省 2 个月）",
          plans: [
            { id: "free", name: "开源", monthly: 0, features: ["检查任何页面：json-render、A2UI、网址", "数据口径、排版规范、无障碍、文案规则", "核心组件和规则组页", "命令行和 CI 关卡"] },
            { id: "team", name: "团队", monthly: 99, yearly: 990, features: ["按团队的“采用 / 不要”校准评审，给出一致率", "共享设计规范和回归基线", "模型评审（看截图打分）", "Pro 组件和区块"], recommended: true, note: "每席位" },
            { id: "org", name: "企业", monthly: 399, yearly: 3990, features: ["私有部署", "行业口径包（电商、SaaS、门店）", "自定义检查规则", "审计日志"], note: "每席位，10 席起" },
          ],
          cta: "选这个方案",
        }),
        b.el("CompareTable", {
          title: "三档差在哪",
          options: [{ name: "开源" }, { name: "团队", note: "多数团队" }, { name: "企业" }],
          rows: [
            { feature: "检查页面（规则、无障碍、交互）", values: [true, true, true] },
            { feature: "按团队判断校准的评审", values: [false, true, true] },
            { feature: "共享设计规范和回归基线", values: [false, true, true] },
            { feature: "私有部署", values: [true, false, true] },
            { feature: "审计日志", values: [false, false, true] },
          ],
          highlight: 1,
        }),
      ]),
    );
    kids.push(
      b.el("Section", { title: "常见问题" }, [
        b.el("Accordion", {
          items: [
            { q: "必须接大模型吗？", a: "不用。常见场景由固定规则组装；只有规则给出的页面分数太低，或者你的需求没有对应模板时，才会调用大模型。" },
            { q: "我的数据会发给模型吗？", a: "不会发原始数据。模型只看到字段名、字段类型和行数。" },
            { q: "能换成我们自己的品牌色吗？", a: "可以。改 palettes.ts 里的三种角色色（60/30/10）和字体，所有组件会一起变。" },
            { q: "自动检查就等于无障碍了吗？", a: "不等于。自动检查只能查出一部分问题，读屏和键盘流程最后还要真人测。组UI 做的是让每个页面上线前至少过一遍自动检查，并把问题标到具体区块上。" },
            { q: "能做完整的应用吗？", a: "能做应用的界面：多屏、侧栏导航、表单、对话、数据绑定。登录、权限、写数据库这些后端逻辑不做，交给你现有的后端。" },
          ],
        }),
      ]),
    );
    // final CTA before the footer: one sentence, one button (Evil Martians, 100 dev tool landing pages)
    kids.push(b.el("Band", { title: "先跑一条命令看看", intro: "拿你自己的一份 CSV 试，十分钟内能看到它出的页面和检查结果。" }, [b.el("Button", { label: "打开 GitHub 仓库", variant: "primary", disabled: false })]));
    kids.push(b.el("Footer", { product: "KumiUI", note: "MIT 许可，源码在 GitHub。", columns: [{ title: "产品", links: ["组件", "模板", "价格"] }, { title: "开发", links: ["文档", "A2UI 导出", "更新记录"] }] }));
    return b.el("Site", { product: "KumiUI", nav: [{ label: "它做什么" }, { label: "价格" }, { label: "常见问题" }], cta: "连上数据试试" }, kids);
  },
};

// ───────────────────────── 导入 / 上传 / 设置 ─────────────────────────
export const onboarding: Recipe<{ ds?: DatasetProfile }> = {
  id: "onboarding",
  label: "导入",
  icon: "upload",
  kind: "tool",
  needsIntent: true,
  keywords: /(上传|导入|import|upload|onboarding|引导|设置向导|取り込み)/i,
  select(ps) {
    return { ds: ps[0] };
  },
  build(b, s) {
    const kids: string[] = [];
    kids.push(b.row([12, b.el("Stepper", { steps: [{ label: "选择文件", detail: "CSV / Excel" }, { label: "核对字段", detail: "确认每列的类型" }, { label: "完成", detail: "生成页面" }] })]));
    const step = (n: number) => ({ visible: { $state: "/ui/step", eq: n } });
    const up = b.el("Upload", { title: "上传文件", accept: ".csv,.xlsx", maxSizeMB: 20, hint: "第一行需要是表头" });
    const tips = b.el("KeyValue", { title: "支持的格式", items: [{ label: "CSV", value: "UTF-8 / GBK" }, { label: "Excel", value: ".xlsx 第一个工作表" }, { label: "大小", value: "单个 20 MB 以内" }, { label: "行数", value: "10 万行以内" }] });
    kids.push(b.el("Row", { spans: [8, 4] }, [up, tips], step(0)));
    if (s.ds) {
      const fields = s.ds.fields.slice(0, 6);
      const preview = b.el("DataTable", { title: `预览：${s.ds.name}`, source: s.ds.name, columns: fields.map((f) => ({ field: f.name, label: f.name })), pageSize: 6 });
      const kinds = b.el("AxMetadata", { title: "识别出的字段类型", items: s.ds.fields.slice(0, 10).map((f) => ({ label: f.name, value: f.kind })) });
      kids.push(b.el("Row", { spans: [8, 4] }, [preview, kinds], step(1)));
    }
    kids.push(b.el("Row", { spans: [12] }, [b.el("AxEmptyState", { title: "数据已导入", description: "回到首页选择一个场景，或者直接描述你想看的页面。" })], step(2)));
    return b.el("Page", { title: "导入数据", subtitle: "三步完成，可以随时返回上一步" }, kids);
  },
};


const named = (p: DatasetProfile, re: RegExp) => p.fields.find((f) => re.test(f.name))?.name;

// ───────────────────────── 电商后台 / 订单 ─────────────────────────
export const commerce: Recipe<{ ds: DatasetProfile; time: string; amt: string; status?: string; channel?: string; product?: string; city?: string; id?: string; customer?: string; inv?: DatasetProfile; hasTime: boolean }> = {
  id: "commerce",
  label: "电商",
  icon: "cart",
  kind: "commerce",
  // one order's page ("订单详情") belongs to the order-detail recipe; this one is the whole shop
  keywords: /^(?!.*(订单详情|订单页|单个订单|发货详情|order detail|order page|注文詳細|店铺主页|店铺首页|店铺页面|门店|实体店|shop page|storefront)).*(电商|订单|店铺|商城|销售额|gmv|shop|order|ecommerce|EC|注文)/i,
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
    kids.push(b.row([12, b.el("FilterBar", { periods: ["7d", "30d", "90d", "all"], search: true, placeholder: "搜索订单号、商品、客户" })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            metricById("ecom.gmv")!.bind(s.ds) ?? { label: "销售额", field: s.amt, agg: "sum", format: "currency" },
            { label: "订单数", agg: "count", format: "integer" },
            metricById("ecom.aov")!.bind(s.ds) ?? { label: "客单价", field: s.amt, agg: "avg", format: "currency" },
            metricById("ecom.refund_rate")!.bind(s.ds),
          ].filter(Boolean),
        }),
      ]),
    );
    const cols = [
      s.id && { field: s.id, label: "订单号" },
      { field: s.time, label: "时间", format: "date" },
      s.product && { field: s.product, label: "商品" },
      s.customer && { field: s.customer, label: "客户" },
      s.channel && { field: s.channel, label: "渠道" },
      s.status && { field: s.status, label: "状态", format: "status" },
      { field: s.amt, label: "金额", format: "currency" },
    ].filter(Boolean);
    if (listMode) {
      kids.push(b.row([12, b.el("DataTable", { title: "订单", source: src, columns: cols, sort: { field: s.time, desc: true }, pageSize: 20 })]));
      return b.el("Page", { title: "订单", subtitle: `${s.ds.rows} 笔订单 · 用上面的筛选缩小范围`, actions: [{ label: "导出" }, { label: "批量发货", primary: true }] }, kids);
    }
    kids.push(
      b.row(
        [8, b.el("LineChart", { title: "每日销售额", source: src, x: s.time, y: [s.amt], labels: ["销售额"], bucket: "day", agg: "sum", format: "currency" })],
        [4, b.el("BarList", { title: s.channel && /门店|店|store|shop/i.test(s.channel) ? "门店" : "渠道", source: src, category: s.channel ?? pick(s.ds, "category")!, value: s.amt, agg: "sum", format: "currency", limit: 6 })],
      ),
    );
    const other = s.ds.fields.find((f) => f.kind === "category" && f.name !== (s.channel ?? "") && f.name !== s.product)?.name;
    const heat = s.hasTime
      ? b.el("Heatmap", { title: "下单时段", source: src, time: s.time, agg: "count", hours: [8, 23] })
      : b.el("BarList", { title: other ? `按${other}` : "按品类", source: src, category: s.product ?? other ?? pick(s.ds, "category")!, value: s.amt, agg: "sum", format: "currency", limit: 8 });
    const side = s.inv
      ? b.el("ProgressList", { title: "库存和补货点（低的在前）", source: s.inv.name, label: named(s.inv, /name|名称/) ?? pick(s.inv, "text")!, value: named(s.inv, /^stock|库存/)!, target: named(s.inv, /reorder|补货/)!, limit: 6 })
      : s.product && s.hasTime
        ? b.el("BarList", { title: "热卖商品", source: src, category: s.product, value: s.amt, agg: "sum", format: "currency", limit: 6 })
        : b.el("Anomalies", { title: "异常的日子", source: src, x: s.time, y: s.amt, agg: "sum", by: s.channel ?? other, format: "currency", limit: 5 });
    kids.push(b.row([8, heat], [4, side]));
    kids.push(b.row([12, b.el("DataTable", { title: "订单", source: src, columns: cols, sort: { field: s.time, desc: true }, pageSize: 10 })]));
    return b.el("Page", { title: "订单", subtitle: `${s.ds.rows} 笔订单`, actions: [{ label: "导出" }, { label: "批量发货", primary: true }] }, kids);
  },
};

// ───────────────────────── SaaS 指标 ─────────────────────────
export const saasMetrics: Recipe<{ ds: DatasetProfile; date: string; mrr: string; users?: string; signups?: string; churn?: string }> = {
  id: "saas",
  label: "SaaS 指标",
  icon: "chart",
  kind: "tool",
  keywords: /(saas|mrr|arr|订阅|留存|流失|churn|增长|活跃|指标|KPI|サブスク)/i,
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
            s.users && (metricById("saas.active")!.bind(s.ds) ?? { label: "活跃用户", field: s.users, agg: "last", format: "integer" }),
            s.signups && { label: "新注册", field: s.signups, agg: "sum", format: "integer" },
            s.churn && { label: "日均流失率", field: s.churn, agg: "avg", format: "percent" },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(b.row([12, b.el("LineChart", { title: "MRR", source: src, x: s.date, y: [s.mrr], labels: ["MRR"], bucket: "week", agg: "last", format: "currency" })]));
    if (s.users && s.signups)
      kids.push(
        b.row(
          [6, b.el("LineChart", { title: "活跃用户", source: src, x: s.date, y: [s.users], labels: ["活跃用户"], bucket: "week", agg: "last", format: "integer" })],
          [6, b.el("LineChart", { title: "每周新注册", source: src, x: s.date, y: [s.signups], labels: ["新注册"], bucket: "week", agg: "sum", format: "integer" })],
        ),
      );
    kids.push(b.row([12, b.el("MonthGrid", { title: "每月新注册", source: src, date: s.date, value: s.signups ?? s.mrr, agg: "sum", format: "integer" })]));
    return b.el("Page", { title: "订阅指标", subtitle: "按周汇总，数字取每段的最后一天" }, kids);
  },
};

// ───────────────────────── 客服工单 ─────────────────────────
export const support: Recipe<{ ds: DatasetProfile; status: string; stages?: string[]; subject: string; priority?: string; owner?: string; hours?: string; date?: string; customer?: string }> = {
  id: "support",
  label: "工单",
  icon: "message",
  kind: "tool",
  keywords: /(工单|客服|售后|支持|ticket|support|helpdesk|问い合わせ|サポート)/i,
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
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: "搜索主题、客户" })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: "未关闭", agg: "count", format: "integer", where: open.length ? { field: s.status, op: "in", value: open } : undefined },
            s.priority && { label: "紧急", agg: "count", format: "integer", where: { field: s.priority, op: "eq", value: "紧急" } },
            s.hours && metricById("support.first_response")!.bind(s.ds),
            { label: "全部工单", agg: "count", format: "integer" },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(b.row([12, b.el("Kanban", { title: "工单", source: src, stage: s.status, stages: s.stages, cardTitle: s.subject, cardMeta: [s.customer, s.priority].filter(Boolean) })]));
    const table = b.el("DataTable", {
      title: "全部工单",
      source: src,
      columns: [s.date && { field: s.date, label: "创建", format: "date" }, { field: s.subject, label: "主题" }, s.customer && { field: s.customer, label: "客户" }, s.priority && { field: s.priority, label: "优先级" }, { field: s.status, label: "状态", format: "status" }, s.hours && { field: s.hours, label: "响应(时)", format: "number" }].filter(Boolean),
      sort: s.date ? { field: s.date, desc: true } : undefined,
      pageSize: 8,
    });
    kids.push(s.owner ? b.row([8, table], [4, b.el("BarList", { title: "按处理人", source: src, category: s.owner, agg: "count", value: s.subject, format: "integer" })]) : b.row([12, table]));
    return b.el("Page", { title: "客服工单", subtitle: `${s.ds.rows} 张工单`, actions: [{ label: "新建工单", primary: true }] }, kids);
  },
};

// ───────────────────────── 项目任务 ─────────────────────────
export const tasks: Recipe<{ ds: DatasetProfile; status: string; stages?: string[]; title: string; owner?: string; due?: string; project?: string; est?: string }> = {
  id: "tasks",
  label: "任务",
  icon: "board",
  kind: "tool",
  keywords: /(任务|项目|待办|看板|迭代|sprint|task|todo|project|タスク)/i,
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
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: "搜索任务、负责人" })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: "任务", agg: "count", format: "integer" },
            done && { label: "已完成", agg: "count", format: "integer", where: { field: s.status, op: "eq", value: done } },
            s.est && { label: "剩余点数", field: s.est, agg: "sum", format: "integer", where: done ? { field: s.status, op: "neq", value: done } : undefined },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(b.row([12, b.el("Kanban", { title: "看板", source: src, stage: s.status, stages: s.stages, cardTitle: s.title, cardMeta: [s.owner, s.due].filter(Boolean), value: s.est, format: "integer" })]));
    const table = b.el("DataTable", {
      title: "按截止日期",
      source: src,
      columns: [{ field: s.title, label: "任务" }, s.project && { field: s.project, label: "项目" }, s.owner && { field: s.owner, label: "负责人" }, { field: s.status, label: "状态", format: "status" }, s.due && { field: s.due, label: "截止", format: "date" }].filter(Boolean),
      sort: s.due ? { field: s.due, desc: false } : undefined,
      pageSize: 8,
    });
    kids.push(s.owner && s.est ? b.row([8, table], [4, b.el("BarList", { title: "每人的点数", source: src, category: s.owner, value: s.est, agg: "sum", format: "integer" })]) : b.row([12, table]));
    return b.el("Page", { title: "项目任务", subtitle: `${s.ds.rows} 个任务`, actions: [{ label: "新建任务", primary: true }] }, kids);
  },
};

// ───────────────────────── 库存 ─────────────────────────
export const stock: Recipe<{ ds: DatasetProfile; name: string; qty: string; reorder: string; weekly?: string; cost?: string; status?: string; wh?: string; sku?: string }> = {
  id: "inventory",
  label: "库存",
  icon: "package",
  kind: "tool",
  keywords: /(库存|仓库|补货|进销存|inventory|stock|warehouse|在庫)/i,
  select(ps) {
    const ds = ps.find((p) => named(p, /reorder|补货/) && named(p, /^stock|库存/));
    if (!ds) return null;
    return { ds, name: named(ds, /^name|名称/) ?? pick(ds, "text")!, qty: named(ds, /^stock|库存/)!, reorder: named(ds, /reorder|补货/)!, weekly: named(ds, /weekly|周销/), cost: pick(ds, "currency"), status: pick(ds, "status"), wh: named(ds, /warehouse|仓/), sku: named(ds, /sku/) };
  },
  build(b, s) {
    const src = s.ds.name;
    const kids: string[] = [];
    kids.push(b.row([12, b.el("FilterBar", { search: true, placeholder: "搜索 SKU、商品" })]));
    kids.push(
      b.row([
        12,
        b.el("StatGroup", {
          source: src,
          items: [
            { label: "SKU", agg: "count", format: "integer" },
            { label: "总库存", field: s.qty, agg: "sum", format: "integer" },
            s.status && { label: "需要补货", agg: "count", format: "integer", where: { field: s.status, op: "neq", value: "正常" } },
            s.weekly && { label: "每周出库", field: s.weekly, agg: "sum", format: "integer" },
          ].filter(Boolean),
        }),
      ]),
    );
    kids.push(
      b.row(
        [5, b.el("ProgressList", { title: "库存 / 补货点", source: src, label: s.name, value: s.qty, target: s.reorder, status: s.status, limit: 8 })],
        [
          7,
          b.el("DataTable", {
            title: "全部商品",
            source: src,
            columns: [s.sku && { field: s.sku, label: "SKU" }, { field: s.name, label: "商品" }, s.wh && { field: s.wh, label: "仓库" }, { field: s.qty, label: "库存", format: "integer" }, s.weekly && { field: s.weekly, label: "周销", format: "integer" }, s.status && { field: s.status, label: "状态", format: "status" }].filter(Boolean),
            sort: { field: s.qty, desc: false },
            pageSize: 12,
          }),
        ],
      ),
    );
    return b.el("Page", { title: "库存", subtitle: `${s.ds.rows} 个 SKU`, actions: [{ label: "导出" }, { label: "生成补货单", primary: true }] }, kids);
  },
};

// ───────────────────────── 团队工作台（交互组件集中展示） ─────────────────────────
export const studio: Recipe<{}> = {
  id: "studio",
  label: "工作台",
  icon: "layers",
  kind: "tool",
  needsIntent: true,
  keywords: /(动效|展厅|交互|工作台|评审|showcase|motion|studio|inbox|收件箱)/i,
  select() {
    return {};
  },
  build(b) {
    const kids: string[] = [];
    kids.push(
      b.row([
        12,
        b.el("Dock", { items: [{ label: "概览", value: "home", icon: "home" }, { label: "订单", value: "cart", icon: "cart", badge: 4 }, { label: "客户", value: "deal", icon: "deal" }, { label: "报表", value: "chart", icon: "chart" }, { label: "日历", value: "cal", icon: "calendar" }, { label: "消息", value: "msg", icon: "message", badge: 12 }, { label: "设置", value: "set", icon: "settings" }] }),
      ]),
    );
    kids.push(
      b.row(
        [4, b.el("GoalRing", { title: "十二月目标", items: [{ label: "销售额", value: 82862, target: 120000, unit: " 元" }, { label: "新客户", value: 41, target: 50 }, { label: "工单解决", value: 23, target: 64 }] })],
        [4, b.el("Ticker", { title: "自选行情", items: [{ symbol: "600519", name: "贵州茅台", price: 1458.2 }, { symbol: "300750", name: "宁德时代", price: 214.36 }, { symbol: "AAPL", name: "Apple", price: 231.5 }, { symbol: "NVDA", name: "NVIDIA", price: 138.9 }] })],
        [4, b.el("LiveFeed", { title: "店铺动态", limit: 5, items: [{ actor: "林女士", action: "下单了", target: "龙井 250g", icon: "cart" }, { actor: "王敏", action: "回复了工单", target: "T-3108", icon: "message" }, { actor: "周先生", action: "申请退款", target: "SO240322", icon: "receipt" }, { actor: "杭州仓", action: "发出了", target: "12 个包裹", icon: "shipping" }, { actor: "李哲", action: "把商机推进到", target: "谈判", icon: "deal" }] })],
      ),
    );
    kids.push(
      b.row([
        12,
        b.el("Inbox", {
          title: "待处理",
          items: [
            { id: "1", from: "青木设计", subject: "发票抬头需要修改", preview: "上周的发票抬头写成了旧公司名，麻烦重开一张…", time: "09:12", tag: "账单", body: "上周的发票抬头写成了旧公司名，麻烦重开一张。新抬头和税号在附件里，谢谢。" },
            { id: "2", from: "北辰物流", subject: "API 返回 429", preview: "从昨晚开始批量同步时频繁出现 429…", time: "08:40", tag: "技术", body: "从昨晚开始批量同步时频繁出现 429，每分钟大约 200 次请求。是不是限额调整了？" },
            { id: "3", from: "禾田食品", subject: "想升级到团队版", preview: "目前 6 个人在用，想了解团队版的价格…", time: "昨天", tag: "销售", body: "目前 6 个人在用，想了解团队版的价格，以及能不能按年付。" },
            { id: "4", from: "白鹭酒店", subject: "子账号权限", preview: "前台的账号能不能只看订单不看报表？", time: "昨天" },
            { id: "5", from: "云杉医疗", subject: "数据导出格式", preview: "导出的 CSV 用 Excel 打开是乱码…", time: "周一", tag: "技术" },
          ],
        }),
      ]),
    );
    kids.push(
      b.row(
        [5, b.el("SwipeDeck", { title: "挑首页方案", items: ["账本", "港湾", "石墨", "抹茶", "钢灰", "陶土"].map((t, i) => ({ title: `方案 ${"ABCDEF"[i]} · ${t}`, body: ["米白底，深绿结构色，衬线标题", "浅灰底，海军蓝侧栏，橙色强调", "深色顶栏，暖橙主按钮", "浅绿结构色，墨绿强调", "冷灰底，青柠强调", "暖白底，陶土色标题"][i], meta: `得分 ${96 - i * 2}` })) })],
        [7, b.el("CompareSlider", { title: "同一份数据：AI 默认生成 vs 组UI", before: { label: "AI 默认生成", image: "./compare/before.webp" }, after: { label: "组UI 规则组装", image: "./compare/after.webp" } })],
      ),
    );
    kids.push(
      b.row(
        [4, b.el("SortableList", { title: "本季度优先级", items: [{ id: "a", label: "支付接入", meta: "8 点" }, { id: "b", label: "官网改版", meta: "5 点" }, { id: "c", label: "数据看板", meta: "5 点" }, { id: "d", label: "工单自动分派", meta: "3 点" }, { id: "e", label: "移动端适配", meta: "8 点" }] })],
        [8, b.el("ExpandGrid", { title: "页面模板", items: ["收支", "客户管道", "量化回测", "电商订单", "客服工单", "库存补货"].map((t, i) => ({ title: t, meta: `${4 + (i % 3)} 个组件`, caption: "规则组装 · 得分 100", body: "按数据形状自动挑组件和布局，配色按 60/30/10 分配，可以在编辑器里继续改。" })) })],
      ),
    );
    return b.el("Page", { title: "团队工作台", subtitle: "每个块都能操作：拖、甩、扫、点", actions: [{ label: "邀请成员" }, { label: "新建", primary: true }] }, kids);
  },
};

// ───────────────────────── AI 助手应用 ─────────────────────────
export const aiApp: Recipe<{ shop: ReturnType<typeof commerce.select> }> = {
  id: "ai-app",
  label: "AI 助手",
  icon: "message",
  kind: "tool",
  needsIntent: true,
  keywords: /(ai ?助手|助手|聊天|对话|chat|agent|copilot|机器人|assistant|アシスタント|チャット)/i,
  // works without data; with an orders dataset the app gets real Orders and Reports screens
  select: (ps) => ({ shop: commerce.select(ps) }),
  build(b, s) {
    const shop = s.shop;
    const nav = [
      { label: "助手", value: "chat", icon: "message" },
      ...(shop ? [{ label: "订单", value: "orders", icon: "cart" }, { label: "报表", value: "reports", icon: "chart" }] : []),
      { label: "自动任务", value: "runs", icon: "layers" },
    ];
    const side = b.el("AppSidebar", { product: "茶路", user: "王敏", sections: [{ items: nav }, { title: "设置", items: [{ label: "团队", value: "team", icon: "users" }] }] });
    const chat = b.el("ChatThread", {
      title: "店铺助手",
      suggestions: ["上周退款为什么变多了？", "帮我写一条新品通知", "哪些商品快缺货了？"],
      messages: [
        { role: "user", text: "这周哪个渠道卖得最好？" },
        { role: "assistant", text: "这周天猫最好，销售额 ¥18,420，占 46%；京东 ¥9,860 排第二。小红书虽然只有 ¥2,100，但比上周涨了 38%，主要来自周三那篇种草笔记。", tools: [{ name: "query_orders", detail: "range: 2026-12-01..07\ngroup_by: channel\nrows: 96", status: "ok" }], sources: [{ title: "订单表 · 12 月第 1 周" }, { title: "小红书笔记 #1204" }] },
      ],
    });
    const screens: { value: string; label: string; el: string }[] = [{ value: "chat", label: "助手", el: b.el("Screen", {}, [chat]) }];
    if (shop) {
      const src = shop.ds.name;
      const cols = [
        shop.id && { field: shop.id, label: "订单号" },
        { field: shop.time, label: "时间", format: "date" },
        shop.customer && { field: shop.customer, label: "客户" },
        shop.channel && { field: shop.channel, label: "渠道" },
        shop.status && { field: shop.status, label: "状态" },
        { field: shop.amt, label: "金额", format: "currency" },
      ].filter(Boolean);
      screens.push({
        value: "orders",
        label: "订单",
        el: b.el("Screen", { title: "订单" }, [
          b.row([12, b.el("StatGroup", { source: src, items: [metricById("ecom.gmv")!.bind(shop.ds) ?? { label: "销售额", field: shop.amt, agg: "sum", format: "currency" }, { label: "订单数", agg: "count", format: "integer" }, metricById("ecom.refund_rate")!.bind(shop.ds)].filter(Boolean) })]),
          b.row([12, b.el("DataTable", { title: "最近订单", source: src, columns: cols, sort: { field: shop.time, desc: true }, pageSize: 10 })]),
        ]),
      });
      screens.push({
        value: "reports",
        label: "报表",
        el: b.el("Screen", { title: "报表" }, [
          b.row([12, b.el("LineChart", { title: "每日销售额", source: src, x: shop.time, y: [shop.amt], labels: ["销售额"], bucket: "day", agg: "sum", format: "currency" })]),
          ...(shop.channel ? [b.row([12, b.el("BarList", { title: "渠道", source: src, category: shop.channel, value: shop.amt, agg: "sum", format: "currency", limit: 6 })])] : []),
        ]),
      });
    }
    const run = b.el("AgentRun", { title: "每周一自动生成周报", steps: [{ label: "读取本周订单", tool: "query_orders", detail: "rows: 96" }, { label: "对比上周", tool: "compare_periods", detail: "+6.8%" }, { label: "找出异常日", tool: "detect_anomalies", detail: "12-03 偏低：新宿店" }, { label: "写摘要", tool: "draft_summary" }, { label: "发到团队频道", tool: "post_message" }], result: "周报已发到 #运营，3 人已读" });
    const check = b.el("Checklist", { title: "让助手更懂你的店", items: [{ label: "连接订单数据", detail: "Shopify 或数据库", done: !!shop }, { label: "上传商品说明", detail: "助手回答商品问题时会引用", action: "上传" }, { label: "设定回复语气", action: "去设置" }, { label: "邀请客服同事", detail: "可以只给看对话的权限" }] });
    screens.push({ value: "runs", label: "自动任务", el: b.el("Screen", { title: "自动任务" }, [b.row([7, run], [5, check])]) });
    const body = b.el("Screens", { screens: screens.map(({ value, label }) => ({ value, label })) }, screens.map((x) => x.el));
    return b.el("Page", { title: "助手", subtitle: "问数据、写文案、跑定时任务", actions: [{ label: "新对话", primary: true }] }, [b.row([3, side], [9, body])]);
  },
};

// ───────────────────────── 排班 / 日程 ─────────────────────────
export const schedule: Recipe<{}> = {
  id: "schedule",
  label: "日程",
  icon: "calendar",
  kind: "tool",
  needsIntent: true,
  // customer-facing booking ("诊所在线预约") belongs to the booking recipe, not to staff scheduling
  keywords: /^(?!.*(挂号|门诊|诊所|牙科|医院预约|理发|美发|美容|美甲|按摩|订位|餐厅预约|顾客预约|在线预约|网上预约|预约页|salon|clinic|dentist|reservation|appointment|クリニック|美容室|予約ページ|ネット予約)).*(日程|排班|预约|日历|会议|calendar|schedule|booking|シフト|予約)/i,
  select: () => ({}),
  build(b) {
    const cal = b.el("WeekCalendar", { title: "本周排班", today: 2, events: [{ title: "新宿店早班", day: 0, start: 9, end: 13, who: "佐藤", tone: "a" }, { title: "供应商会议", day: 1, start: 14, end: 15.5, tone: "b" }, { title: "新宿店晚班", day: 2, start: 13, end: 18, who: "铃木", tone: "a" }, { title: "盘点", day: 2, start: 9.5, end: 11, tone: "c" }, { title: "新品拍摄", day: 3, start: 10, end: 12.5, tone: "b" }, { title: "涩谷店早班", day: 3, start: 9, end: 13, who: "高桥", tone: "a" }, { title: "周会", day: 4, start: 16, end: 17, tone: "c" }] });
    const form = b.el("SlideOver", { trigger: "新建日程", title: "新建日程", fields: [{ label: "标题", required: true, placeholder: "例如：新宿店早班" }, { label: "日期", type: "select", options: ["周一", "周二", "周三", "周四", "周五"] }, { label: "负责人", placeholder: "名字" }, { label: "备注", type: "textarea" }], submit: "保存" });
    const notes = b.el("NotificationCenter", { items: [{ id: "1", title: "铃木申请换班", body: "周三晚班 → 周四早班", time: "10 分钟前", icon: "calendar", unread: true }, { id: "2", title: "盘点提醒", body: "周三 9:30", time: "1 小时前", icon: "package", unread: true }] });
    return b.el("Page", { title: "排班", subtitle: "12 月第 2 周" }, [b.row([9, form], [3, notes]), b.row([12, cal])]);
  },
};


// ───────────────────────── 表单页：报名 / 联系 / 申请 ─────────────────────────
export const formPage: Recipe<Record<string, never>> = {
  id: "form",
  label: "表单",
  icon: "edit",
  kind: "content",
  needsIntent: true,
  keywords: /(报名|联系我们|表单|问卷|申请|注册页|留言|反馈表|signup|sign-up|contact|form|survey|apply|申し込み|お問い合わせ|アンケート)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const survey = /(问卷|调查|survey|アンケート|反馈)/i.test(intent);
    const fields = survey
      ? [{ label: "你主要用它做什么", kind: "radio", options: ["日常工作", "偶尔查一下", "还在试用"], required: true }, { label: "满意程度（1–10）", kind: "number", min: 1, max: 10, required: true }, { label: "最想改进的一点", kind: "textarea", hint: "一两句话就够" }, { label: "可以联系我追问", kind: "checkbox" }, { label: "邮箱", kind: "email", hint: "只在勾选上面一项时需要" }]
      : [{ label: "称呼", required: true }, { label: "邮箱", kind: "email", required: true }, { label: "公司或团队" }, { label: "想聊什么", kind: "select", options: ["了解产品", "报价", "技术支持", "合作"], required: true }, { label: "详细说明", kind: "textarea" }, { label: "同意按隐私政策处理这些信息", kind: "checkbox", required: true }];
    const form = b.el("Form", { title: survey ? "使用反馈" : "联系我们", description: survey ? "大约 2 分钟。" : "工作日 24 小时内回复。", fields, submit: survey ? "提交反馈" : "发送", success: survey ? "收到了，谢谢。" : "收到了，我们会尽快回复。" });
    const side = b.el("KeyValue", { title: survey ? "关于这份问卷" : "其他联系方式", items: survey ? [{ label: "用途", value: "只用于改进产品" }, { label: "匿名", value: "不留邮箱就是匿名" }] : [{ label: "邮箱", value: "hello@example.com" }, { label: "回复时间", value: "工作日 24 小时内" }] });
    return b.el("Page", { title: survey ? "使用反馈" : "联系我们" }, [b.row([8, form], [4, side])]);
  },
};

// ───────────────────────── 顾客预约（诊所、美发、餐厅、咨询） ─────────────────────────
export const booking: Recipe<Record<string, never>> = {
  id: "booking",
  label: "顾客预约",
  icon: "calendar",
  kind: "content",
  needsIntent: true,
  keywords: /(挂号|门诊|诊所|牙科|医院预约|理发|美发|美容|美甲|按摩|订位|餐厅预约|顾客预约|在线预约|网上预约|预约页|salon|clinic|dentist|reservation|appointment|クリニック|美容室|予約ページ|ネット予約)/i,
  select() {
    return {};
  },
  build(b, _s, intent = "") {
    const salon = /(理发|美发|美容|美甲|按摩|salon|美容室)/i.test(intent);
    const table = /(订位|餐厅|reservation)/i.test(intent) && !/(诊|医|clinic|dentist)/i.test(intent);
    const who = salon ? "发型师" : table ? "" : "医生";
    const slots = table ? ["17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30"] : ["09:30", "10:00", "10:30", "11:00", "11:30", "14:00", "14:30", "15:00", "15:30", "16:00"];
    const pick = b.el("BookingSlots", {
      title: table ? "选日期和时间" : "选时间",
      duration: table ? 90 : salon ? 60 : 15,
      days: [
        { label: "今天", date: "12/11", slots, taken: slots.filter((_, i) => i % 3 !== 2) },
        { label: "明天", date: "12/12", slots, taken: [slots[1], slots[4]] },
        { label: "周六", date: "12/13", slots: slots.slice(0, 5), taken: slots.slice(0, 5) },
        { label: "周一", date: "12/15", slots, taken: [] },
      ],
      note: table ? "超过 15 分钟没到，座位会让给其他客人。改约请打电话。" : salon ? "改约或取消请提前一天。" : "请提前 10 分钟到，带上保险证和正在吃的药。改约或取消请提前一天。",
      confirm: table ? "确认订位" : "确认预约",
      contact: true,
    });
    const info = b.el("KeyValue", {
      title: table || salon ? "店铺信息" : "诊所信息",
      items: [
        { label: "地址", value: "东京都 世田谷区 三轩茶屋 2-14-3" },
        { label: "电话", value: "03-1234-5678" },
        { label: "营业时间", value: table ? "17:00–23:00，周二休息" : "9:00–12:00 / 14:00–18:00，周日休息" },
        { label: "支付", value: "现金、信用卡、交通卡" },
      ],
    });
    const faq = table
      ? [{ q: "几个人可以订？", a: "1–8 位。9 位以上请打电话。" }, { q: "可以带小孩吗？", a: "可以，有儿童椅。" }]
      : salon
      ? [{ q: "第一次来要准备什么？", a: "不用准备。可以带想要的发型照片。" }, { q: "迟到了怎么办？", a: "超过 15 分钟可能要改时间，请提前打电话。" }, { q: "可以指定发型师吗？", a: "可以，告诉前台就行。没有指定的话由店里安排。" }]
      : [{ q: "第一次来要带什么？", a: "保险证、正在吃的药或药袋。有以前的检查结果也带上。" }, { q: "可以只做健康咨询吗？", a: "可以，选内科的时间就行。" }, { q: "预约了还要排队吗？", a: "按预约时间叫号，一般等 10 分钟以内。" }];
    const rows = [b.row([8, pick], [4, info])];
    if (who) {
      const people = salon
        ? [{ name: "高桥 翔", role: "店长", note: "擅长短发、男士理发", available: true }, { name: "林 美玲", role: "发型师", note: "可以用中文", available: true }, { name: "伊藤 葵", role: "发型师", note: "烫染", available: false }]
        : [{ name: "田中 健", role: "内科", note: "周一、三、五上午", available: true }, { name: "李 静", role: "小儿科", note: "可以用中文", available: true }, { name: "佐藤 由美", role: "皮肤科", note: "周二、四", available: false }];
      rows.push(b.row([5, b.el("PeopleList", { title: who, people })], [7, b.el("Accordion", { title: "常见问题", items: faq })]));
    } else rows.push(b.row([12, b.el("Accordion", { title: "常见问题", items: faq })]));
    return b.el("Page", { title: table ? "订位" : salon ? "预约" : "网上预约", subtitle: "选好时间，留下姓名和电话就订好了" }, rows);
  },
};

// ───────────────────────── 订单详情（一条记录的详情页） ─────────────────────────
export const orderDetail: Recipe<Record<string, never>> = {
  id: "order-detail",
  label: "订单详情",
  icon: "receipt",
  kind: "tool",
  needsIntent: true,
  keywords: /(订单详情|订单页|单个订单|发货详情|order detail|order page|注文詳細)/i,
  select() {
    return {};
  },
  build(b) {
    const head = b.el("RecordHeader", {
      title: "订单 · 林女士", id: "SO240417", status: { label: "已发货", tone: "info" },
      meta: [{ label: "下单时间", value: "2026-12-08 21:14" }, { label: "金额", value: "¥ 836" }, { label: "渠道", value: "官网" }, { label: "支付", value: "信用卡" }],
    });
    const log = b.el("Timeline", { title: "处理记录", source: "order_events", date: "at", label: "event", detail: "detail", actor: "by" });
    const ship = b.el("KeyValue", { title: "收货信息", items: [{ label: "收货人", value: "林女士" }, { label: "电话", value: "138 **** 2207" }, { label: "地址", value: "浙江省 杭州市 西湖区 文三路 90 号" }, { label: "快递", value: "顺丰 SF1408 2231 9054" }, { label: "送达", value: "改约周六" }] });
    const items = b.el("KeyValue", { title: "商品", items: [{ label: "正山小种 250g × 2", value: "¥ 576" }, { label: "陶瓷盖碗 × 1", value: "¥ 260" }, { label: "运费", value: "¥ 0" }, { label: "合计", value: "¥ 836" }] });
    const files = b.el("FileList", { title: "附件", files: [{ name: "发票-SO240417.pdf", size: 182000, updated: "2026-12-09", owner: "系统" }, { name: "快递面单.pdf", size: 64000, updated: "2026-12-09", owner: "王敏" }] });
    return b.el("Page", { title: "订单详情", subtitle: "SO240417" }, [
      b.row([12, b.el("Breadcrumb", { items: ["订单", "SO240417"] })]),
      b.row([12, head]),
      b.row([8, log], [4, ship]),
      b.row([7, items], [5, files]),
    ]);
  },
};

// ───────────────────────── 设置页 ─────────────────────────
export const settingsPage: Recipe<Record<string, never>> = {
  id: "settings",
  label: "设置",
  icon: "settings",
  kind: "tool",
  needsIntent: true,
  keywords: /(设置页|账号设置|个人设置|偏好设置|设置中心|settings|preferences|設定画面|アカウント設定)/i,
  select() {
    return {};
  },
  build(b) {
    const profile = b.el("Form", {
      title: "个人资料", description: "改完点保存。邮箱改了以后要重新确认。",
      fields: [
        { label: "显示名称", required: true },
        { label: "邮箱", kind: "email", required: true },
        { label: "时区", kind: "select", options: ["Asia/Tokyo（UTC+9）", "Asia/Shanghai（UTC+8）", "UTC"], required: true },
        { label: "界面语言", kind: "radio", options: ["中文", "日本語", "English"] },
      ],
      submit: "保存", success: "已保存",
    });
    const notify = b.el("SettingsList", { title: "通知", items: [
      { key: "mail_daily", label: "每日摘要邮件", detail: "早上 8 点发前一天的汇总", on: true },
      { key: "mail_alert", label: "异常提醒", detail: "检查出错误时马上发邮件", on: true },
      { key: "push", label: "手机推送", detail: "需要先装手机应用", on: false },
    ] });
    const privacy = b.el("SettingsList", { title: "隐私", items: [
      { key: "share_stats", label: "匿名使用统计", detail: "帮助我们改进，不包含页面内容", on: false },
      { key: "public_profile", label: "团队成员能看到我的邮箱", on: true },
    ] });
    const account = b.el("KeyValue", { title: "账号", items: [{ label: "套餐", value: "免费（每天 5 次检查）" }, { label: "注册时间", value: "2026-11-02" }, { label: "登录方式", value: "邮箱 + 密码" }] });
    return b.el("Page", { title: "设置" }, [b.row([8, profile], [4, account]), b.row([6, notify], [6, privacy])]);
  },
};

// ───────────────────────── 客户详情 ─────────────────────────
export const customerDetail: Recipe<Record<string, never>> = {
  id: "customer-detail",
  label: "客户详情",
  icon: "company",
  kind: "tool",
  needsIntent: true,
  keywords: /(客户详情|客户页|客户档案|单个客户|customer detail|customer profile|顧客詳細|取引先詳細)/i,
  select() {
    return {};
  },
  build(b) {
    const head = b.el("RecordHeader", {
      title: "青木设计", id: "C-1042", status: { label: "合同审核中", tone: "warn" },
      meta: [{ label: "负责人", value: "王敏" }, { label: "预计金额", value: "¥ 86,400 / 年" }, { label: "预计成交", value: "2026-12-20" }, { label: "行业", value: "设计事务所，32 人" }],
    });
    const log = b.el("Timeline", { title: "跟进记录", source: "customer_events", date: "at", label: "event", detail: "detail", actor: "by" });
    const people = b.el("PeopleList", { title: "对方联系人", people: [{ name: "青木 遥", role: "设计总监", note: "决策人" }, { name: "中村 悠", role: "财务", note: "关心发票和分期" }] });
    const deal = b.el("KeyValue", { title: "这一单", items: [{ label: "方案", value: "团队版 · 20 席" }, { label: "报价", value: "年付 ¥ 86,400" }, { label: "对方的顾虑", value: "预算偏紧，想分两期" }, { label: "下一步", value: "12/12 前确认付款条款" }] });
    const files = b.el("FileList", { title: "合同和报价", files: [{ name: "报价单-青木设计.pdf", size: 214000, updated: "2026-11-20", owner: "李哲" }, { name: "合同草案-v2.docx", size: 96000, updated: "2026-12-09", owner: "赵一" }] });
    return b.el("Page", { title: "客户详情", subtitle: "青木设计" }, [
      b.row([12, b.el("Breadcrumb", { items: ["客户", "青木设计"] })]),
      b.row([12, head]),
      b.row([8, log], [4, people]),
      b.row([7, deal], [5, files]),
    ]);
  },
};

export const recipes: Recipe[] = [studio, aiApp, schedule, commerce, saasMetrics, support, tasks, stock, finance, crm, quant, landing, onboarding, formPage, booking, orderDetail, customerDetail, settingsPage];
