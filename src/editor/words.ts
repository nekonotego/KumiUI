/** The words the editor uses for a block's settings and for what each one offers. A person never reads a setting's name in the code. */
import { trIn } from "../i18n/ui";
const tr = trIn("editor");

/** what a setting is called for the person editing; a name not listed shows as written in the schema */
export const FIELD: Record<string, string> = {
  title: tr("标题"), label: tr("文字"), items: tr("条目"), value: tr("值"), currency: tr("货币"), icon: tr("图标"), look: tr("排法"),
  detail: tr("说明"), name: tr("名字"), placeholder: tr("框里的提示"), image: tr("图片地址"), body: tr("正文"), meta: tr("补充"),
  note: tr("备注"), max: tr("最多"), min: tr("最少"), text: tr("文字"), product: tr("名字"), description: tr("说明"), options: tr("选项"),
  hint: tr("提示"), steps: tr("步骤"), caption: tr("图下说明"), href: tr("链接"), primary: tr("主按钮"), actions: tr("按钮"),
  status: tr("状态"), columns: tr("列"), fields: tr("填写项"), message: tr("消息"), unit: tr("单位"), alt: tr("图片说明（给看不见的人）"),
  price: tr("价格"), subtitle: tr("副标题"), submit: tr("提交按钮"), success: tr("提交后显示"), required: tr("必填"), kind: tr("类型"),
  date: tr("日期"), people: tr("人"), role: tr("职务"), posts: tr("文章"), lead: tr("导语"), intro: tr("开头一段"),
  cta: tr("按钮文字"), tone: tr("底色"), q: tr("问题"), a: tr("回答"), single: tr("一次只展开一个"), plans: tr("套餐"),
  groups: tr("分组"), monthly: tr("月价"), yearly: tr("年价"), features: tr("包含"), recommended: tr("推荐"), feature: tr("项目"), values: tr("各列的值"),
  rows: tr("行"), highlight: tr("推荐第几项（从 0 数）"), group: tr("分组"), tag: tr("标签"), time: tr("时间"), size: tr("大小"),
  updated: tr("更新时间"), owner: tr("负责人"), available: tr("今天在"), hours: tr("营业时间"), facts: tr("店的信息"), contact: tr("联系"),
  sizes: tr("尺寸"), code: tr("代码"), images: tr("图片"), src: tr("图片地址"), links: tr("链接"), sections: tr("区块"), proof: tr("证明"),
  nav: tr("导航"), layout: tr("版式"), type: tr("类型"), variant: tr("样式"), total: tr("合计"), done: tr("完成"), checked: tr("已勾选"),
  disabled: tr("不能点"), tabs: tr("页签"), from: tr("从"), to: tr("到"), events: tr("日程"), day: tr("哪天"), start: tr("开始"), end: tr("结束"),
  who: tr("谁"), qty: tr("数量"), amount: tr("金额"), percent: tr("百分比"), lines: tr("行"), cmd: tr("命令"), noun: tr("一条叫什么"),
  op: tr("算法"), desc: tr("从大到小"), sticky: tr("表头和首列固定"), days: tr("日期"), slots: tr("可约的时间"), taken: tr("已约的时间"),
  duration: tr("每次多久"), confirm: tr("确认按钮"), files: tr("文件清单"), word: tr("要输入的确认词"), step: tr("每次加减多少"), recent: tr("最近搜过的"),
  retry: tr("重试按钮"), length: tr("几位"), resend: tr("重新发送按钮"), tags: tr("标签"), suggestions: tr("建议"), counts: tr("各星级的人数"),
  imageAlt: tr("图片说明（给看不见的人）"), details: tr("详细信息"), add: tr("加入按钮"), all: tr("“全部”叫什么"), accept: tr("接受"), decline: tr("拒绝时的文字"),
  more: tr("了解更多的文字"), until: tr("截止日期"), place: tr("地点"), seats: tr("座位"), unitPrice: tr("单价"), per: tr("按什么算"), presets: tr("常用数量"), spots: tr("标注点"),
  cutoff: tr("几点前下单"), shipDays: tr("哪几天发货"), leadDays: tr("几天送到"), undo: tr("撤销按钮"), shipping: tr("运费"), freeShippingAt: tr("满多少免运费"),
  codes: tr("优惠码"), checkout: tr("结账按钮"), methods: tr("付款方式"), pay: tr("付款按钮"), cohorts: tr("各批用户"), period: tr("周期"),
  send: tr("发送按钮"), minLength: tr("至少几位"), save: tr("保存按钮"), sub: tr("副标题"), maxSizeMB: tr("每个文件最大（MB）"), multiple: tr("可以选多个"),
  count: tr("数量"), yearlyLabel: tr("年付叫什么"), keepLabel: tr("留下按钮"), skipLabel: tr("跳过按钮"), before: tr("之前"), after: tr("之后"),
  seed: tr("示例图编号"), badge: tr("角标"), subject: tr("主题"), preview: tr("摘要"), on: tr("默认打开"), messages: tr("消息"),
  today: tr("今天是哪天"), checks: tr("填写检查"), open: tr("几点开"), close: tr("几点关"), closed: tr("休息"), exceptions: tr("特别日子"),
  timezone: tr("时区"), address: tr("地址"), phone: tr("电话"), transit: tr("怎么坐车"), parking: tr("停车"), mapUrl: tr("地图链接"),
  yearAgo: tr("和去年同期比"), startLabel: tr("起点叫什么"), endLabel: tr("终点叫什么"), cols: tr("列"), dims: tr("按哪几项分"), by: tr("按什么分"),
  window: tr("看多长一段"), threshold: tr("超过多少算异常"), within: tr("最近多少天"), priority: tr("优先级"), openStatuses: tr("算未处理的状态"), targets: tr("目标时限"),
};

/** settings that wire a block to data or state: kept, but folded away under "more" */
export const TECH = new Set(["statePath", "source", "agg", "where", "metric", "format", "id", "key", "action", "validateOn", "live", "bucket", "cumulative", "x", "y", "spans", "kstyle", "colours", "face", "roomy", "larger", "sort", "limit", "mode", "trigger", "args", "target", "field", "stage", "stages", "cardTitle", "cardMeta", "actor", "category", "absolute", "periods", "search", "labels", "bins", "range", "input", "expect", "page", "pageSize", "selected", "defaultValue", "ratio", "symbol", "shortcut", "danger", "tools", "sources", "models", "tool", "seconds", "result", "points", "screens", "unread", "user", "compact", "ctaHref", "covers", "org"]);

/** the layouts and tones a block offers, in words */
const CHOICE: Record<string, string> = {
  lines: tr("一行一项"), columns: tr("分栏"), large: tr("大字"), tiles: tr("方块"), cards: tr("卡片"), centred: tr("居中"),
  rows: tr("一人一行"), names: tr("只写名字"), row: tr("横排"), stack: tr("竖排"), split: tr("左右分开"),
  plain: tr("不加底色"), tint: tr("浅底"), wash: tr("淡彩底"), deep: tr("深底"), band: tr("色带"), wide: tr("通栏"),
  // the same word can name two things (a card in the icons, a card as an arrangement): those are looked up with the setting's name in front
  "icon.copy": tr("叠着的两张纸"), "icon.home": tr("首页"), "icon.dashboard": tr("仪表盘"), "icon.wallet": tr("钱包"), "icon.receipt": tr("收据"), "icon.chart": tr("图表"),
  "icon.trend-up": tr("上升"), "icon.trend-down": tr("下降"), "icon.users": tr("一群人"), "icon.user": tr("一个人"), "icon.company": tr("公司"),
  "icon.briefcase": tr("公文包"), "icon.deal": tr("握手"), "icon.phone": tr("电话机"), "icon.mail": tr("信封"), "icon.calendar": tr("日历"), "icon.clock": tr("时钟"),
  "icon.search": tr("放大镜"), "icon.filter": tr("漏斗形"), "icon.settings": tr("齿轮"), "icon.upload": tr("向上箭头（上传）"), "icon.cloud-upload": tr("云（上传）"),
  "icon.download": tr("向下箭头（下载）"), "icon.file": tr("一页纸"), "icon.document": tr("有字的纸"), "icon.folder": tr("文件夹"), "icon.image": tr("一张图"),
  "icon.link": tr("链条"), "icon.add": tr("加号"), "icon.remove": tr("减号"), "icon.edit": tr("铅笔"), "icon.delete": tr("垃圾桶"), "icon.check": tr("对勾"),
  "icon.done": tr("圈里的对勾"), "icon.close": tr("叉号"), "icon.warning": tr("警告三角"), "icon.info": tr("信息符号"), "icon.help": tr("问号"), "icon.lock": tr("锁"),
  "icon.security": tr("盾牌"), "icon.notify": tr("铃铛"), "icon.tag": tr("吊牌"), "icon.cart": tr("购物车图标"), "icon.package": tr("包裹"),
  "icon.shipping": tr("货车"), "icon.card": tr("银行卡"), "icon.star": tr("星星"), "icon.bookmark": tr("书签"), "icon.layers": tr("叠起来的几层"),
  "icon.grid": tr("四个方格"), "icon.list": tr("列表线条"), "icon.board": tr("看板图标"), "icon.flag": tr("旗子"), "icon.refresh": tr("循环箭头"),
  "icon.external": tr("向外的箭头"), "icon.expand": tr("展开箭头"), "icon.prev": tr("向左箭头"), "icon.next": tr("向右箭头"), "icon.more": tr("三个点"),
  "icon.view": tr("眼睛"), "icon.globe": tr("地球"), "icon.location": tr("地图图钉"), "icon.book": tr("书本"), "icon.message": tr("对话气泡"),
  "icon.forward": tr("转发箭头"), "icon.command": tr("命令键"), "icon.enter": tr("回车键"),
  "kind.text": tr("一行文字"), "kind.email": tr("邮箱地址"), "kind.number": tr("填一个数"), "kind.textarea": tr("多行文字"), "kind.select": tr("从列表里选"),
  "kind.radio": tr("选一个"), "kind.checkbox": tr("打勾"), "kind.date": tr("选日期"), "kind.tel": tr("电话号码"), "kind.password": tr("密码框"),
  "chips": tr("小按钮"),
  "status.running": tr("正在进行"), "status.done": tr("已经完成"), "status.failed": tr("没成功"),
  "layout.list": tr("一行一个"), "look.grid": tr("排成格子"), "look.bar": tr("底部一条"), "look.card": tr("一张卡片"), "look.line": tr("一行字"), "look.ticket": tr("票券"), "look.plain": tr("不加装饰"), "look.slider": tr("拖动滑块"),
  "look.stepper": tr("加减按钮"), "look.presets": tr("几档可选"), "look.framed": tr("带边框"), "look.edge": tr("不留边"), "look.captioned": tr("下面带说明"),
  "look.dots": tr("圆点标注"), "look.numbers": tr("数字标注"), "look.cups": tr("大小不同的杯子"), "look.list": tr("列成清单"), "look.banner": tr("横幅"),
  "look.inline": tr("原地放大"), "look.lens": tr("镜片放大"), "look.sheet": tr("弹出大图"),
  "tone.auto": tr("涨跌分颜色"), "tone.pos": tr("好消息"), "tone.neg": tr("坏消息"), "tone.a": tr("颜色一"), "tone.b": tr("颜色二"), "tone.c": tr("颜色三"),
  "variant.top": tr("放在上面"), "variant.bottom": tr("放在下面"), "variant.default": tr("普通"), "variant.secondary": tr("次要"), "variant.destructive": tr("危险"),
  "variant.danger": tr("危险"), "variant.outline": tr("只有边框"), "variant.primary": tr("最显眼"),
  "role.user": tr("用户说的"), "role.assistant": tr("AI 说的"),
  "layout.product": tr("产品图在旁边"), "layout.photo": tr("整张大照片"), "layout.place": tr("照片加店的信息"), "layout.collage": tr("三张拼图"),
  "layout.editorial": tr("像杂志"), "layout.word": tr("一个大字名"), "layout.film": tr("电影画面"), "layout.statement": tr("大字一句话"), "layout.triptych": tr("三张并排"),
  "type.success": tr("成功提示"), "type.error": tr("出错提示"), "type.info": tr("一般提示"), "type.warning": tr("提醒"), "type.text": tr("一行文字"),
  "type.email": tr("邮箱地址"), "type.number": tr("填一个数"), "type.textarea": tr("多行文字"), "type.select": tr("从列表里选"), "type.radio": tr("选一个"),
  "type.checkbox": tr("打勾"), "type.date": tr("选日期"), "type.tel": tr("电话号码"), "type.password": tr("密码框"),
};

/** what one choice of a setting is called */
export const choiceName = (setting: string, o: string): string => CHOICE[`${setting}.${o}`] ?? CHOICE[o] ?? o;

/** what a person writes for a link, as an address: a bare phone number or mail address is made one that opens */
export const addressOf = (typed: string): string | undefined => {
  const t = typed.trim();
  if (!t) return undefined;
  if (/^[a-z][a-z\d+.-]*:/i.test(t)) return t; // already a whole address
  if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(t)) return "mailto:" + t;
  if (/^\+?[\d\s()-]{5,}$/.test(t)) return "tel:" + t;
  return t;
};
