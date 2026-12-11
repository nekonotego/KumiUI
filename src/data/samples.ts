/** Deterministic sample data (seeded), so the demo and CLI give the same result every run. */
import type { Row } from "../engine/infer";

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

function transactions(): Row[] {
  const r = rng(7);
  const cats: [string, number, number, string][] = [
    ["餐饮", 18, 120, "外卖"],
    ["交通", 4, 60, "地铁"],
    ["日用", 20, 200, "超市"],
    ["房租", 4200, 4200, "房租"],
    ["娱乐", 30, 400, "电影"],
    ["学习", 50, 600, "课程"],
    ["医疗", 30, 300, "药店"],
  ];
  const accounts = ["招商卡", "支付宝", "微信"];
  const out: Row[] = [];
  let id = 1;
  for (let i = 0; i < 300; i++) {
    const date = day("2026-02-10", i);
    if (date.endsWith("-10")) out.push({ id: id++, date, note: "工资", category: "收入", account: "招商卡", amount: 18500 });
    if (date.endsWith("-01")) out.push({ id: id++, date, note: "房租", category: "房租", account: "招商卡", amount: -4200 });
    if (date.endsWith("-20") && r() > 0.5) out.push({ id: id++, date, note: "外包项目", category: "收入", account: "支付宝", amount: Math.round(2000 + r() * 4000) });
    const n = Math.floor(r() * 3);
    for (let k = 0; k < n; k++) {
      const [c, lo, hi, note] = cats[Math.floor(r() * cats.length)];
      if (c === "房租") continue;
      out.push({ id: id++, date, note, category: c, account: accounts[Math.floor(r() * 3)], amount: -Math.round(lo + r() * (hi - lo)) });
    }
  }
  return out;
}

function deals(): Row[] {
  const r = rng(11);
  const cos = ["青木设计", "北辰物流", "禾田食品", "远山教育", "星海科技", "白鹭酒店", "南风建材", "云杉医疗", "金穗农业", "海川贸易", "竹林文化", "明石咨询", "长桥制造", "雪松地产", "鹿鸣传媒", "松果游戏", "铁塔能源", "橙子零售"];
  const stages = ["线索", "需求确认", "方案报价", "谈判", "成交", "丢单"];
  const owners = ["王敏", "李哲", "陈雨", "赵一"];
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
  const kinds = ["电话", "拜访", "邮件", "演示"];
  const owners = ["王敏", "李哲", "陈雨", "赵一"];
  const cos = ["青木设计", "北辰物流", "禾田食品", "星海科技", "白鹭酒店", "云杉医疗"];
  const notes = ["确认了采购时间", "对方要求补充报价", "约了下周演示", "反馈预算偏紧", "技术评估通过", "需要法务审合同"];
  return Array.from({ length: 30 }, (_, i) => ({
    date: day("2026-11-05", Math.floor(i * 1.0 + r() * 2)),
    note: `${cos[Math.floor(r() * cos.length)]}：${notes[Math.floor(r() * notes.length)]}`,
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
    { symbol: "600519", name: "贵州茅台", qty: 200, cost: 1520.4, last: 1611.2, weight: 0.21, pnl: 18160 },
    { symbol: "300750", name: "宁德时代", qty: 900, cost: 186.3, last: 201.5, weight: 0.12, pnl: 13680 },
    { symbol: "601318", name: "中国平安", qty: 3000, cost: 48.2, last: 46.9, weight: 0.09, pnl: -3900 },
    { symbol: "000858", name: "五粮液", qty: 1200, cost: 132.8, last: 141.0, weight: 0.11, pnl: 9840 },
    { symbol: "002594", name: "比亚迪", qty: 500, cost: 245.0, last: 268.3, weight: 0.08, pnl: 11650 },
    { symbol: "600036", name: "招商银行", qty: 4000, cost: 33.1, last: 34.6, weight: 0.09, pnl: 6000 },
  ];
}

function trades(): Row[] {
  const r = rng(23);
  const syms = [["600519", "贵州茅台"], ["300750", "宁德时代"], ["601318", "中国平安"], ["000858", "五粮液"], ["002594", "比亚迪"]];
  return Array.from({ length: 24 }, (_, i) => {
    const [s, n] = syms[Math.floor(r() * syms.length)];
    const side = r() > 0.45 ? "买入" : "卖出";
    const qty = (1 + Math.floor(r() * 9)) * 100;
    return { date: day("2026-09-01", i * 4 + Math.floor(r() * 3)), symbol: s, side, qty, desc: `${side} ${n} ${qty} 股` };
  });
}


function orders(): Row[] {
  const r = rng(31);
  const channels = ["天猫", "京东", "官网", "小红书"];
  const cats: [string, string[], number, number][] = [
    ["茶叶", ["龙井 250g", "白茶饼", "正山小种"], 68, 420],
    ["茶具", ["玻璃公道杯", "陶瓷盖碗", "旅行茶具"], 39, 260],
    ["礼盒", ["中秋礼盒", "新春礼盒"], 198, 680],
  ];
  const cities = ["上海", "杭州", "北京", "深圳", "成都", "南京"];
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
      customer: ["林女士", "周先生", "陈女士", "王先生", "赵女士", "孙先生", "吴女士"][Math.floor(r() * 7)],
      city: cities[Math.floor(r() * cities.length)],
      amount: Math.round(lo + r() * (hi - lo)),
      status: st > 0.94 ? "已退款" : st > 0.88 ? "待付款" : st > 0.7 ? "已发货" : "已完成",
    });
  }
  return out.sort((a, b) => String(a.time).localeCompare(String(b.time)));
}

/** one order's history, for detail pages (order SO240417) */
function orderEvents(): Row[] {
  return [
    { at: "2026-12-08 21:14", event: "下单", by: "林女士", detail: "官网 · 正山小种 ×2、陶瓷盖碗 ×1" },
    { at: "2026-12-08 21:15", event: "付款成功", by: "系统", detail: "信用卡 ¥ 836" },
    { at: "2026-12-09 10:02", event: "备货完成", by: "仓库 · 王敏", detail: "杭州仓" },
    { at: "2026-12-09 16:40", event: "已发货", by: "仓库 · 王敏", detail: "顺丰 SF1408 2231 9054" },
    { at: "2026-12-10 09:12", event: "客户留言", by: "林女士", detail: "能否改到周末送达？" },
    { at: "2026-12-10 09:30", event: "已回复", by: "客服 · 陈雨", detail: "已联系快递改约周六" },
  ];
}

/** one customer's history, for the customer detail page (青木设计) */
function customerEvents(): Row[] {
  return [
    { at: "2026-11-04 10:30", event: "第一次电话", by: "王敏", detail: "对方在找替换现有的报价工具" },
    { at: "2026-11-12 15:00", event: "上门演示", by: "王敏", detail: "设计总监和财务参加，关心导出发票" },
    { at: "2026-11-20 11:20", event: "发送报价", by: "李哲", detail: "年付 ¥ 86,400，含 20 个席位" },
    { at: "2026-12-02 09:45", event: "对方回复", by: "青木 遥", detail: "预算偏紧，问能否分两期" },
    { at: "2026-12-09 16:10", event: "合同审核", by: "法务 · 赵一", detail: "改了付款条款，等对方确认" },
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
  const subjects = ["无法导出发票", "登录验证码收不到", "账单金额不对", "想升级到团队版", "数据同步延迟", "子账号权限设置", "API 返回 429", "退款申请"];
  const st = ["新建", "处理中", "待回复", "已解决", "已关闭"];
  const pr = ["低", "中", "高", "紧急"];
  const who = ["王敏", "李哲", "陈雨"];
  return Array.from({ length: 64 }, (_, i) => {
    const s = st[Math.min(4, Math.floor(r() * 5.4))];
    return {
      ticket_id: `T-${3100 + i}`,
      created_at: day("2026-11-10", Math.floor(i * 0.42)),
      subject: subjects[Math.floor(r() * subjects.length)],
      customer: ["青木设计", "北辰物流", "禾田食品", "星海科技", "白鹭酒店", "云杉医疗"][Math.floor(r() * 6)],
      priority: pr[Math.floor(r() * r() * 4)],
      status: s,
      owner: who[Math.floor(r() * 3)],
      response_hours: Math.round((0.3 + r() * r() * 30) * 10) / 10,
      note: "客户描述：" + ["操作步骤已附截图", "影响 3 名同事", "希望今天内回复", "第二次反馈同一问题"][Math.floor(r() * 4)],
    };
  });
}

function tasks(): Row[] {
  const r = rng(43);
  const projects = ["官网改版", "支付接入", "数据看板"];
  const titles = ["整理需求", "画线框图", "写接口", "联调", "写测试", "上线检查", "文案定稿", "性能优化", "埋点", "评审"];
  const st = ["待办", "进行中", "评审", "完成"];
  return Array.from({ length: 42 }, (_, i) => ({
    task_id: `K-${120 + i}`,
    title: `${titles[Math.floor(r() * titles.length)]}`,
    project: projects[i % 3],
    status: st[Math.min(3, Math.floor(r() * 4.3))],
    owner: ["王敏", "李哲", "陈雨", "赵一"][Math.floor(r() * 4)],
    due: day("2026-12-01", Math.floor(r() * 45)),
    estimate: [1, 2, 3, 5, 8][Math.floor(r() * 5)],
  }));
}

function inventory(): Row[] {
  const r = rng(47);
  const items = ["龙井 250g", "白茶饼", "正山小种", "玻璃公道杯", "陶瓷盖碗", "旅行茶具", "中秋礼盒", "新春礼盒", "茶巾", "茶滤", "储茶罐", "电陶炉"];
  return items.map((name, i) => {
    const weekly = Math.round(5 + r() * 60);
    const reorder = Math.round(weekly * 2);
    const stock = Math.round(r() * weekly * 6);
    return {
      sku: `SKU-${1000 + i}`,
      name,
      warehouse: ["杭州仓", "上海仓"][i % 2],
      stock,
      reorder_point: reorder,
      weekly_sales: weekly,
      unit_cost: Math.round(12 + r() * 180),
      stock_status: stock === 0 ? "缺货" : stock < reorder ? "偏低" : "正常",
    };
  });
}

export const samples: Record<string, Row[]> = {
  transactions: transactions(),
  deals: deals(),
  activities: activities(),
  equity: equity(),
  positions: positions(),
  trades: trades(),
  orders: orders(),
  saas: saas(),
  tickets: tickets(),
  tasks: tasks(),
  inventory: inventory(),
  order_events: orderEvents(),
  customer_events: customerEvents(),
};
