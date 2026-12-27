/**
 * Data profiling: look at rows and decide what each field *is*.
 * The composer and the agent prompt both use this, so the page is chosen
 * from the shape of the data, not only from the user's words.
 */
export type Row = Record<string, unknown>;

export type FieldKind =
  | "date"
  | "currency"
  | "percent"
  | "number"
  | "status"
  | "category"
  | "person"
  | "id"
  | "boolean"
  | "text";

export interface FieldProfile {
  name: string;
  kind: FieldKind;
  distinct: number;
  /** true if the numeric field has both positive and negative values (e.g. income/expense) */
  signed?: boolean;
  values?: string[]; // distinct values for status/category (<= 12)
  /** date fields: true when values carry a time of day (needed by hour-of-day views) */
  hasTime?: boolean;
}

export interface DatasetProfile {
  name: string;
  rows: number;
  fields: FieldProfile[];
}

const RE = {
  id: /(^id$|_id$|Id$|^uuid$|编号|番号)/,
  date: /(date|time|_at$|At$|day|month|日期|时间|日付)/i,
  currency: /(amount|price|cost|revenue|income|expense|balance|equity|pnl|profit|value|salary|fee|cost|close|open|^last$|sales|gmv|mrr|arr|金额|余额|收入|支出|价格|金額|価格|销售额|营收|营业额|成本|费用|单价|利润|売上|売上高|費用|原価)/i,
  percent: /(rate|ratio|pct|percent|return|ret$|weight|yield|share|率|占比|比例)/i,
  status: /(status|stage|state|phase|step|阶段|状态|ステータス)/i,
  person: /(owner|assignee|contact|user|author|by$|manager|负责人|联系人|担当)/i,
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/;

export function profileField(name: string, rows: Row[]): FieldProfile {
  const vals = rows.map((r) => r[name]).filter((v) => v !== null && v !== undefined && v !== "");
  const distinctSet = new Set(vals.map((v) => String(v)));
  const distinct = distinctSet.size;
  const base = { name, distinct };

  if (vals.length === 0) return { ...base, kind: "text" };
  if (vals.every((v) => typeof v === "boolean")) return { ...base, kind: "boolean" };
  if (RE.id.test(name)) return { ...base, kind: "id" };

  if (vals.every((v) => typeof v === "string" && ISO_DATE.test(v))) return { ...base, kind: "date", hasTime: (vals as string[]).some((v) => /[T ]\d{1,2}:\d{2}/.test(v) && !/[T ]00:00(:00)?/.test(v)) };

  if (vals.every((v) => typeof v === "number")) {
    const nums = vals as number[];
    const signed = nums.some((n) => n < 0) && nums.some((n) => n > 0);
    if (RE.percent.test(name) && nums.every((n) => Math.abs(n) <= 1.5)) return { ...base, kind: "percent", signed };
    if (RE.currency.test(name)) return { ...base, kind: "currency", signed };
    if (RE.date.test(name) && nums.every((n) => n > 1e9)) return { ...base, kind: "date" };
    return { ...base, kind: "number", signed };
  }

  const values = distinct <= 12 ? [...distinctSet] : undefined;
  if (RE.status.test(name) && distinct <= 12) return { ...base, kind: "status", values };
  if (RE.person.test(name)) return { ...base, kind: "person", values };
  if (distinct <= 12 && distinct < vals.length / 2) return { ...base, kind: "category", values };
  return { ...base, kind: "text" };
}

export function profileDataset(name: string, rows: Row[]): DatasetProfile {
  const keys = new Set<string>();
  rows.slice(0, 200).forEach((r) => Object.keys(r).forEach((k) => keys.add(k)));
  return { name, rows: rows.length, fields: [...keys].map((k) => profileField(k, rows)) };
}

export function profileAll(datasets: Record<string, Row[]>): DatasetProfile[] {
  return Object.entries(datasets).map(([k, rows]) => profileDataset(k, rows));
}

/** first field of a given kind (optionally preferring a name pattern) */
export function pick(p: DatasetProfile, kind: FieldKind | FieldKind[], prefer?: RegExp): string | undefined {
  const kinds = Array.isArray(kind) ? kind : [kind];
  const cands = p.fields.filter((f) => kinds.includes(f.kind));
  if (prefer) {
    const hit = cands.find((f) => prefer.test(f.name));
    if (hit) return hit.name;
  }
  return cands[0]?.name;
}

/** like pick, but only returns a field whose name matches */
export function pickNamed(p: DatasetProfile, kind: FieldKind | FieldKind[], re: RegExp): string | undefined {
  const kinds = Array.isArray(kind) ? kind : [kind];
  return p.fields.find((f) => kinds.includes(f.kind) && re.test(f.name))?.name;
}

/** order pipeline stages: open stages by typical sequence, won/lost last */
// generic lifecycle, works for deals, tickets, tasks, orders: start → in progress → waiting/review → done → dropped
const STAGE_ORDER = [/lead|线索|新|待办|todo|backlog|open|待付/i, /qualif|需求|确认|处理中|进行|doing|progress/i, /propos|quote|方案|报价|待回复|评审|review|waiting|已发货/i, /negot|谈判|商务/i, /won|成交|赢|解决|完成|done|resolved/i, /lost|丢|输|失败|关闭|closed|退款|cancel/i];
export function orderStages(values: string[]): string[] {
  const rank = (v: string) => {
    const i = STAGE_ORDER.findIndex((re) => re.test(v));
    return i === -1 ? 3.5 : i;
  };
  return [...values].sort((a, b) => rank(a) - rank(b));
}

export function has(p: DatasetProfile, kind: FieldKind): boolean {
  return p.fields.some((f) => f.kind === kind);
}

/** Which component fits which data shape — used in docs, prompt, and composer. The reasons go into the model prompt: i18n-skip. */
// i18n-skip-start
export function suggestComponents(p: DatasetProfile): { component: string; why: string }[] {
  const out: { component: string; why: string }[] = [];
  const nums = p.fields.filter((f) => ["currency", "number", "percent"].includes(f.kind));
  if (nums.length) out.push({ component: "StatGroup", why: `数值字段 ${nums.map((f) => f.name).join(", ")} 可汇总成关键指标` });
  if (has(p, "date") && nums.length) out.push({ component: "LineChart", why: "有时间字段 + 数值字段 → 趋势" });
  if (has(p, "date") && nums.length && p.rows > 60) out.push({ component: "MonthGrid", why: "跨多个月的数值 → 月度格子" });
  if ((has(p, "category") || has(p, "person")) && nums.length) out.push({ component: "BarList", why: "分类 + 数值 → 排名/占比" });
  if (has(p, "status")) out.push({ component: "Kanban", why: "有阶段/状态字段 → 看板" });
  if (has(p, "date") && has(p, "text")) out.push({ component: "Timeline", why: "带时间的事件记录 → 时间线" });
  out.push({ component: "DataTable", why: "任何记录都可以用表格看明细" });
  return out;
}
// i18n-skip-end

/* ── reading the request in English and Japanese ──
 * Recipes, the coverage score and the page kinds read the request with Chinese keywords. readIntent() turns an
 * English or Japanese request into those keywords, so "sales dashboard" / 「売上ダッシュボード」 pick the same page as
 * 销售看板. A Chinese request comes back unchanged (only Japanese-only kanji such as 顧客 or 週報 add their Chinese word),
 * so nothing a Chinese request picks moves. Rules run in order and each one consumes what it matched, so a longer
 * phrase ("customer support") wins over a shorter one ("customer"). Matching lists, never shown: i18n-skip. */
// i18n-skip-start
/** Spanish words → the Chinese keyword the recipes read (detail pages and booking first, like the English table) */
const ES_WORDS: [RegExp, string][] = [
  [/\bcarritos?\b|\bfinalizar (la )?compra\b/gi, "购物车"],
  [/\bgestor de archivos\b|\barchivos compartidos\b|\bbiblioteca de documentos\b/gi, "文件管理"],
  [/\bc[oó]digo de verificaci[oó]n\b|\bverificaci[oó]n en dos pasos\b/gi, "验证码"],
  [/\bopiniones\b|\brese[nñ]as\b|\bvaloraciones\b/gi, "顾客评价"],
  [/\b(detalles?|ficha) del? clientes?\b/gi, "客户详情"],
  [/\bdetalles? del? pedidos?\b/gi, "订单详情"],
  [/\breservas? online\b|\bpedir cita\b|\breservar mesa\b|\bcitas online\b|\bpeluquer[ií]as?\b|\bsal[oó]n de belleza\b/gi, "在线预约"],
  [/\bajustes\b|\bpreferencias\b|\bconfiguraci[oó]n\b/gi, "设置页"],
  [/\bformularios?\b|\bencuestas?\b|\binscripci[oó]n\b/gi, "表单"],
  [/\bturnos\b|\bcuadrante\b|\bagenda\b|\bcalendario\b/gi, "排班"],
  [/\basistentes?\b|\bchatbots?\b/gi, "助手"],
  [/\bespacio de equipo\b|\bbandeja de entrada\b/gi, "工作台"],
  [/\binventario\b|\bexistencias\b|\balmac[eé]n(es)?\b|\breposici[oó]n\b/gi, "库存"],
  [/\btareas?\b|\bproyectos?\b|\btablero\b/gi, "任务"],
  [/\btickets?\b|\batenci[oó]n al cliente\b|\bsoporte\b|\bincidencias\b/gi, "工单"],
  [/\bsuscripci(?:[oó]n|ones)\b|\bretenci[oó]n\b/gi, "订阅"],
  [/\bpedidos?\b|\btienda online\b|\bcomercio electr[oó]nico\b/gi, "订单"],
  [/\bimportar\b|\bsubir datos\b/gi, "导入"],
  [/\bcuantitativ[oa]s?\b|\bestrategias?\b|\bcartera\b/gi, "量化"],
  [/\bclientes\b|\bventas\b|\bembudo\b|\boportunidades\b/gi, "客户"],
  [/\bdinero\b|\bgastos\b|\bfinanzas\b/gi, "记账"],
  [/\bp[aá]gina de (producto|aterrizaje)\b|\bsitio ?web\b|\bp[aá]gina web\b/gi, "官网"],
];
const EN_WORDS: [RegExp, string][] = [
  [/\b(shopping )?carts?\b|\bcheck ?out( page)?\b/gi, "购物车"],
  [/\bfile manager\b|\bshared files\b|\bdocuments? library\b/gi, "文件管理"],
  [/\b(verification|one-time|sms) code\b|\btwo-factor\b|\b2fa\b|\botp\b/gi, "验证码"],
  [/\b(customer )?reviews( page)?\b|\bratings( page)?\b/gi, "顾客评价"],
  // detail pages and booking first: the recipes for lists and dashboards step aside when these words are present
  [/\b(customer|client) (detail|profile|page|record)s?\b|\bsingle (customer|client)\b/gi, "客户详情"],
  [/\border (detail|page)s?\b|\bsingle order\b|\bshipment details?\b/gi, "订单详情"],
  [/\b(storefront|shop page|store page|shop home ?page)\b/gi, "店铺主页"],
  [/\b(dentist|dental)\b/gi, "牙科 在线预约"],
  [/\b(clinic|doctor|hospital|patient)s?\b/gi, "诊所 在线预约"],
  [/\b(hair ?salon|barber|salon|hairdresser)s?\b/gi, "美发 在线预约"],
  [/\bnails?\b/gi, "美甲 在线预约"],
  [/\bmassage\b/gi, "按摩 在线预约"],
  [/\b(restaurant|table booking|table reservation)s?\b/gi, "餐厅 订位"],
  [/\b(appointments?|reservations?|book an? \w+|online booking)\b/gi, "在线预约"],
  [/\b(account settings|settings page|settings|preferences)\b/gi, "设置页"],
  [/\b(contact us|contact form|contact page)\b/gi, "联系我们"],
  [/\b(customer (service|support|care)|help ?desk|after-?sales)\b/gi, "客服"],
  [/\btickets?\b/gi, "工单"],
  [/\bsupport\b/gi, "客服"],
  // what the page is about
  [/\b(ai|assistant|copilot|chat ?bot|agent)s?\b/gi, "AI 助手"],
  [/\bchat\b/gi, "聊天"],
  [/\b(shifts?|rota|roster|staff schedule)\b/gi, "排班"],
  [/\b(schedul\w*|calendar|agenda)\b/gi, "日程"],
  [/\bmeetings?\b/gi, "会议"],
  [/\bbooking\b/gi, "预约"],
  [/\b(work ?space|workbench|studio|showcase)\b/gi, "工作台"],
  [/\binteract\w*/gi, "交互"],
  [/\b(motion|animat\w*)\b/gi, "动效"],
  [/\binbox\b/gi, "收件箱"],
  [/\b(bookkeeping|accounting|ledger|income and expenses?)\b/gi, "记账"],
  [/\b(money|spend\w*|expenses?|budget\w*|household)\b/gi, "钱"],
  [/\b(finance|financial)\b/gi, "财务"],
  [/\b(conversion funnel|funnel|conversions?)\b/gi, "转化漏斗"],
  [/\bsales\b/gi, "销售"],
  [/\b(customers?|clients?|crm)\b/gi, "客户"],
  [/\bpipelines?\b/gi, "管道"],
  [/\b(deals?|leads?|opportunit\w*)\b/gi, "商机"],
  [/\b(stock market|shares|equit(y|ies))\b/gi, "股票"],
  [/\b(quant\w*|algo trading)\b/gi, "量化"],
  [/\bback-?test\w*/gi, "回测"],
  [/\bstrateg\w*/gi, "策略"],
  [/\b(portfolio|positions?|holdings?)\b/gi, "持仓"],
  [/\btrad(e|es|ing)\b/gi, "交易"],
  [/\bfunds?\b/gi, "基金"],
  [/\b(landing page|landing|home ?page|website|web site|product (page|site)|marketing (page|site)|official site)\b/gi, "官网"],
  [/\b(pricing|price page|prices page)\b/gi, "定价"],
  [/\bprices?\b/gi, "价格"],
  [/\b(plans?|tiers?)\b/gi, "方案"],
  [/\b(faqs?|frequently asked questions|common questions|q ?& ?a)\b/gi, "常见问题"],
  [/\b(launch|brand\w*)\b/gi, "品牌"],
  [/\bimport\w*/gi, "导入"],
  [/\bupload\w*/gi, "上传"],
  [/\b(three|3)[ -]steps?\b/gi, "三步"],
  [/\bstep[ -]by[ -]step\b|\bsteps?\b|\bmulti-?step\b/gi, "分步"],
  [/\bwizard\b/gi, "向导"],
  [/\b(onboard\w*|getting started|first[ -]run|walkthrough)\b/gi, "引导"],
  [/\bnew users?\b/gi, "新用户"],
  [/\b(e-?commerce|online (shop|store)|webshop|shop|store|gmv)s?\b/gi, "电商"],
  [/\borders?\b/gi, "订单"],
  [/\b(admin|back ?office|back-?end)\b/gi, "后台"],
  [/\b(saas|subscriptions?|mrr|arr)\b/gi, "订阅"],
  [/\bchurn\w*/gi, "流失"],
  [/\bretention\b/gi, "留存"],
  [/\b(active users|dau|mau)\b/gi, "活跃"],
  [/\bgrowth\b/gi, "增长"],
  [/\b(kpis?|metrics)\b/gi, "指标"],
  [/\b(kanban|task board|(?<!(?:for|to) (?:the|our) )board(?! (?:of|meeting|members?|report|deck|game)))s?\b/gi, "看板"],
  [/\bdashboards?\b/gi, "看板"],
  [/\b(projects?)\b/gi, "项目"],
  [/\b(tasks?)\b/gi, "任务"],
  [/\b(to-?dos?|backlog)\b/gi, "待办"],
  [/\b(sprints?|iterations?)\b/gi, "迭代"],
  [/\b(restock\w*|replenish\w*|reorder\w*)\b/gi, "补货"],
  [/\b(inventory|stock)\b/gi, "库存"],
  [/\bwarehouses?\b/gi, "仓库"],
  [/\b(weekly report|weekly|this week|every week)\b/gi, "周报"],
  [/\b(monthly report|monthly)\b/gi, "月报"],
  [/\b(retro\w*|post-?mortem|review)\b/gi, "复盘"],
  [/\breports?\b/gi, "报告"],
  [/\b(boss|manager|executives?|leadership|ceo)\b/gi, "老板"],
  [/\b(sign-?ups?|sign up|registration|register)\b/gi, "注册页"],
  [/\b(surveys?|questionnaires?|polls?)\b/gi, "问卷"],
  [/\b(applications? form|apply)\b/gi, "申请"],
  [/\bfeedback\b/gi, "反馈表"],
  [/\bforms?\b/gi, "表单"],
  [/\b(search\w*)\b/gi, "搜索"],
  [/\b(command (menu|palette)|⌘k|cmd\+?k)\b/gi, "命令"],
  [/\bfilter\w*/gi, "筛选"],
  [/\bdate range\b/gi, "日期范围"],
  [/\b(lists?|listing|index)\b/gi, "列表"],
  [/\btables?\b/gi, "表格"],
  [/\b(details|line items)\b/gi, "明细"],
  [/\b(trends?|over time)\b/gi, "趋势"],
  [/\btabs?\b/gi, "标签页"],
  [/\b(carousel|cover ?flow)\b/gi, "封面轮播"],
  [/\b(mobile|phones?|smartphones?|responsive)\b/gi, "移动端"],
  [/\b(developers?|api|cli|dev ?tools?)\b/gi, "开发"],
  [/\bapps?\b/gi, "应用"],
];
const JA_WORDS: [RegExp, string][] = [
  [/カート|購入手続き|レジ画面/g, "购物车"], [/ファイル管理|共有ファイル/g, "文件管理"], [/認証コード|二段階認証|確認コード/g, "验证码"], [/レビュー|口コミ/g, "顾客评价"],
  [/(顧客|取引先|お客様)(詳細|ページ|カルテ)/g, "客户详情"],
  [/注文(詳細|ページ)|発送詳細/g, "订单详情"],
  [/ショップ(トップ|ページ)|店舗ページ|ストアフロント/g, "店铺主页"],
  [/歯科|歯医者/g, "牙科 在线预约"],
  [/クリニック|病院|診療|医院/g, "诊所 在线预约"],
  [/美容室|美容院|ヘアサロン|サロン|理容|床屋/g, "美发 在线预约"],
  [/ネイル/g, "美甲 在线预约"],
  [/マッサージ|整体/g, "按摩 在线预约"],
  [/レストラン|飲食店|席の予約/g, "餐厅 订位"],
  [/予約ページ|ネット予約|オンライン予約|Web予約|来店予約/gi, "在线预约"],
  [/アカウント設定|設定画面|設定ページ|環境設定/g, "设置页"],
  [/お?問い合わせ(フォーム|ページ)/g, "联系我们"],
  [/カスタマー(サポート|サービス|サクセス)|ヘルプデスク|アフターサービス|お?問い合わせ/g, "客服"],
  [/チケット/g, "工单"],
  [/サポート/g, "客服"],
  [/AI|アシスタント|チャットボット|エージェント|コパイロット/gi, "AI 助手"],
  [/チャット|会話/g, "聊天"],
  [/シフト|勤務表/g, "排班"],
  [/スケジュール|予定|カレンダー|日程/g, "日程"],
  [/会議|ミーティング/g, "会议"],
  [/予約/g, "预约"],
  [/ワークスペース|作業台|ワークベンチ|ショーケース/g, "工作台"],
  [/インタラクティブ|インタラクション|操作感/g, "交互"],
  [/アニメーション|モーション|動き/g, "动效"],
  [/受信箱|インボックス/g, "收件箱"],
  [/家計簿|記帳|会計|経理|収支/g, "记账"],
  [/お金|出費|支出|家計|予算|お小遣い/g, "钱"],
  [/財務|ファイナンス/g, "财务"],
  [/コンバージョン|ファネル|転換率|成約率/g, "转化漏斗"],
  [/売上|営業|セールス|販売/g, "销售"],
  [/顧客|取引先|お客様|CRM/gi, "客户"],
  [/パイプライン/g, "管道"],
  [/商談|案件|リード/g, "商机"],
  [/クオンツ|システムトレード/g, "量化"],
  [/バックテスト/g, "回测"],
  [/戦略|ストラテジー/g, "策略"],
  [/ポートフォリオ|保有|ポジション/g, "持仓"],
  [/トレード|売買|取引/g, "交易"],
  [/株式|株価|銘柄/g, "股票"],
  [/ファンド|投資信託/g, "基金"],
  [/ランディングページ|LP|公式サイト|ホームページ|製品サイト|サービスサイト|プロダクトサイト|ウェブサイト|サイト/g, "官网"],
  [/料金(ページ|プラン|表)|価格(ページ|表)|プライシング/g, "定价"],
  [/料金|価格|値段/g, "价格"],
  [/プラン/g, "方案"],
  [/よくある質問|FAQ|Q&A|Ｑ＆Ａ/gi, "常见问题"],
  [/ブランド|ローンチ/g, "品牌"],
  [/取り込み|インポート|取込/g, "导入"],
  [/アップロード/g, "上传"],
  [/[3３三]ステップ|[3３三]段階/g, "三步"],
  [/ステップ|段階/g, "分步"],
  [/ウィザード/g, "向导"],
  [/手順|フロー/g, "步骤"],
  [/オンボーディング|初回ガイド|使い方ガイド|チュートリアル/g, "引导"],
  [/新規ユーザー|新しいユーザー|新規登録者/g, "新用户"],
  [/EC|ネットショップ|通販|オンラインストア|ショップ|ストア/g, "电商"],
  [/注文|受注|オーダー/g, "订单"],
  [/管理画面|バックオフィス/g, "后台"],
  [/サブスク\w*|MRR|ARR|SaaS/gi, "订阅"],
  [/解約|チャーン/g, "流失"],
  [/継続率|リテンション/g, "留存"],
  [/アクティブ/g, "活跃"],
  [/成長|グロース/g, "增长"],
  [/KPI|指標|メトリクス/gi, "指标"],
  [/カンバン|かんばん|タスクボード|ボード|ダッシュボード/g, "看板"],
  [/プロジェクト|案件管理/g, "项目"],
  [/タスク/g, "任务"],
  [/ToDo|TODO|やること|バックログ/gi, "待办"],
  [/スプリント|イテレーション/g, "迭代"],
  [/補充|発注|入荷/g, "补货"],
  [/在庫/g, "库存"],
  [/倉庫/g, "仓库"],
  [/週報|週次|今週|毎週|ウィークリー/g, "周报"],
  [/月報|月次|マンスリー/g, "月报"],
  [/振り返り|レビュー/g, "复盘"],
  [/レポート|報告/g, "报告"],
  [/上司|社長|経営陣|役員|ボス/g, "老板"],
  [/申し込み|申込/g, "报名"],
  [/アンケート|調査/g, "问卷"],
  [/会員登録|登録/g, "注册页"],
  [/フィードバック|ご意見/g, "反馈表"],
  [/フォーム/g, "表单"],
  [/コマンド/g, "命令"],
  [/検索/g, "搜索"],
  [/絞り込み|フィルター|フィルタ/g, "筛选"],
  [/期間指定|日付範囲/g, "日期范围"],
  [/一覧|リスト/g, "列表"],
  [/テーブル|一覧表/g, "表格"],
  [/明細/g, "明细"],
  [/トレンド|推移/g, "趋势"],
  [/タブ/g, "标签页"],
  [/カルーセル|カバーフロー/g, "封面轮播"],
  [/スマホ|スマートフォン|モバイル|携帯/g, "移动端"],
  [/開発者|開発|API|CLI/gi, "开发"],
  [/アプリ/g, "应用"],
];
/** Japanese-only kanji a request may be written in without any kana (顧客管理, 週報); they add their Chinese word */
const JA_KANJI: [RegExp, string][] = [
  [/顧客/g, "客户"], [/売上/g, "销售"], [/営業/g, "销售"], [/週報/g, "周报"], [/家計簿/g, "记账"], [/補充/g, "补货"],
  [/一覧/g, "列表"], [/検索/g, "搜索"], [/明細/g, "明细"], [/財務/g, "财务"], [/戦略/g, "策略"], [/指標/g, "指标"],
  [/解約/g, "流失"], [/設定画面/g, "设置页"], [/歯科/g, "牙科 在线预约"], [/注文詳細/g, "订单详情"], [/顧客詳細/g, "客户详情"],
];
// i18n-skip-end
const KANA = /[぀-ヿ]/;
const HAN_CHAR = /\p{Script=Han}/u;
function words(text: string, rules: [RegExp, string][]): { out: string[]; rest: string } {
  let rest = text;
  const out: string[] = [];
  for (const [re, zh] of rules) {
    re.lastIndex = 0;
    if (re.test(rest)) { out.push(zh); re.lastIndex = 0; rest = rest.replace(re, " "); }
  }
  return { out, rest };
}
/** the request as the Chinese keyword lists read it (unchanged for a Chinese request) */
export function readIntent(intent: string): string {
  if (!intent) return intent;
  if (HAN_CHAR.test(intent) && !KANA.test(intent)) {
    const extra = words(intent, JA_KANJI).out;
    return extra.length ? `${intent} ${extra.join(" ")}` : intent;
  }
  // Japanese first, then any English words left in it ("SaaSのdashboard")
  const ja = KANA.test(intent) ? words(intent, JA_WORDS) : { out: [], rest: intent };
  // then Spanish, then any English words left
  const es = words(ja.rest, ES_WORDS);
  return [...ja.out, ...es.out, ...words(es.rest, EN_WORDS).out].join(" ");
}
