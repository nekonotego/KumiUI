/**
 * Component gallery copy: what each component is FOR, when NOT to use it, and how to try its interaction.
 * Demo props override the data-bound defaults where a richer example shows the component better.
 */
import { UI_LANG, trIn } from "../i18n/ui";
// the before/after screenshots are taken in each language (public/compare/*.en.webp, *.ja.webp; Chinese has no suffix)
const SHOT = UI_LANG === "zh" ? "" : `.${UI_LANG}`;
const tr = trIn("gallery");

export interface ZhCopy {
  title: string;
  use: string;
  avoid: string;
  tryIt?: string;
  demo?: Record<string, unknown>;
  wide?: boolean; // render the demo full-width
}

export const ZH: Record<string, ZhCopy> = {
  Panel: { title: tr("设置面板"), use: tr("把几个表单控件归成一组，比如“导出设置”"), avoid: tr("包图表或表格（会变成卡片套卡片）"), demo: { title: tr("导出设置"), note: tr("改完自动保存") } },
  FilterBar: { title: tr("筛选条"), use: tr("按时间段切换、全页搜索；页面上所有数据块一起跟着变"), avoid: tr("没有日期也没有长列表的页面"), tryIt: tr("点 30天 / 90天，或在搜索框输入“房租”"), wide: true },
  StatGroup: { title: tr("关键数字"), use: tr("用户第一眼要看的 2–4 个数，全部从数据算出来"), avoid: tr("堆 6–8 个 KPI；编造的涨跌幅"), tryIt: tr("数字会在筛选变化时平滑过渡"), wide: true },
  LineChart: { title: tr("趋势图"), use: tr("看一个量随时间怎么变；第一条线是主角，其余退后"), avoid: tr("少于 6 个时间点；没有顺序的分类"), tryIt: tr("鼠标移到线上看每个时间点的值"), wide: true },
  BarList: { title: tr("排名条"), use: tr("钱花到哪、谁贡献最多——比饼图好读"), avoid: tr("时间序列") },
  Heatmap: { title: tr("时段热力"), use: tr("看事情集中在星期几、几点发生（下单、工单、登录）"), avoid: tr("只有日期没有时间，或者数据少于 100 条"), tryIt: tr("把鼠标移到格子上看具体数"), wide: true },
  Form: { title: tr("表单"), use: tr("报名、联系、预约、一次要填好几项的设置"), avoid: tr("只有一两个字段（用设置面板）；在列表里新建一条（用侧滑表单）"), tryIt: tr("什么都不填直接点提交：错误汇总会拿到焦点，点每一条跳到对应的输入框"), demo: { title: tr("预约演示"), description: tr("工作日 24 小时内回复。"), fields: [{ label: tr("称呼"), required: true }, { label: tr("工作邮箱"), kind: "email", required: true, hint: tr("用来发会议链接") }, { label: tr("团队人数"), kind: "number", min: 1, max: 5000 }, { label: tr("想了解"), kind: "radio", options: [tr("页面检查"), tr("组件库"), tr("自己部署")], required: true }, { label: tr("补充说明"), kind: "textarea" }, { label: tr("同意我们按隐私政策处理这些信息"), kind: "checkbox", required: true }], submit: tr("预约"), success: tr("收到了，我们会发邮件给你约时间。") }, wide: true },
  BookingSlots: { title: tr("可预约时段"), use: tr("顾客自己约时间：诊所、理发、订位、咨询"), avoid: tr("员工排班（用周日历）；选日期范围（用日期范围）"), tryIt: tr("约满的那天不能选；方向键在时间之间移动；确认后可以改时间") },
  RecordHeader: { title: tr("记录详情头"), use: tr("订单、客户、工单这种“一条记录”的详情页顶部"), avoid: tr("列表页；页面标题（页面自带）"), tryIt: tr("点“复制”，编号进剪贴板，读屏会念“已复制”") },
  FileList: { title: tr("文件列表"), use: tr("附件、共享文档、导出文件"), avoid: tr("上传（用上传组件）"), tryIt: tr("切换“最近更新 / 按名称”排序") },
  PeopleList: { title: tr("成员列表"), use: tr("医生、店员、团队成员、联系人"), avoid: tr("带权限的账号管理（用表格）") },
  Breadcrumb: { title: tr("面包屑"), use: tr("两层以上的详情页，告诉人现在在哪"), avoid: tr("首页、官网") },
  CompareTable: { title: tr("对比表"), use: tr("几个方案或产品在多项功能上对比"), avoid: tr("只有一个方案；只比价格（用价格方案）"), tryIt: tr("手机上表格在自己的区域里横向滚动，表头不跟着丢"), demo: { title: tr("三个方案怎么选"), options: [{ name: tr("免费") }, { name: "Pro", note: tr("多数团队") }, { name: tr("自己部署") }], rows: [{ feature: tr("每天检查次数"), values: ["5", "100", tr("不限")] }, { feature: tr("自动修复"), values: [true, true, true] }, { feature: tr("远程 MCP"), values: [true, true, true] }, { feature: tr("数据留在自己那里"), values: [false, false, true] }, { feature: tr("需要自己维护"), values: [false, false, true] }], highlight: 1 }, wide: true },
  ProgressList: { title: tr("对比目标"), use: tr("每一项都有自己的目标线：库存对补货点、花费对预算"), avoid: tr("没有目标字段时，用排名条"), tryIt: tr("红色的是低于目标的项") },
  MonthGrid: { title: tr("月度格子"), use: tr("按年×月看收益或净额，正负用深浅区分"), avoid: tr("少于 3 个月的数据"), wide: true },
  DataTable: { title: tr("明细表"), use: tr("用户需要看到一条条真实记录时"), avoid: tr("只是想展示总数"), tryIt: tr("点表头排序，底部翻页"), wide: true },
  Kanban: { title: tr("看板"), use: tr("东西在阶段之间流动：商机、任务、工单"), avoid: tr("没有阶段/状态字段"), wide: true },
  Timeline: { title: tr("时间线"), use: tr("最近发生了什么：跟进记录、成交、操作日志"), avoid: tr("没有时间的数据"), tryIt: tr("点“再看 10 条”") },
  KeyValue: { title: tr("信息列表"), use: tr("几条固定事实：参数、账户信息"), avoid: tr("应该从数据算出来的数字") },
  Upload: { title: tr("上传"), use: tr("导入表格、附件、头像；每个文件有自己的进度和校验"), avoid: tr("根本不收文件的页面"), tryIt: tr("把任意文件拖进虚线框，或点“从电脑选择”"), demo: { title: tr("上传账单"), accept: ".csv,.xlsx", maxSizeMB: 5, hint: tr("第一行需要是表头") } },
  TabBar: { title: tr("标签栏"), use: tr("同一件事的 2–6 个视图；指示条会滑到选中的标签下"), avoid: tr("当主导航用（用侧栏）"), tryIt: tr("点不同标签，或用键盘左右方向键"), demo: { items: [{ label: tr("概览"), value: "a", icon: "dashboard" }, { label: tr("明细"), value: "b", icon: "list", count: 292 }, { label: tr("设置"), value: "c", icon: "settings" }] }, wide: true },
  ChatThread: { title: tr("AI 对话"), use: tr("产品里的助手、客服机器人：流式回答、工具调用、引用来源"), avoid: tr("一次性表单（用侧滑表单）"), tryIt: tr("在下面的输入框打字回车，回答会一个字一个字出来；点“调用 …”展开工具详情"), demo: { title: tr("店铺助手"), suggestions: [tr("上周退款为什么变多了？"), tr("帮我写一条新品通知")], messages: [{ role: "user", text: tr("这周哪个渠道卖得最好？") }, { role: "assistant", text: tr("这周天猫最好，销售额 ¥18,420，占 46%；京东 ¥9,860 排第二。小红书虽然只有 ¥2,100，但比上周涨了 38%，主要来自周三那篇种草笔记。"), tools: [{ name: "query_orders", detail: "range: 2026-12-01..07\ngroup_by: channel\nrows: 96", status: "ok" }], sources: [{ title: tr("订单表 · 12 月第 1 周") }, { title: tr("小红书笔记 #1204") }] }] }, wide: true },
  PromptBox: { title: tr("输入框"), use: tr("AI 功能的主输入：自动长高、附件、选模型、发送变停止"), avoid: tr("普通搜索（用筛选栏或命令面板）"), tryIt: tr("输入后按回车，发送键会变成停止"), demo: { placeholder: tr("描述要生成的页面…"), models: ["Claude Sonnet", "Claude Opus"], suggestions: [tr("电商订单后台"), tr("带价格的产品官网"), tr("客服工单看板")] }, wide: true },
  AgentRun: { title: tr("Agent 执行过程"), use: tr("展示 Agent 在做什么、做了什么：调研、部署、数据任务"), avoid: tr("静态说明步骤（用步骤条）"), tryIt: tr("点右上角“运行”，一步步走完；点某一步看工具输入输出"), demo: { title: tr("生成周报"), steps: [{ label: tr("读取本周订单"), tool: "query_orders", detail: "rows: 96" }, { label: tr("对比上周"), tool: "compare_periods", detail: "+6.8%" }, { label: tr("找出异常日"), tool: "detect_anomalies", detail: tr("12-03 偏低：新宿店") }, { label: tr("写摘要"), tool: "draft_summary" }, { label: tr("发到团队频道"), tool: "post_message" }], result: tr("周报已发到 #运营，3 人已读") } },
  Screens: { title: tr("多屏应用"), use: tr("一个应用里有几块屏幕，由侧栏切换（侧栏和它用同一个状态）"), avoid: tr("单页看板（用行排）"), tryIt: tr("在预览里点左边侧栏的项目，右边整屏会切换") },
  Screen: { title: tr("单个屏幕"), use: tr("放在多屏应用里，一块屏幕放几行区块"), avoid: tr("放在多屏应用外面"), tryIt: "-" },
  FeatureTabs: { title: tr("功能标签"), use: tr("产品官网讲 2–6 个能力，每个配一张大图；代替一排图标卡片"), avoid: tr("只有一个功能"), tryIt: tr("点左边的标签或用上下方向键，右边的大图会滑进来"), demo: { title: tr("一个后台，管住整个店"), items: [{ label: tr("订单"), title: tr("所有渠道的订单在一张表里"), body: tr("天猫、京东、官网和门店的订单自动合并，退款和待发货一眼能看到。"), points: [tr("按状态筛选"), tr("批量发货"), tr("退款原因统计")] }, { label: tr("库存"), title: tr("低于补货点前就提醒你"), body: tr("每个商品按自己的周销量算补货点，而不是一个统一数字。"), points: [tr("自动补货单"), tr("多仓库调拨")] }, { label: tr("客服"), title: tr("工单按优先级排好"), body: tr("紧急的单不会被埋在普通单里，超时会提前提醒。"), points: [tr("SLA 提醒"), tr("常用回复")] }] }, wide: true },
  StickyStory: { title: tr("滚动叙事"), use: tr("产品官网用 3–5 步讲一个流程：左边文字滚过去，右边画面固定并跟着换"), avoid: tr("应用页面；一页放两个"), tryIt: tr("滚动页面，右边的画面跟着左边的步骤换"), demo: { title: tr("从下单到收货"), steps: [{ title: tr("顾客下单"), body: tr("订单从任何渠道进来，都在同一张表里出现，状态清楚。") }, { title: tr("仓库拣货"), body: tr("系统按库位排好拣货顺序，扫码确认，不用纸单。") }, { title: tr("发货通知"), body: tr("物流单号自动回填到各平台，顾客收到通知。") }, { title: tr("售后跟进"), body: tr("退款和差评自动变成工单，按优先级分给客服。") }] }, wide: true },
  AppSidebar: { title: tr("应用侧栏"), use: tr("应用页面左侧导航，可以收成只剩图标"), avoid: tr("官网（用站点导航）"), tryIt: tr("点上面的箭头收起/展开，点不同项目看选中标记滑过去"), demo: { product: tr("茶路"), user: tr("王敏"), sections: [{ items: [{ label: tr("概览"), value: "home", icon: "home" }, { label: tr("订单"), value: "orders", icon: "cart", badge: 12 }, { label: tr("商品"), value: "products", icon: "package" }, { label: tr("客户"), value: "customers", icon: "users" }] }, { title: tr("设置"), items: [{ label: tr("团队"), value: "team", icon: "user" }, { label: tr("账单"), value: "billing", icon: "card" }] }] } },
  SlideOver: { title: tr("侧滑表单"), use: tr("不离开当前页面就能新建或编辑"), avoid: tr("很长的多步流程（用步骤条）"), tryIt: tr("点按钮打开，Tab 只在面板里循环，Esc 关闭"), demo: { trigger: tr("新建商品"), title: tr("新建商品"), description: tr("保存后会出现在商品列表的第一行。"), fields: [{ label: tr("名称"), placeholder: tr("例如：龙井 250g"), required: true }, { label: tr("分类"), type: "select", options: [tr("茶叶"), tr("茶具"), tr("礼盒")] }, { label: tr("价格（元）"), type: "number", placeholder: "0" }, { label: tr("说明"), type: "textarea" }], submit: tr("保存") } },
  NotificationCenter: { title: tr("通知中心"), use: tr("应用顶栏的铃铛：未读数、弹出列表、全部已读"), avoid: tr("营销页面"), tryIt: tr("点铃铛，再点“全部标为已读”或某条右边的 ×"), demo: { items: [{ id: "1", title: tr("新订单 SO240322"), body: tr("林女士 · ¥238"), time: tr("2 分钟前"), icon: "cart", unread: true }, { id: "2", title: tr("库存偏低：茶巾"), body: tr("剩 7 件，补货点 74"), time: tr("1 小时前"), icon: "package", unread: true }, { id: "3", title: tr("王敏回复了工单 T-3108"), time: tr("昨天"), icon: "message" }] } },
  Checklist: { title: tr("上线清单"), use: tr("第一次使用的设置、上线前检查"), avoid: tr("任务管理（用看板）"), tryIt: tr("点左边的方框打勾，进度条跟着走；全部完成会换成完成状态"), demo: { title: tr("开店准备"), items: [{ label: tr("连接支付"), detail: tr("支持微信、支付宝、信用卡"), done: true }, { label: tr("上架第一个商品"), detail: tr("至少一张图和价格"), action: tr("去上架") }, { label: tr("设置运费"), action: tr("去设置") }, { label: tr("邀请一位同事"), detail: tr("可以只给看订单的权限") }] } },
  WeekCalendar: { title: tr("周日程"), use: tr("预约、排班、会议这种一周内的安排"), avoid: tr("几个月的计划（用时间线）"), tryIt: tr("点一个日程，右上角显示详情"), demo: { title: tr("本周排班"), today: 2, events: [{ title: tr("新宿店早班"), day: 0, start: 9, end: 13, who: tr("佐藤"), tone: "a" }, { title: tr("供应商会议"), day: 1, start: 14, end: 15.5, tone: "b" }, { title: tr("新宿店晚班"), day: 2, start: 13, end: 18, who: tr("铃木"), tone: "a" }, { title: tr("盘点"), day: 2, start: 9.5, end: 11, tone: "c" }, { title: tr("新品拍摄"), day: 3, start: 10, end: 12.5, tone: "b" }, { title: tr("周会"), day: 4, start: 16, end: 17, tone: "c" }] }, wide: true },
  SortableList: { title: tr("拖动排序"), use: tr("让人自己定顺序：优先级、路线图、排名"), avoid: tr("顺序本来就由数据决定时（给表格排序）"), tryIt: tr("按住左边的点阵拖上拖下，序号会跟着变"), demo: { title: tr("本季度优先级"), items: [{ id: "a", label: tr("支付接入"), meta: tr("8 点") }, { id: "b", label: tr("官网改版"), meta: tr("5 点") }, { id: "c", label: tr("数据看板"), meta: tr("5 点") }, { id: "d", label: tr("客服工单自动分派"), meta: tr("3 点") }, { id: "e", label: tr("移动端适配"), meta: tr("8 点") }] } },
  SwipeDeck: { title: tr("滑卡筛选"), use: tr("一个个过很多候选：设计稿、线索、简历"), avoid: tr("需要并排比较的时候"), tryIt: tr("把卡片往右甩是保留，往左是跳过；也可以用方向键，Z 撤销"), demo: { title: tr("挑选首页方案"), items: [{ title: tr("方案 A · 账本"), body: tr("米白底，深绿结构色，衬线标题"), meta: tr("得分 96") }, { title: tr("方案 B · 港湾"), body: tr("浅灰底，海军蓝侧栏，橙色强调"), meta: tr("得分 92") }, { title: tr("方案 C · 石墨"), body: tr("深色顶栏，暖橙主按钮"), meta: tr("得分 90") }, { title: tr("方案 D · 抹茶"), body: tr("浅绿结构色，墨绿强调"), meta: tr("得分 88") }, { title: tr("方案 E · 钢灰"), body: tr("冷灰底，青柠强调"), meta: tr("得分 85") }] } },
  CompareSlider: { title: tr("前后对比"), use: tr("展示一次改动：改版前后、修图、旧版新版"), avoid: tr("超过两个版本"), tryIt: tr("拖中间的分割线，或者点一下任意位置"), demo: { title: tr("同一份数据：AI 默认生成 vs 组UI"), before: { label: tr("AI 默认生成"), image: `./compare/before${SHOT}.webp` }, after: { label: tr("组UI 规则组装"), image: `./compare/after${SHOT}.webp` } }, wide: true },
  Dock: { title: tr("放大快捷栏"), use: tr("在几个工具或应用之间跳转"), avoid: tr("栏目很多的主导航（用侧栏）"), tryIt: tr("鼠标从左扫到右，图标会跟着放大；点一下切换"), demo: { items: [{ label: tr("首页"), value: "home", icon: "home" }, { label: tr("收支"), value: "wallet", icon: "wallet" }, { label: tr("客户"), value: "deal", icon: "deal", badge: 3 }, { label: tr("图表"), value: "chart", icon: "chart" }, { label: tr("日历"), value: "cal", icon: "calendar" }, { label: tr("消息"), value: "msg", icon: "message", badge: 12 }, { label: tr("设置"), value: "set", icon: "settings" }] }, wide: true },
  Ticker: { title: tr("实时行情"), use: tr("实时变动的价格或数值"), avoid: tr("历史数据（用折线图）"), tryIt: tr("价格每秒左右跳一次，涨绿跌红闪一下；点右上角可以暂停"), demo: { title: tr("自选"), items: [{ symbol: "600519", name: tr("贵州茅台"), price: 1458.2 }, { symbol: "300750", name: tr("宁德时代"), price: 214.36 }, { symbol: "AAPL", name: "Apple", price: 231.5 }, { symbol: "NVDA", name: "NVIDIA", price: 138.9 }, { symbol: "7203", name: "トヨタ", price: 2841 }] } },
  GoalRing: { title: tr("目标环"), use: tr("1–3 个本期目标：销售额、注册数、完成任务"), avoid: tr("超过 3 个目标（用对比目标）"), tryIt: tr("鼠标移到右边某一行，只亮那一圈"), demo: { title: tr("十二月目标"), items: [{ label: tr("销售额"), value: 82862, target: 120000, unit: tr(" 元") }, { label: tr("新客户"), value: 41, target: 50 }, { label: tr("工单解决"), value: 23, target: 64 }] } },
  LiveFeed: { title: tr("实时动态"), use: tr("现在正在发生的事：下单、登录、部署"), avoid: tr("需要回查的历史（用时间线或表格）"), tryIt: tr("每隔两三秒进来一条新的，点右上角暂停"), demo: { title: tr("店铺动态"), items: [{ actor: tr("林女士"), action: tr("下单了"), target: tr("龙井 250g"), icon: "cart" }, { actor: tr("王敏"), action: tr("回复了工单"), target: "T-3108", icon: "message" }, { actor: tr("周先生"), action: tr("申请退款"), target: "SO240322", icon: "receipt" }, { actor: tr("杭州仓"), action: tr("发出了"), target: tr("12 个包裹"), icon: "shipping" }, { actor: tr("李哲"), action: tr("把商机推进到"), target: tr("谈判"), icon: "deal" }, { actor: tr("陈女士"), action: tr("收藏了"), target: tr("中秋礼盒"), icon: "star" }] } },
  Inbox: { title: tr("收件箱"), use: tr("一条一条处理的消息、工单、申请"), avoid: tr("需要按列排序的记录（用表格）"), tryIt: tr("点左边切换，按 J / K 上下，E 归档"), demo: { title: tr("收件箱"), items: [{ id: "1", from: tr("青木设计"), subject: tr("发票抬头需要修改"), preview: tr("上周的发票抬头写成了旧公司名，麻烦重开一张…"), time: "09:12", tag: tr("账单"), body: tr("上周的发票抬头写成了旧公司名，麻烦重开一张。新抬头和税号在附件里，谢谢。") }, { id: "2", from: tr("北辰物流"), subject: tr("API 返回 429"), preview: tr("从昨晚开始批量同步时频繁出现 429…"), time: "08:40", tag: tr("技术"), body: tr("从昨晚开始批量同步时频繁出现 429，每分钟大约 200 次请求。是不是限额调整了？") }, { id: "3", from: tr("禾田食品"), subject: tr("想升级到团队版"), preview: tr("目前 6 个人在用，想了解团队版的价格…"), time: tr("昨天"), tag: tr("销售") }, { id: "4", from: tr("白鹭酒店"), subject: tr("子账号权限"), preview: tr("前台的账号能不能只看订单不看报表？"), time: tr("昨天") }] }, wide: true },
  ExpandGrid: { title: tr("展开网格"), use: tr("每一项都有更多内容可看的图库：模板、商品、作品"), avoid: tr("数据记录"), tryIt: tr("点任意一块，它会放大成详情卡；按 Esc 收回"), demo: { title: tr("页面模板"), items: [tr("收支"), tr("客户管道"), tr("量化回测"), tr("电商订单"), tr("客服工单"), tr("库存补货")].map((t, i) => ({ title: t, meta: tr("{n} 个组件", { n: 4 + (i % 3) }), caption: tr("规则组装 · 得分 100"), body: tr("按数据形状自动挑组件和布局，配色按 60/30/10 分配，可以在编辑器里继续改。") })) }, wide: true },
  SettingsList: { title: tr("设置开关"), use: tr("开/关类的偏好设置"), avoid: tr("超过两个选项的选择（用下拉）"), tryIt: tr("点开关"), demo: { title: tr("通知"), items: [{ key: "a", label: tr("新订单"), detail: tr("每笔都提醒"), on: true }, { key: "b", label: tr("库存低于补货点"), detail: tr("每天 9 点汇总"), on: true }, { key: "c", label: tr("周报"), detail: tr("周一早上发到邮箱") }] } },
  PeriodCompare: { title: tr("本期对比"), use: tr("回答“比上个月/上周好还是差”，差多少一句话说清楚"), avoid: tr("数据不够两个完整周期"), tryIt: tr("鼠标沿曲线移动，看每一天的累计"), demo: { title: tr("近 30 天 vs 上一个 30 天"), source: "orders", x: "time", y: "amount", agg: "sum", days: 30, format: "currency" }, wide: true },
  Forecast: { title: tr("月底预测"), use: tr("有月度目标时：按现在的速度月底到多少、还差多少、每天要多少"), avoid: tr("没有目标；没有日期"), tryIt: tr("看虚线和目标线会不会相交"), demo: { title: tr("本月销售目标"), source: "orders", x: "time", y: "amount", agg: "sum", format: "currency" }, wide: true },
  Waterfall: { title: tr("瀑布图"), use: tr("解释一个净额是怎么来的：哪些往上推、哪些往下拉"), avoid: tr("数值都是正的（用排名条）"), tryIt: tr("鼠标放在柱子上看这一类的金额"), demo: { title: tr("从 0 到结余"), source: "transactions", category: "category", value: "amount", endLabel: tr("结余"), format: "currency" }, wide: true },
  Pivot: { title: tr("透视表"), use: tr("一个数字按两个维度交叉看：渠道 × 品类、城市 × 状态"), avoid: tr("只有一个维度（用排名条）"), tryIt: tr("右上角切换行和列"), demo: { title: tr("渠道 × 品类"), source: "orders", rows: "channel", cols: "category", value: "amount", agg: "sum", dims: ["channel", "category", "city", "status"], format: "currency" }, wide: true },
  Anomalies: { title: tr("异常日"), use: tr("每天运营的页面：哪天不正常、平常是多少、是哪一类造成的"), avoid: tr("少于约 30 天的数据"), demo: { title: tr("异常的日子"), source: "orders", x: "time", y: "amount", agg: "sum", by: "channel", format: "currency", limit: 5 } },
  SlaBoard: { title: tr("SLA 超时"), use: tr("客服/服务队列：按优先级看谁超过了响应目标"), avoid: tr("没有优先级或时长字段"), demo: { title: tr("超时的工单"), source: "tickets", priority: "priority", hours: "response_hours", status: "status",
    openStatuses: ["新建", "处理中", "待回复"], // i18n-skip: matched against the status values in the data
    targets: { 紧急: 1, 高: 4, 中: 24, 低: 48 }, label: "subject", limit: 5 } },
  Globe3D: { title: tr("3D 地球"), use: tr("讲“在哪里”：市场分布、仓库和物流线路、办公室"), avoid: tr("和地理无关的数据"), tryIt: tr("按住拖动旋转，松手有惯性；鼠标放在点上看数字"), demo: { title: tr("发货地和主要市场"), markers: [{ label: tr("杭州仓"), lat: 30.27, lon: 120.15, value: tr("发货地") }, { label: tr("东京"), lat: 35.68, lon: 139.69, value: tr("订单 38%") }, { label: tr("新加坡"), lat: 1.35, lon: 103.82, value: tr("订单 21%") }, { label: tr("洛杉矶"), lat: 34.05, lon: -118.24, value: tr("订单 17%") }, { label: tr("法兰克福"), lat: 50.11, lon: 8.68, value: tr("订单 9%") }] }, wide: true },
  DepthHero: { title: tr("景深首屏"), use: tr("产品官网第一屏，用真实的产品数字代替插画"), avoid: tr("工具页面；一页放两个"), tryIt: tr("鼠标在区块里移动，三块面板按不同深度跟着动"), demo: { title: tr("从杭州发货，三天到东京和新加坡"), subtitle: tr("库存、订单和物流在一个后台里看完。"), cta: tr("免费试用 14 天"), secondary: tr("看演示"), panels: [{ label: tr("本月销售额"), value: "¥82,862", note: tr("▲ 6.8% 近 30 天") }, { label: tr("在途包裹"), value: "126" }, { label: tr("平均送达"), value: tr("2.8 天") }] }, wide: true },
  CoverFlow: { title: tr("封面流"), use: tr("浏览一小组视觉内容：模板、商品、作品"), avoid: tr("需要逐项比较的数据（用表格）"), tryIt: tr("左右拖动、点两侧的封面，或用方向键"), demo: { items: [tr("收支"), tr("客户"), tr("策略"), tr("官网"), tr("导入"), tr("漏斗")].map((t, i) => ({ title: t, caption: [tr("趋势和去向"), tr("管道看板"), tr("净值回撤"), tr("价格和问答"), tr("分步上传"), tr("阶段转化")][i], meta: tr("{n} 个组件", { n: 3 + i }) })) } },
  TiltCard: { title: tr("倾斜卡片"), use: tr("2–3 个各自通往别处的展示项"), avoid: tr("一排 3 张一样的图标卡片（典型 AI 结构）"), tryIt: tr("鼠标在卡片上移动，它最多倾斜 6°"), demo: { title: tr("收支模板"), body: tr("趋势、去向、月度净额和明细，一页看完。"), meta: tr("4 个组件"), icon: "wallet" } },
  PlanPicker: { title: tr("方案选择"), use: tr("选套餐、选档位；价格随月付/年付切换平滑变化"), avoid: tr("超过 4 个选项"), tryIt: tr("切换“按月 / 按年”，看价格变化；用方向键换方案"), wide: true, demo: { yearlyLabel: tr("按年（省 2 个月）"), plans: [{ id: "free", name: tr("个人"), monthly: 0, features: [tr("本地运行"), tr("全部组件")] }, { id: "team", name: tr("团队"), monthly: 99, yearly: 990, features: [tr("共享组件库"), tr("模型组装")], recommended: true, note: tr("每席位") }, { id: "org", name: tr("企业"), monthly: 399, yearly: 3990, features: [tr("私有部署"), tr("审计日志")], note: tr("10 席起") }], cta: tr("继续") } },
  Accordion: { title: tr("折叠问答"), use: tr("用户真的会问的问题"), avoid: tr("把主要内容藏起来"), tryIt: tr("点问题展开"), demo: { items: [{ q: tr("必须接大模型吗？"), a: tr("不用。规则先组装，分数不够才交给模型。") }, { q: tr("数据会发给模型吗？"), a: tr("不会，模型只看到字段名和类型。") }] } },
  Stepper: { title: tr("步骤条"), use: tr("有先后顺序的任务：导入、开户、结账"), avoid: tr("彼此独立的几块内容（用标签栏）"), tryIt: tr("点“下一步”，进度条会推进"), wide: true, demo: { steps: [{ label: tr("选择文件"), detail: "CSV / Excel" }, { label: tr("核对字段") }, { label: tr("完成") }] } },
  CommandMenu: { title: tr("命令面板"), use: tr("页面多、操作多的应用；⌘K / Ctrl+K 直接跳转"), avoid: tr("只有一页的简单工具"), tryIt: tr("点它，或按 Ctrl+K，输入“导出”"), demo: { items: [{ label: tr("新建商机"), icon: "add", group: tr("客户") }, { label: tr("导出报表"), icon: "download", group: tr("收支") }, { label: tr("打开设置"), icon: "settings" }] } },
  Hero: { title: tr("开场区"), use: tr("官网第一屏：说清楚给谁解决什么；右侧可放封面流"), avoid: tr("应用内页面"), wide: true, demo: { title: tr("一句话，生成能直接用的数据页面"), lead: tr("给它一份表格和一句需求，它会挑组件、排版，并检查有没有 AI 味。"), actions: [{ label: tr("上传数据试试"), primary: true }, { label: tr("看示例") }] } },
  Section: { title: tr("普通段落"), use: tr("官网的大多数区块，放在主色底上"), avoid: "—", wide: true, demo: { title: tr("它做什么"), intro: tr("一句话说明这一段。") } },
  Band: { title: tr("深色色带"), use: tr("改变节奏的一两段（展示、引言），即 30% 结构色"), avoid: tr("每隔一段就来一条"), wide: true, demo: { title: tr("用样例数据生成的真实界面"), intro: tr("这一段在结构色上。") } },
  FeatureList: { title: tr("功能列表"), use: tr("一个主功能 + 横线分隔的其他功能，不对称排布"), avoid: tr("三张一样的图标卡片"), wide: true, demo: { lead: { title: tr("按数据挑组件"), body: tr("先看字段是日期、金额还是状态，再决定放趋势图、看板还是表格。"), icon: "layers" }, items: [{ title: tr("固定规则先组装"), body: tr("毫秒级、不花钱。") }, { title: tr("去 AI 味检查"), body: tr("40 多条规则 + 渲染后再测。") }, { title: tr("拖动微调"), body: tr("点选、拖动、对比几种排法。") }] } },
  Quote: { title: tr("引言"), use: tr("有真实客户原话时"), avoid: tr("需要编一个的时候——宁可不放"), demo: { text: tr("（在这里贴入真实客户的原话）"), name: tr("（真实姓名）"), role: tr("（职位）"), org: tr("（公司）") } },
  Footer: { title: tr("页脚"), use: tr("官网底部：产品名、最多 3 列链接、一句事实"), avoid: tr("应用页"), wide: true, demo: { product: "KumiUI", note: tr("MIT 许可。"), columns: [{ title: tr("产品"), links: [tr("组件"), tr("模板")] }, { title: tr("开发"), links: [tr("文档"), "A2UI"] }] } },
  AxEmptyState: { title: tr("空状态（Astryx）"), use: tr("还没有数据时，告诉用户缺什么、下一步做什么"), avoid: tr("当装饰"), demo: { title: tr("还没有导入数据"), description: tr("上传一份表格，或者从示例开始。") } },
  AxSegmented: { title: tr("分段切换（Astryx）"), use: tr("同一视图的 2–5 种模式，比如按周 / 按月"), avoid: tr("当导航"), tryIt: tr("点不同分段") },
  AxMetadata: { title: tr("详情列表（Astryx）"), use: tr("一条记录的属性"), avoid: tr("要计算的数字") },
  AxDateRange: { title: tr("日期范围（Astryx）"), use: tr("超出筛选条预设的自定义时间段；全页数据跟着过滤"), avoid: tr("没有日期的数据"), tryIt: tr("打开日历选一个范围") },
  Alert: { title: tr("提示条"), use: tr("真实存在、需要用户知道的情况：超预算、同步失败"), avoid: tr("欢迎语、小贴士"), demo: { title: tr("本月餐饮已超预算"), message: tr("超出 ¥320，主要来自外卖。"), type: "warning" } },
  Badge: { title: tr("徽章"), use: tr("会变化的状态"), avoid: tr("装饰；一页超过 3 个"), demo: { text: tr("已同步"), variant: "secondary" } },
  Button: { title: tr("按钮"), use: tr("面板里的操作"), avoid: tr("页面级主操作（用页头的按钮）"), demo: { label: tr("保存"), variant: "primary" } },
  Input: { title: tr("单行输入框"), use: tr("文字或数字"), avoid: "—", demo: { label: tr("预算上限"), name: "budget", type: "number", placeholder: tr("例如 5000") } },
  Select: { title: tr("下拉选择"), use: tr("3–12 个选项里选一个"), avoid: tr("只有 2 个选项（用开关）"), demo: { label: tr("货币"), name: "ccy", options: ["CNY", "JPY", "USD"] } },
  Switch: { title: tr("开关"), use: tr("开 / 关"), avoid: "—", demo: { label: tr("超预算时提醒"), name: "alert", checked: true } },
  Tabs: { title: tr("标签"), use: tr("不需要动画指示条的简单切换"), avoid: tr("主导航"), demo: { tabs: [{ label: tr("按周"), value: "w" }, { label: tr("按月"), value: "m" }] } },
  Funnel: { title: tr("转化漏斗（示例模组）"), use: tr("有先后阶段、会流失的过程：线索 → 成交"), avoid: tr("阶段之间没有先后顺序；少于 3 层"), wide: true },
};

export const GROUPS: [string, string][] = [
  ["ai", tr("AI 应用")],
  ["metric", tr("指标")],
  ["chart", tr("图表")],
  ["table", tr("表格")],
  ["workflow", tr("流程")],
  ["detail", tr("详情")],
  ["motion", tr("交互动效")],
  ["site", tr("官网区块")],
  ["control", tr("控件")],
  ["feedback", tr("反馈")],
  ["astryx", "Astryx"],
  ["layout", tr("布局")],
];
