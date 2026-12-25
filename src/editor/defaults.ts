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
    case "PostList":
      return { title: tr("文章"), posts: [{ title: tr("我们为什么只用当季的豆子"), note: tr("从产地、烘焙到冲煮，说说换季时我们会改什么。") }, { title: tr("开店第一年学到的三件事") }] };
    case "PeopleList":
      return { title: tr("医生"), people: [{ name: tr("田中 健"), role: tr("内科"), note: tr("周一、三、五上午"), available: true }, { name: tr("李 静"), role: tr("小儿科"), note: tr("可以用中文"), available: true }, { name: tr("佐藤 由美"), role: tr("皮肤科"), available: false }] };
    case "Toast":
      return { label: tr("保存草稿"), message: tr("草稿已保存"), tone: "pos", undo: true, icon: "check" };
    case "EditableList":
      return { title: tr("门店信息"), items: [{ label: tr("店名"), value: tr("青叶咖啡 三轩茶屋店") }, { label: tr("电话"), value: "03-1234-5678" }, { label: tr("座位数"), value: 24, kind: "number" }, { label: tr("营业时间"), value: tr("8:00–20:00，周二休息") }] };
    case "Cart":
      return { title: tr("购物车"), shipping: 600, freeShippingAt: 5000, codes: [{ code: "SPRING10", percent: 10 }], items: [{ name: tr("手冲咖啡豆 200g"), detail: tr("中度烘焙 · 研磨：滤纸"), price: 1600, qty: 2 }, { name: tr("滤纸 100 张"), price: 480, qty: 1 }, { name: tr("陶瓷滤杯"), detail: tr("白色"), price: 2400, qty: 1 }] };
    case "CohortGrid":
      return { title: tr("每周新用户的留存"), period: tr("周"), cohorts: [{ label: tr("3 月 3 日"), size: 420, values: [1, 0.46, 0.38, 0.33, 0.31] }, { label: tr("3 月 10 日"), size: 388, values: [1, 0.49, 0.4, 0.36] }, { label: tr("3 月 17 日"), size: 451, values: [1, 0.52, 0.43] }, { label: tr("3 月 24 日"), size: 407, values: [1, 0.5] }] };
    case "Masonry":
      return { title: tr("客人的留言"), columns: 3, items: [{ title: tr("手冲很稳"), text: tr("连着来了三周，每次的味道都一样，这点很难得。"), meta: tr("3 月 · 常客") }, { title: tr("座位有点少"), text: tr("周末下午基本要等。"), meta: tr("3 月") }, { title: tr("可以带电脑"), text: tr("靠窗有插座，店员不会催。坐了一下午，续了两杯。网速也够开视频会议。"), meta: tr("2 月") }, { title: tr("豆子新鲜"), text: tr("袋子上写着烘焙日期。"), meta: tr("2 月") }, { title: tr("甜点一般"), text: tr("蛋糕偏甜，咖啡更值得点。"), meta: tr("1 月") }] };
    case "MentionInput":
      return { label: tr("给这张工单加备注"), placeholder: tr("写下进展，输入 @ 提到同事"), max: 280, people: [{ name: tr("林晓"), detail: tr("客服") }, { name: tr("陈默"), detail: tr("后端") }, { name: tr("周宁"), detail: tr("设计") }, { name: tr("佐藤健"), detail: tr("运营") }] };
    case "PasswordField":
      return { label: tr("新密码"), minLength: 12, hint: tr("用密码管理器生成的长密码最省事") };
    case "Tour":
      return { title: tr("第一次用这个看板"), steps: [{ title: tr("先选时间范围"), text: tr("右上角的日期决定下面所有数字的范围。") }, { title: tr("点数字看明细"), text: tr("每个大数字都能点开，看它是由哪些记录算出来的。") }, { title: tr("导出给同事"), text: tr("表格右上角可以导出当前筛选后的结果。") }] };
    case "UnsavedBar":
      return { title: tr("通知设置"), fields: [{ label: tr("接收邮件的地址"), value: "ops@example.com" }, { label: tr("每日摘要发送时间"), value: "09:00" }, { label: tr("超过多少分钟没回复就提醒"), value: "30" }] };
    case "Checkout":
      return { title: tr("付款"), total: 6080, methods: [{ label: tr("信用卡 ···· 4242"), detail: tr("Visa，2028 年 9 月到期") }, { label: tr("信用卡 ···· 1881"), detail: tr("这张卡在示例里会被拒绝") }, { label: tr("便利店付款"), detail: tr("下单后 3 天内付款") }], decline: tr("信用卡 ···· 1881") };
    case "Gallery":
      return { title: tr("修改前后"), images: [{ src: "./compare/before.webp", alt: tr("修改前的页面"), caption: tr("修改前：三张一样的卡片、渐变标题") }, { src: "./compare/after.webp", alt: tr("修改后的页面"), caption: tr("修改后：主次分明，数字来自数据") }, { alt: tr("店内照片（还没有上传）") }] };
    case "GradientHeadline":
      return { text: tr("今年春天的新菜单"), sub: tr("展示级效果：只在品牌要求时用一处") };
    case "GlowCard":
      return { title: tr("准备好上线了吗"), body: tr("先过一遍检查，再把链接发给客户。"), action: tr("检查一个网页") };
    case "MagneticButton":
      return { label: tr("预约参观"), icon: "calendar" };
    case "CursorArea":
      return { title: tr("作品：青叶咖啡的新官网"), text: tr("2026 年春 · 品牌、网站、菜单"), label: tr("查看") };
    case "RevealList":
      return { title: tr("我们怎么做一个网站"), items: [{ title: tr("先聊清楚"), body: tr("一小时，弄明白谁来看、来做什么。") }, { title: tr("出三个方向"), body: tr("同一份内容，三种差别很大的排法。") }, { title: tr("上线前检查"), body: tr("无障碍、手机排版、联系方式，逐项过。") }] };
    case "ParallaxBand":
      return { title: tr("每一页上线前都检查过"), text: tr("展示级效果：一页最多一条。") };
    case "BulkList":
      return { title: tr("共享文件"), noun: tr("个文件"), items: [{ id: "f1", label: tr("报价单-2026-12.pdf"), detail: tr("佐藤 · 昨天更新"), meta: "284 KB" }, { id: "f2", label: tr("门店照片.jpg"), detail: tr("铃木 · 3 天前"), meta: "3.4 MB" }, { id: "f3", label: tr("库存导出.csv"), detail: tr("系统 · 今天"), meta: "51 KB" }, { id: "f4", label: tr("合同草稿.docx"), detail: tr("田中 · 上周"), meta: "96 KB" }] };
    case "ConfirmAction":
      return { label: tr("删除这个项目"), title: tr("删除“春季菜单”？"), message: tr("项目里的 12 个页面和所有评论会一起删除。30 天内可以在回收站恢复。"), mode: "dialog", confirm: tr("删除项目"), done: tr("已删除“春季菜单”") };
    case "Sheet":
      return { trigger: tr("选择配送方式"), title: tr("配送方式"), description: tr("下午 3 点前下单，当天发货。"), items: [{ label: tr("普通快递"), detail: tr("2–3 天 · 免运费"), icon: "shipping" }, { label: tr("次日达"), detail: tr("明天送到 · {price}", { price: money(600) }), icon: "clock" }, { label: tr("到店自取"), detail: tr("今天 17:00 后可取"), icon: "location" }] };
    case "Menu":
      return { label: tr("更多操作"), items: [{ label: tr("重命名"), icon: "edit", shortcut: "F2" }, { label: tr("复制链接"), icon: "link" }, { label: tr("移动到…"), icon: "folder" }, { label: tr("导出"), icon: "download", disabled: true }, { label: tr("删除"), icon: "delete", danger: true }] };
    case "ChoiceGroup":
      return { title: tr("想收到哪些通知"), mode: "multiple", layout: "cards", max: 2, selected: ["order"], options: [{ label: tr("订单状态"), detail: tr("发货、签收、退款"), value: "order" }, { label: tr("预约提醒"), detail: tr("前一天和当天早上"), value: "booking" }, { label: tr("优惠活动"), detail: tr("每月最多两次"), value: "promo" }] };
    case "RangeSlider":
      return { label: tr("配送距离"), min: 0, max: 40, step: 1, range: [5, 18], unit: " km", bins: [2, 5, 9, 14, 18, 22, 17, 12, 8, 6, 4, 3, 2, 1, 1, 1] };
    case "Quantity":
      return { label: tr("人数"), value: 2, min: 1, max: 8, unit: tr("位") };
    case "SearchBox":
      return { label: tr("找客户"), placeholder: tr("输入姓名或公司"), recent: [tr("山田美咲")], options: [{ label: tr("山田美咲"), detail: tr("青叶设计") }, { label: tr("山本健一"), detail: tr("北海商事") }, { label: tr("李静"), detail: tr("和光贸易") }, { label: tr("佐藤由美"), detail: tr("青叶设计") }, { label: tr("田中健"), detail: tr("东和物流") }] };
    case "Pagination":
      return { total: 1284, pageSize: 20, page: 3, sizes: [10, 20, 50], noun: tr("条") };
    case "ProgressBar":
      return { label: tr("导入客户名单"), value: 64, detail: tr("已处理 812 行，共 1,268 行") };
    case "CodeInput":
      return { label: tr("输入短信里的 6 位验证码"), length: 6, expect: "246810", hint: tr("示例里的正确验证码是 246810；可以直接粘贴"), resend: 30 };
    case "TagInput":
      return { label: tr("擅长的服务"), tags: [tr("剪发"), tr("染发")], suggestions: [tr("烫发"), tr("头皮护理"), tr("儿童剪发")], max: 5 };
    case "Rating":
      return { title: tr("顾客评价"), counts: [3, 5, 14, 62, 128], input: true };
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
    // a shop's own parts start as marked gaps on any page: they have no sample data to show, and an empty start was not
    // even a valid block (the price list showed a raw validation message to whoever added it, 2026-12-25)
    case "Funnel":
    {
      // the first data that has a column of stages, and the stages it really holds
      const held = (rows: Row[], k: string) => [...new Set(rows.map((r) => String(r[k] ?? "")).filter(Boolean))];
      for (const [source, rows] of Object.entries(datasets)) for (const stage of Object.keys(rows[0] ?? {}).filter((k) => /stage|status|阶段|状态/i.test(k))) { // i18n-skip
        const stages = held(rows, stage).slice(0, 6); if (stages.length >= 2) return { title: tr("按阶段的转化"), source, stage, stages, agg: "count" };
      }
      return { title: tr("按阶段的转化"), source: Object.keys(datasets)[0] ?? "", stage: "", stages: ["1", "2"], agg: "count" };
    }
    case "PriceMenu":
      return { title: tr("价目表"), groups: [{ name: "", items: [{ name: tr("名称写在这里"), price: tr("价格写在这里") }] }] };
    case "PictureList":
      return { title: tr("我们卖的"), items: [{ name: tr("名称写在这里"), price: tr("价格写在这里") }] };
    case "OpeningHours":
      return { title: tr("营业时间"), days: [] };
    case "StoreLocation":
      return { title: tr("怎么来"), hours: tr("营业时间写在这里"), address: tr("地址写在这里") };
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
