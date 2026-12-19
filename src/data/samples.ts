/** Deterministic sample data (seeded), so the demo and CLI give the same result every run. */
import type { Row } from "../engine/infer";
import { UI_LANG, trIn } from "../i18n/ui";
import { atLevel } from "../lib/data";
const tr = trIn("data");

// Shown values (names, shops, products, notes) are translated; keys, statuses, stages and priorities stay
// Chinese because recipes and regexes match them, and 房租 stays because the gallery tells the reader to search for it.

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}
const day = (start: string, i: number) => {
  const d = new Date(start + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + i);
  return d.toISOString().slice(0, 10);
};

/** the same four people and the companies appear across datasets */
const PEOPLE = [tr("王敏"), tr("李哲"), tr("陈雨"), tr("赵一")];
const CO: Record<string, string> = {
  青木设计: tr("青木设计"), 北辰物流: tr("北辰物流"), 禾田食品: tr("禾田食品"), 远山教育: tr("远山教育"), 星海科技: tr("星海科技"), 白鹭酒店: tr("白鹭酒店"),
  南风建材: tr("南风建材"), 云杉医疗: tr("云杉医疗"), 金穗农业: tr("金穗农业"), 海川贸易: tr("海川贸易"), 竹林文化: tr("竹林文化"), 明石咨询: tr("明石咨询"),
  长桥制造: tr("长桥制造"), 雪松地产: tr("雪松地产"), 鹿鸣传媒: tr("鹿鸣传媒"), 松果游戏: tr("松果游戏"), 铁塔能源: tr("铁塔能源"), 橙子零售: tr("橙子零售"),
};
const SIX_COS = ["青木设计", "北辰物流", "禾田食品", "星海科技", "白鹭酒店", "云杉医疗"].map((c) => CO[c]); // i18n-skip: keys of CO

function transactions(): Row[] {
  const r = rng(7);
  const cats: [string, number, number, string][] = [
    [tr("餐饮"), 18, 120, tr("外卖")],
    [tr("交通"), 4, 60, tr("地铁")],
    [tr("日用"), 20, 200, tr("超市")],
    ["房租", 4200, 4200, "房租"], // i18n-skip: compared below and searched for in the gallery
    [tr("娱乐"), 30, 400, tr("电影")],
    [tr("学习"), 50, 600, tr("课程")],
    [tr("医疗"), 30, 300, tr("药店")],
  ];
  const accounts = [tr("招商卡"), tr("支付宝"), tr("微信")];
  const out: Row[] = [];
  let id = 1;
  for (let i = 0; i < 300; i++) {
    const date = day("2026-02-10", i);
    if (date.endsWith("-10")) out.push({ id: id++, date, note: tr("工资"), category: tr("收入"), account: accounts[0], amount: 18500 });
    if (date.endsWith("-01")) out.push({ id: id++, date, note: "房租", category: "房租", account: accounts[0], amount: -4200 }); // i18n-skip
    if (date.endsWith("-20") && r() > 0.5) out.push({ id: id++, date, note: tr("外包项目"), category: tr("收入"), account: accounts[1], amount: Math.round(2000 + r() * 4000) });
    const n = Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const [c, lo, hi, note] = cats[Math.floor(r() * cats.length)];
      if (c === "房租") continue; // i18n-skip
      out.push({ id: id++, date, note, category: c, account: accounts[Math.floor(r() * 3)], amount: -Math.round(lo + r() * (hi - lo)) });
    }
  }
  return out;
}

function deals(): Row[] {
  const r = rng(11);
  const cos = Object.values(CO);
  const stages = ["线索", "需求确认", "方案报价", "谈判", "成交", "丢单"]; // i18n-skip: matched by recipes and stage order
  const owners = PEOPLE;
  return cos.map((company, i) => ({
    id: `D-${100 + i}`,
    company,
    stage: stages[Math.min(5, Math.floor(r() * 6))],
    owner: owners[Math.floor(r() * 4)],
    amount: Math.round((2 + r() * 48) * 1000),
    updated_at: day("2026-11-01", Math.floor(r() * 36)),
  }));
}

function activities(): Row[] {
  const r = rng(13);
  const kinds = [tr("电话"), tr("拜访"), tr("邮件"), tr("演示")];
  const owners = PEOPLE;
  const cos = SIX_COS;
  const notes = [tr("确认了采购时间"), tr("对方要求补充报价"), tr("约了下周演示"), tr("反馈预算偏紧"), tr("技术评估通过"), tr("需要法务审合同")];
  return Array.from({ length: 30 }, (_, i) => ({
    date: day("2026-11-05", Math.floor(i * 1.0 + r() * 2)),
    note: tr("{company}：{note}", { company: cos[Math.floor(r() * cos.length)], note: notes[Math.floor(r() * notes.length)] }),
    type: kinds[Math.floor(r() * 4)],
    owner: owners[Math.floor(r() * 4)],
  }));
}

function equity(): Row[] {
  const r = rng(17);
  const out: Row[] = [];
  let nav = 1;
  let bench = 1;
  let i = 0;
  for (let d = 0; out.length < 420; d++) {
    const date = day("2025-04-01", d);
    const wd = new Date(date + "T00:00:00Z").getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const m = (r() - 0.48) * 0.022;
    const ret = m * 1.1 + (r() - 0.5) * 0.008;
    nav *= 1 + ret;
    bench *= 1 + m;
    out.push({ date, equity: Math.round(nav * 10000) / 10000, benchmark: Math.round(bench * 10000) / 10000, ret: Math.round(ret * 100000) / 100000 });
    i++;
  }
  return out;
}

function positions(): Row[] {
  return [
    { symbol: "600519", name: tr("贵州茅台"), qty: 200, cost: 1520.4, last: 1611.2, weight: 0.21, pnl: 18160 },
    { symbol: "300750", name: tr("宁德时代"), qty: 900, cost: 186.3, last: 201.5, weight: 0.12, pnl: 13680 },
    { symbol: "601318", name: tr("中国平安"), qty: 3000, cost: 48.2, last: 46.9, weight: 0.09, pnl: -3900 },
    { symbol: "000858", name: tr("五粮液"), qty: 1200, cost: 132.8, last: 141.0, weight: 0.11, pnl: 9840 },
    { symbol: "002594", name: tr("比亚迪"), qty: 500, cost: 245.0, last: 268.3, weight: 0.08, pnl: 11650 },
    { symbol: "600036", name: tr("招商银行"), qty: 4000, cost: 33.1, last: 34.6, weight: 0.09, pnl: 6000 },
  ];
}

function trades(): Row[] {
  const r = rng(23);
  const syms = [["600519", tr("贵州茅台")], ["300750", tr("宁德时代")], ["601318", tr("中国平安")], ["000858", tr("五粮液")], ["002594", tr("比亚迪")]];
  return Array.from({ length: 24 }, (_, i) => {
    const [s, n] = syms[Math.floor(r() * syms.length)];
    const buy = r() > 0.45;
    const side = buy ? tr("买入") : tr("卖出");
    const qty = (1 + Math.floor(r() * 9)) * 100;
    return { date: day("2026-09-01", i * 4 + Math.floor(r() * 3)), symbol: s, side, qty, desc: buy ? tr("买入 {name} {qty} 股", { name: n, qty }) : tr("卖出 {name} {qty} 股", { name: n, qty }) };
  });
}


function orders(): Row[] {
  const r = rng(31);
  const channels = [tr("天猫"), tr("京东"), tr("官网"), tr("小红书")];
  const cats: [string, string[], number, number][] = [
    [tr("茶叶"), [tr("龙井 250g"), tr("白茶饼"), tr("正山小种")], 68, 420],
    [tr("茶具"), [tr("玻璃公道杯"), tr("陶瓷盖碗"), tr("旅行茶具")], 39, 260],
    [tr("礼盒"), [tr("中秋礼盒"), tr("新春礼盒")], 198, 680],
  ];
  const cities = [tr("上海"), tr("杭州"), tr("北京"), tr("深圳"), tr("成都"), tr("南京")];
  const out: Row[] = [];
  for (let i = 0; i < 420; i++) {
    const d = new Date(Date.UTC(2026, 8, 1) + Math.floor(r() * 97) * 864e5);
    const hour = [9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23][Math.floor(r() * 11)];
    d.setUTCHours(hour, Math.floor(r() * 60));
    const [category, products, lo, hi] = cats[Math.floor(r() * (r() > 0.85 ? 3 : 2))];
    const st = r();
    out.push({
      order_id: `SO${(240000 + i).toString()}`,
      time: d.toISOString().slice(0, 16),
      channel: channels[Math.floor(r() * r() * 4)],
      product: products[Math.floor(r() * products.length)],
      category,
      customer: [tr("林女士"), tr("周先生"), tr("陈女士"), tr("王先生"), tr("赵女士"), tr("孙先生"), tr("吴女士")][Math.floor(r() * 7)],
      city: cities[Math.floor(r() * cities.length)],
      amount: Math.round(lo + r() * (hi - lo)),
      status: st > 0.94 ? "已退款" : st > 0.88 ? "待付款" : st > 0.7 ? "已发货" : "已完成", // i18n-skip: matched by recipes and metrics
    });
  }
  return out.sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

/** one order's history, for detail pages (order SO240417) */
function orderEvents(): Row[] {
  return [
    { at: "2026-12-08 21:14", event: tr("下单"), by: tr("林女士"), detail: tr("官网 · 正山小种 ×2、陶瓷盖碗 ×1") },
    { at: "2026-12-08 21:15", event: tr("付款成功"), by: tr("系统"), detail: tr("信用卡 ¥ 836") },
    { at: "2026-12-09 10:02", event: tr("备货完成"), by: tr("仓库 · {name}", { name: PEOPLE[0] }), detail: tr("杭州仓") },
    { at: "2026-12-09 16:40", event: tr("已发货"), by: tr("仓库 · {name}", { name: PEOPLE[0] }), detail: tr("顺丰 SF1408 2231 9054") },
    { at: "2026-12-10 09:12", event: tr("客户留言"), by: tr("林女士"), detail: tr("能否改到周末送达？") },
    { at: "2026-12-10 09:30", event: tr("已回复"), by: tr("客服 · {name}", { name: PEOPLE[2] }), detail: tr("已联系快递改约周六") },
  ];
}

/** one customer's history, for the customer detail page (青木设计) */
function customerEvents(): Row[] {
  return [
    { at: "2026-11-04 10:30", event: tr("第一次电话"), by: PEOPLE[0], detail: tr("对方在找替换现有的报价工具") },
    { at: "2026-11-12 15:00", event: tr("上门演示"), by: PEOPLE[0], detail: tr("设计总监和财务参加，关心导出发票") },
    { at: "2026-11-20 11:20", event: tr("发送报价"), by: PEOPLE[1], detail: tr("年付 ¥ 86,400，含 20 个席位") },
    { at: "2026-12-02 09:45", event: tr("对方回复"), by: tr("青木 遥"), detail: tr("预算偏紧，问能否分两期") },
    { at: "2026-12-09 16:10", event: tr("合同审核"), by: tr("法务 · {name}", { name: PEOPLE[3] }), detail: tr("改了付款条款，等对方确认") },
  ];
}

function saas(): Row[] {
  const r = rng(37);
  const out: Row[] = [];
  let mrr = 182000;
  let users = 2400;
  for (let i = 0; i < 270; i++) {
    const date = day("2026-03-15", i);
    const signups = Math.round(18 + r() * 22 + (i % 7 < 5 ? 8 : 0));
    const churn = 0.008 + r() * 0.012;
    users = Math.round(users * (1 - churn / 30) + signups * 0.6);
    mrr = Math.round(mrr * (1 + (r() - 0.42) * 0.012));
    out.push({ date, mrr, active_users: users, signups, churn_rate: Math.round(churn * 10000) / 10000 });
  }
  return out;
}

function tickets(): Row[] {
  const r = rng(41);
  const subjects = [tr("无法导出发票"), tr("登录验证码收不到"), tr("账单金额不对"), tr("想升级到团队版"), tr("数据同步延迟"), tr("子账号权限设置"), tr("API 返回 429"), tr("退款申请")];
  const st = ["新建", "处理中", "待回复", "已解决", "已关闭"]; // i18n-skip: matched by metrics and the gallery
  const pr = ["低", "中", "高", "紧急"]; // i18n-skip: matched by the gallery targets
  const who = PEOPLE.slice(0, 3);
  return Array.from({ length: 64 }, (_, i) => {
    const s = st[Math.min(4, Math.floor(r() * 5.4))];
    return {
      ticket_id: `T-${3100 + i}`,
      created_at: day("2026-11-10", Math.floor(i * 0.42)),
      subject: subjects[Math.floor(r() * subjects.length)],
      customer: SIX_COS[Math.floor(r() * 6)],
      priority: pr[Math.floor(r() * r() * 4)],
      status: s,
      owner: who[Math.floor(r() * 3)],
      response_hours: Math.round((0.3 + r() * r() * 30) * 10) / 10,
      note: tr("客户描述：{text}", { text: [tr("操作步骤已附截图"), tr("影响 3 名同事"), tr("希望今天内回复"), tr("第二次反馈同一问题")][Math.floor(r() * 4)] }),
    };
  });
}

function members(): Row[] {
  const r = rng(53);
  const names = [...PEOPLE, tr("周宁"), tr("吴凡"), tr("郑可"), tr("孙越"), tr("钱多多"), tr("冯悦"), tr("何川"), tr("许晴")];
  const roles = [tr("管理员"), tr("编辑"), tr("只读"), tr("财务")];
  const st = [tr("正常"), tr("正常"), tr("正常"), tr("已停用"), tr("待激活")];
  return names.map((n, i) => ({
    user_id: `U-${1200 + i}`,
    name: n,
    email: `user${1200 + i}@example.com`,
    role: roles[i === 0 ? 0 : Math.floor(r() * r() * 4)],
    status: st[Math.floor(r() * 5)],
    last_seen: day("2026-12-01", Math.floor(r() * 16)),
  }));
}

function auditLog(): Row[] {
  const r = rng(59);
  const acts = [tr("登录"), tr("修改了角色"), tr("导出了数据"), tr("停用了账号"), tr("重置了密码"), tr("创建了 API 密钥")];
  return Array.from({ length: 40 }, (_, i) => ({
    at: day("2026-12-01", Math.floor(i * 0.4)),
    actor: PEOPLE[Math.floor(r() * 4)],
    action: acts[Math.floor(r() * r() * acts.length)],
    target: `U-${1200 + Math.floor(r() * 12)}`,
  }));
}

function tasks(): Row[] {
  const r = rng(43);
  const projects = [tr("官网改版"), tr("支付接入"), tr("数据看板")];
  const titles = [tr("整理需求"), tr("画线框图"), tr("写接口"), tr("联调"), tr("写测试"), tr("上线检查"), tr("文案定稿"), tr("性能优化"), tr("埋点"), tr("评审")];
  const st = ["待办", "进行中", "评审", "完成"]; // i18n-skip: matched by stage order and metrics
  return Array.from({ length: 42 }, (_, i) => ({
    task_id: `K-${120 + i}`,
    title: `${titles[Math.floor(r() * titles.length)]}`,
    project: projects[i % 3],
    status: st[Math.min(3, Math.floor(r() * 4.3))],
    owner: PEOPLE[Math.floor(r() * 4)],
    due: day("2026-12-01", Math.floor(r() * 45)),
    estimate: [1, 2, 3, 5, 8][Math.floor(r() * 5)],
  }));
}

function inventory(): Row[] {
  const r = rng(47);
  const items = [tr("龙井 250g"), tr("白茶饼"), tr("正山小种"), tr("玻璃公道杯"), tr("陶瓷盖碗"), tr("旅行茶具"), tr("中秋礼盒"), tr("新春礼盒"), tr("茶巾"), tr("茶滤"), tr("储茶罐"), tr("电陶炉")];
  return items.map((name, i) => {
    const weekly = Math.round(5 + r() * 60);
    const reorder = Math.round(weekly * 2);
    const stock = Math.round(r() * weekly * 6);
    return {
      sku: `SKU-${1000 + i}`,
      name,
      warehouse: [tr("杭州仓"), tr("上海仓")][i % 2],
      stock,
      reorder_point: reorder,
      weekly_sales: weekly,
      unit_cost: Math.round(12 + r() * 180),
      stock_status: stock === 0 ? "缺货" : stock < reorder ? "偏低" : "正常", // i18n-skip: status values
    };
  });
}

const MONEY = /^(amount|mrr|unit_cost|price|total|revenue|value)$/;
function local(name: string, rows: Row[]): Row[] {
  if (UI_LANG === "zh") return rows;
  return rows.map((r) => Object.fromEntries(Object.entries(r).map(([f, v]) => [f, MONEY.test(f) && typeof v === "number" ? atLevel(v, name) : v])));
}

export const samples: Record<string, Row[]> = {
  transactions: local("transactions", transactions()),
  deals: local("deals", deals()),
  activities: activities(),
  equity: equity(),
  positions: positions(),
  trades: trades(),
  orders: local("orders", orders()),
  saas: local("saas", saas()),
  tickets: tickets(),
  tasks: tasks(),
  inventory: local("inventory", inventory()),
  order_events: orderEvents(),
  customer_events: customerEvents(),
  members: members(),
  audit_log: auditLog(),
};
