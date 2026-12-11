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
      return timed ? { source: timed.name, items: [{ label: "合计", field: num(timed), agg: "sum", format: fmtOf(timed, num(timed)) }, { label: "条数", agg: "count", format: "integer" }] } : {};
    case "LineChart":
      return timed ? { title: "趋势", source: timed.name, x: pick(timed, "date"), y: [num(timed)], bucket: "week", agg: "sum", format: fmtOf(timed, num(timed)) } : {};
    case "BarList":
      return cat ? { title: "排名", source: cat.name, category: pick(cat, ["category", "person"]), value: num(cat), agg: "sum", format: fmtOf(cat, num(cat)) } : {};
    case "Heatmap": {
      const t = ps.find((p) => p.fields.some((f) => f.kind === "date" && /time|时间/.test(f.name)));
      return t ? { title: "下单时段", source: t.name, time: t.fields.find((f) => /time|时间/.test(f.name))!.name, agg: "count", hours: [8, 23] } : {};
    }
    case "ProgressList": {
      const t = ps.find((p) => p.fields.some((f) => /reorder|target|budget|目标|预算/.test(f.name)));
      if (!t) return {};
      const tg = t.fields.find((f) => /reorder|target|budget|目标|预算/.test(f.name))!.name;
      return { title: "低于目标", source: t.name, label: pick(t, ["text", "category"])!, value: t.fields.find((f) => f.kind === "number" && f.name !== tg)!.name, target: tg, limit: 8 };
    }
    case "MonthGrid":
      return timed ? { title: "按月", source: timed.name, date: pick(timed, "date"), value: num(timed), agg: "sum", format: fmtOf(timed, num(timed)) } : {};
    case "DataTable":
      return any ? { title: "明细", source: any.name, columns: any.fields.slice(0, 5).map((f) => ({ field: f.name, label: f.name })), pageSize: 8 } : {};
    case "Kanban":
      return stat ? { title: "看板", source: stat.name, stage: pick(stat, "status"), cardTitle: pick(stat, ["text", "category"]) ?? pick(stat, "status") } : {};
    case "Timeline": {
      const t = ps.find((p) => has(p, "date") && has(p, "text"));
      return t ? { title: "最近", source: t.name, date: pick(t, "date"), label: pick(t, "text"), limit: 8 } : {};
    }
    case "Form":
      return { title: "联系我们", fields: [{ label: "称呼", required: true }, { label: "邮箱", kind: "email", required: true }, { label: "想聊什么", kind: "textarea" }], submit: "发送" };
    case "BookingSlots":
      return { title: "选时间", duration: 30, days: [{ label: "周五", date: "12/12", slots: ["09:30", "10:00", "10:30", "11:00", "14:00", "14:30", "15:00"], taken: ["10:00", "14:30"] }, { label: "周六", date: "12/13", slots: ["10:00", "10:30", "11:00"], taken: ["10:00", "10:30", "11:00"] }, { label: "周一", date: "12/15", slots: ["09:30", "10:00", "15:00", "15:30"], taken: [] }], note: "请提前 10 分钟到，带上保险证。改约或取消请提前一天。" };
    case "RecordHeader":
      return { title: "订单 · 山田美咲", id: "SO-20481", status: { label: "待发货", tone: "warn" }, meta: [{ label: "下单时间", value: "2026-12-10 14:22" }, { label: "金额", value: "¥ 12,800" }, { label: "支付", value: "信用卡" }, { label: "配送", value: "东京都 世田谷区" }] };
    case "FileList":
      return { title: "附件", files: [{ name: "报价单-2026-12.pdf", size: 284000, updated: "2026-12-10", owner: "佐藤" }, { name: "门店照片.jpg", size: 3420000, updated: "2026-12-08", owner: "铃木" }, { name: "库存导出.csv", size: 51200, updated: "2026-12-11", owner: "系统" }] };
    case "PeopleList":
      return { title: "医生", people: [{ name: "田中 健", role: "内科", note: "周一、三、五上午", available: true }, { name: "李 静", role: "小儿科", note: "可以用中文", available: true }, { name: "佐藤 由美", role: "皮肤科", available: false }] };
    case "Breadcrumb":
      return { items: ["首页", "订单", "订单详情"] };
    case "CompareTable":
      return { title: "方案对比", options: [{ name: "基础" }, { name: "专业" }], rows: [{ feature: "成员数", values: ["3", "不限"] }, { feature: "导出", values: [false, true] }], highlight: 1 };
    case "FilterBar":
      return { periods: ["30d", "90d", "all"], search: true };
    case "KeyValue":
      return { title: "信息", items: [{ label: "项目", value: "值" }] };
    case "Panel":
      return { title: "设置" };
    case "Upload":
      return { title: "上传文件", accept: ".csv,.xlsx", maxSizeMB: 20 };
    case "TabBar":
      return { items: [{ label: "概览", value: "overview" }, { label: "明细", value: "detail" }] };
    case "CoverFlow":
      return { items: ["一", "二", "三", "四", "五"].map((x) => ({ title: `项目${x}`, caption: "一句说明" })) };
    case "TiltCard":
      return { title: "标题", body: "一句说明这张卡片通向哪里。" };
    case "PlanPicker":
      return { plans: [{ id: "a", name: "基础", monthly: 0, features: ["功能一"] }, { id: "b", name: "专业", monthly: 49, yearly: 490, features: ["功能一", "功能二"], recommended: true }] };
    case "Accordion":
      return { items: [{ q: "问题一", a: "回答一" }, { q: "问题二", a: "回答二" }] };
    case "Stepper":
      return { steps: [{ label: "第一步" }, { label: "第二步" }, { label: "完成" }] };
    case "CommandMenu":
      return { items: [{ label: "新建", icon: "add" }, { label: "导出", icon: "download" }] };
    case "Hero":
      return { title: "说清楚它为谁解决什么", lead: "一句话补充怎么做到。", actions: [{ label: "开始", primary: true }] };
    case "Section":
    case "Band":
      return { title: "小节标题" };
    case "CommandSnippet":
      return { title: "三条命令跑起来", lines: [{ cmd: "npm install", note: "装依赖" }, { cmd: "npm run dev", note: "本地打开" }, { cmd: "npm run check -- https://example.com", note: "检查任何网页" }] };
    case "EvidenceStrip":
      return { title: "为什么要查", items: [{ value: "55", label: "AI 做的页面平均无障碍问题数", source: "AudioEye 2026" }, { value: "81%", label: "开发者以为 AI 写的代码已经合规", source: "AudioEye 2026" }] };
    case "FeatureList":
      return { lead: { title: "主要能力", body: "具体说明。" }, items: [{ title: "能力二", body: "说明" }, { title: "能力三", body: "说明" }] };
    case "Quote":
      return { text: "（贴入真实的客户原话）", name: "（真实姓名）", org: "（公司）" };
    case "Footer":
      return { product: "产品名" };
    case "AxEmptyState":
      return { title: "还没有数据", description: "导入一份表格开始。" };
    case "AxSegmented":
      return { label: "视图", items: [{ label: "按周", value: "week" }, { label: "按月", value: "month" }] };
    case "AxMetadata":
      return { title: "详情", items: [{ label: "状态", value: "进行中" }] };
    case "AxDateRange":
      return { label: "日期范围" };
    case "Alert":
      return { title: "需要注意", message: "说明具体情况。", type: "warning" };
    case "Badge":
      return { text: "状态" };
    case "Button":
      return { label: "操作", variant: "secondary" };
    case "Input":
      return { label: "名称", name: "name", type: "text" };
    case "Select":
      return { label: "选项", name: "option", options: ["A", "B", "C"] };
    case "Switch":
      return { label: "开关", name: "toggle", checked: false };
    case "Tabs":
      return { tabs: [{ label: "一", value: "1" }, { label: "二", value: "2" }] };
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
