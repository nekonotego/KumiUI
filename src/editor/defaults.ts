import { money } from "../lib/data";
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import { defs } from "../catalog/defs";
import { ZH } from "../views/galleryCopy";
/** Sensible starting props for a component dropped in from the palette, bound to real fields when possible. */
import { has, pick, profileAll, type Row } from "../engine/infer";

function baseDefaults(type: string, datasets: Record<string, Row[]>): Record<string, unknown> {
  const ps = profileAll(datasets);
  const timed = ps.find((p) => has(p, "date") && p.fields.some((f) => ["currency", "number", "percent"].includes(f.kind)));
  const cat = ps.find((p) => (has(p, "category") || has(p, "person")) && p.fields.some((f) => ["currency", "number"].includes(f.kind)));
  const stat = ps.find((p) => has(p, "status"));
  const any = ps[0];
  const num = (p: typeof any) => pick(p, ["currency", "number", "percent"]);
  const fmtOf = (p: typeof any, f?: string) => (p?.fields.find((x) => x.name === f)?.kind === "currency" ? "currency" : p?.fields.find((x) => x.name === f)?.kind === "percent" ? "percent" : "number");

  switch (type) {
    case "StatGroup":
      return timed ? { source: timed.name, items: [{ label: tr("合计"), field: num(timed), agg: "sum", format: fmtOf(timed, num(timed)) }, { label: tr("条数"), agg: "count", format: "integer" }] } : {};
    case "LineChart":
      return timed ? { title: tr("趋势"), source: timed.name, x: pick(timed, "date"), y: [num(timed)], bucket: "week", agg: "sum", format: fmtOf(timed, num(timed)) } : {};
    case "BarList":
      return cat ? { title: tr("排名"), source: cat.name, category: pick(cat, ["category", "person"]), value: num(cat), agg: "sum", format: fmtOf(cat, num(cat)) } : {};
    case "Heatmap": {
      const t = ps.find((p) => p.fields.some((f) => f.kind === "date" && /time|时间/.test(f.name))); // i18n-skip (regex reads field names)
      return t ? { title: tr("下单时段"), source: t.name, time: t.fields.find((f) => /time|时间/.test(f.name))!.name, agg: "count", hours: [8, 23] } : {}; // i18n-skip (regex reads field names)
    }
    case "ProgressList": {
      const t = ps.find((p) => p.fields.some((f) => /reorder|target|budget|目标|预算/.test(f.name))); // i18n-skip (regex reads field names)
      if (!t) return {};
      const tg = t.fields.find((f) => /reorder|target|budget|目标|预算/.test(f.name))!.name; // i18n-skip (regex reads field names)
      return { title: tr("低于目标"), source: t.name, label: pick(t, ["text", "category"])!, value: t.fields.find((f) => f.kind === "number" && f.name !== tg)!.name, target: tg, limit: 8 };
    }
    case "MonthGrid":
      return timed ? { title: tr("按月"), source: timed.name, date: pick(timed, "date"), value: num(timed), agg: "sum", format: fmtOf(timed, num(timed)) } : {};
    case "DataTable":
      return any ? { title: tr("明细"), source: any.name, columns: any.fields.slice(0, 5).map((f) => ({ field: f.name, label: f.name })), pageSize: 8 } : {};
    case "Kanban":
      return stat ? { title: tr("看板"), source: stat.name, stage: pick(stat, "status"), cardTitle: pick(stat, ["text", "category"]) ?? pick(stat, "status") } : {};
    case "Timeline": {
      const t = ps.find((p) => has(p, "date") && has(p, "text"));
      return t ? { title: tr("最近"), source: t.name, date: pick(t, "date"), label: pick(t, "text"), limit: 8 } : {};
    }
    case "Form":
      return { title: tr("联系我们"), fields: [{ label: tr("称呼"), required: true }, { label: tr("邮箱"), kind: "email", required: true }, { label: tr("想聊什么"), kind: "textarea" }], submit: tr("发送") };
    case "BookingSlots":
      return { title: tr("选时间"), duration: 30, days: [{ label: tr("周五"), date: "12/12", slots: ["09:30", "10:00", "10:30", "11:00", "14:00", "14:30", "15:00"], taken: ["10:00", "14:30"] }, { label: tr("周六"), date: "12/13", slots: ["10:00", "10:30", "11:00"], taken: ["10:00", "10:30", "11:00"] }, { label: tr("周一"), date: "12/15", slots: ["09:30", "10:00", "15:00", "15:30"], taken: [] }], note: tr("请提前 10 分钟到，带上保险证。改约或取消请提前一天。") };
    case "RecordHeader":
      return { title: tr("订单 · 山田美咲"), id: "SO-20481", status: { label: tr("待发货"), tone: "warn" }, meta: [{ label: tr("下单时间"), value: "2026-12-10 14:22" }, { label: tr("金额"), value: money(12800) }, { label: tr("支付"), value: tr("信用卡") }, { label: tr("配送"), value: tr("东京都 世田谷区") }] };
    case "FileList":
      return { title: tr("附件"), files: [{ name: tr("报价单-2026-12.pdf"), size: 284000, updated: "2026-12-10", owner: tr("佐藤") }, { name: tr("门店照片.jpg"), size: 3420000, updated: "2026-12-08", owner: tr("铃木") }, { name: tr("库存导出.csv"), size: 51200, updated: "2026-12-11", owner: tr("系统") }] };
    case "PeopleList":
      return { title: tr("医生"), people: [{ name: tr("田中 健"), role: tr("内科"), note: tr("周一、三、五上午"), available: true }, { name: tr("李 静"), role: tr("小儿科"), note: tr("可以用中文"), available: true }, { name: tr("佐藤 由美"), role: tr("皮肤科"), available: false }] };
    case "Breadcrumb":
      return { items: [tr("首页"), tr("订单"), tr("订单详情")] };
    case "CompareTable":
      return { title: tr("方案对比"), options: [{ name: tr("基础") }, { name: tr("专业") }], rows: [{ feature: tr("成员数"), values: ["3", tr("不限")] }, { feature: tr("导出"), values: [false, true] }], highlight: 1 };
    case "FilterBar":
      return { periods: ["30d", "90d", "all"], search: true };
    case "KeyValue":
      return { title: tr("信息"), items: [{ label: tr("项目"), value: tr("值") }] };
    case "Panel":
      return { title: tr("设置") };
    case "Upload":
      return { title: tr("上传文件"), accept: ".csv,.xlsx", maxSizeMB: 20 };
    case "TabBar":
      return { items: [{ label: tr("概览"), value: "overview" }, { label: tr("明细"), value: "detail" }] };
    case "CoverFlow":
      return { items: [tr("项目一"), tr("项目二"), tr("项目三"), tr("项目四"), tr("项目五")].map((x) => ({ title: x, caption: tr("一句说明") })) };
    case "TiltCard":
      return { title: tr("标题"), body: tr("一句说明这张卡片通向哪里。") };
    case "PlanPicker":
      return { plans: [{ id: "a", name: tr("基础"), monthly: 0, features: [tr("功能一")] }, { id: "b", name: tr("专业"), monthly: 49, yearly: 490, features: [tr("功能一"), tr("功能二")], recommended: true }] };
    case "Accordion":
      return { items: [{ q: tr("问题一"), a: tr("回答一") }, { q: tr("问题二"), a: tr("回答二") }] };
    case "Stepper":
      return { steps: [{ label: tr("第一步") }, { label: tr("第二步") }, { label: tr("完成") }] };
    case "CommandMenu":
      return { items: [{ label: tr("新建"), icon: "add" }, { label: tr("导出"), icon: "download" }] };
    case "Hero":
      return { title: tr("说清楚它为谁解决什么"), lead: tr("一句话补充怎么做到。"), actions: [{ label: tr("开始"), primary: true }] };
    case "Section":
    case "Band":
      return { title: tr("小节标题") };
    case "CommandSnippet":
      return { title: tr("三条命令跑起来"), lines: [{ cmd: "npm install", note: tr("装依赖") }, { cmd: "npm run dev", note: tr("本地打开") }, { cmd: "npm run check -- https://example.com", note: tr("检查任何网页") }] };
    case "EvidenceStrip":
      return { title: tr("为什么要查"), items: [{ value: "55", label: tr("AI 做的页面平均无障碍问题数"), source: "AudioEye 2026" }, { value: "81%", label: tr("开发者以为 AI 写的代码已经合规"), source: "AudioEye 2026" }] };
    case "FeatureList":
      return { lead: { title: tr("主要能力"), body: tr("具体说明。") }, items: [{ title: tr("能力二"), body: tr("说明") }, { title: tr("能力三"), body: tr("说明") }] };
    case "Quote":
      return { text: tr("（贴入真实的客户原话）"), name: tr("（真实姓名）"), org: tr("（公司）") };
    case "Footer":
      return { product: tr("产品名") };
    case "AxEmptyState":
      return { title: tr("还没有数据"), description: tr("导入一份表格开始。") };
    case "AxSegmented":
      return { label: tr("视图"), items: [{ label: tr("按周"), value: "week" }, { label: tr("按月"), value: "month" }] };
    case "AxMetadata":
      return { title: tr("详情"), items: [{ label: tr("状态"), value: tr("进行中") }] };
    case "AxDateRange":
      return { label: tr("日期范围") };
    case "Alert":
      return { title: tr("需要注意"), message: tr("说明具体情况。"), type: "warning" };
    case "Badge":
      return { text: tr("状态") };
    case "Button":
      return { label: tr("操作"), variant: "secondary" };
    case "Input":
      return { label: tr("名称"), name: "name", type: "text" };
    case "Select":
      return { label: tr("选项"), name: "option", options: ["A", "B", "C"] };
    case "Switch":
      return { label: tr("开关"), name: "toggle", checked: false };
    case "Tabs":
      return { tabs: [{ label: tr("一"), value: "1" }, { label: tr("二"), value: "2" }] };
    default:
      return {};
  }
}

/** data-bound defaults first; components without data defaults fall back to their gallery demo props */
export function defaultProps(type: string, datasets: Record<string, Row[]>): Record<string, unknown> {
  const base = baseDefaults(type, datasets) as Record<string, unknown>;
  if (Object.keys(base).length) return base;
  return { ...((ZH[type]?.demo as Record<string, unknown>) ?? ((defs[type] as any)?.example as Record<string, unknown>) ?? {}) };
}
