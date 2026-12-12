/**
 * Business checks (src/check/page/industry.ts): what customers of a local shop look for.
 *   1. rules on hand-made facts (no browser): zh / en / ja shop pages, and pages that are not shops
 *   2. real pages in a browser: the seeded café page is caught, the right one is clean,
 *      and none of the persona pages (online shops, SaaS, dashboards) gets a business finding.
 * Needs Chrome for part 2 (npx playwright-core install chromium, or KUMI_CHROME).
 */
import { readdirSync } from "node:fs";
import { businessFindings, isLocalBusiness, lawFindings, type Facts } from "../../src/check/page/industry";
import { checkPage, launch } from "../../src/check/page/node";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const F = (text: string, o: Partial<Facts> = {}): Facts => ({ text, types: [], keys: [], tel: 0, mapLinks: 0, mapFrames: 0, imgs: [], ...o });
const ids = (f: Facts) => businessFindings(f).map((x) => x.id).sort().join(",");

// 1. rules
ok(ids(F("营业时间 10:00-20:00 周二休息\n地址：上海市徐汇区漕溪北路 88 号\n电话 021-6123-4567", { tel: 1, types: ["Restaurant"], keys: ["openingHours"] })) === "", "中文：写全了的餐厅，没有问题");
{
  const r = ids(F("营业时间 10:00-20:00\n怎么走：地铁 1 号线 3 号口\n电话 13812345678"));
  ok(r.includes("biz-no-closed-day") && r.includes("biz-phone-not-link") && r.includes("biz-no-address"), `中文：缺休息日、电话不能点、没有地址（${r}）`);
}
{
  const r = ids(F("Opening hours\nVisit us — directions below\nMenu: espresso, latte, croissant", { mapFrames: 1, imgs: ["hours.png"] }));
  ok(r.includes("biz-hours-unreadable") && r.includes("biz-address-only-map") && r.includes("biz-menu-no-price"), `英文：时间读不到、地址只在地图里、菜单没价格（${r}）`);
}
ok(ids(F("Open daily 9am - 6pm\n221 Baker Street, London NW1 6XE\nCall (020) 7224-3688", { tel: 1, types: ["CafeOrCoffeeShop"], keys: ["openingHoursSpecification", "address"] })) === "", "英文：写全了的咖啡店，没有问题");
ok(!isLocalBusiness(F("Pricing\nStarter $9/month\nPro $29/month\nSign up free")), "不是店：SaaS 定价页");
ok(!isLocalBusiness(F("订单 420 笔 · 销售额 ¥ 1,234,000\n渠道 线上 线下\n客户 青木设计")), "不是店：订单后台");
ok(!isLocalBusiness(F("Free shipping over $50. Returns within 30 days. Menu Cart Checkout")), "不是店：网店");
ok(!isLocalBusiness(F("We are hiring. Our hours are flexible. Remote-first team.")), "不是店：只提到 hours 不算");

ok(!ids(F("診療時間 9:00〜18:00（日曜・祝日休診）\n〒154-0024 東京都世田谷区三軒茶屋2-14-3\n電話 03-1234-5678", { tel: 1, types: ["Dentist"], keys: ["openingHoursSpecification"] })).includes("biz-no-closed-day"), "日本：「日曜・祝日休診」も休みの記載として読む");
ok(!ids(F("営業時間 11:00〜22:00（月曜定休）\n住所 東京都渋谷区神南1-2-3", { types: ["Restaurant"], keys: ["openingHours"] })).includes("biz-no-closed-day"), "日本：「月曜定休」も読む");

// law (Japan): tax-inclusive prices, medical advertising
const law = (f: Facts) => lawFindings(f).map((x) => x.id).sort().join(",");
ok(law(F("ランチ 1,000円（税抜）", { lang: "ja" })) === "jp-tax-excluded", "日本：税抜だけの価格");
ok(law(F("ランチ 1,100円（税込）／本体価格 1,000円", { lang: "ja" })) === "", "日本：税込も書いてあれば問題なし");
ok(law(F("Lunch $10 + tax", { lang: "en" })) === "", "日本以外のページには日本の法令を当てない");
ok(law(F("当クリニックは地域No.1。絶対安全な治療。患者様の声", { lang: "ja", types: ["Dentist"] })) === "jp-med-guarantee,jp-med-superlative,jp-med-testimonial", "日本の医療機関：最上級・保証・体験談");
ok(law(F("当店は地域No.1のラーメン屋です。お客様の声", { lang: "ja" })) === "", "医療機関でなければ医療広告の規則は当てない");

// 2. real pages
const browser = await launch();
try {
  const bad = await checkPage("examples/business/cafe-bad.html", { browser, lang: "zh", noInteract: true });
  const b = bad.findings.filter((f: any) => f.group === "business").map((f: any) => f.id);
  for (const want of ["biz-hours-unreadable", "biz-address-only-map", "biz-phone-not-link", "biz-menu-no-price", "biz-no-structured"]) ok(b.includes(want), `有问题的咖啡店：查出 ${want}`);
  ok(!bad.findings.some((f: any) => f.group === "business" && /03-1234|こもれび|三軒茶屋/.test(f.what + f.fix)), "报告里不引用页面上的文字");
  const good = await checkPage("examples/business/cafe-good.html", { browser, lang: "zh", noInteract: true });
  const g = good.findings.filter((f: any) => f.group === "business").map((f: any) => f.id);
  ok(g.length === 0, `做对了的咖啡店：没有店铺问题（${g.join(",") || "0"}）`);
  const cb = await checkPage("examples/business/clinic-bad.html", { browser, lang: "ja", noInteract: true, noMobile: true });
  const cbl = cb.findings.filter((f: any) => f.group === "law").map((f: any) => f.id).sort().join(",");
  ok(cbl === "jp-med-before-after,jp-med-guarantee,jp-med-superlative,jp-med-testimonial,jp-tax-excluded", `問題のある歯科：法令 5 件（${cbl}）`);
  const cg = await checkPage("examples/business/clinic-good.html", { browser, lang: "ja", noInteract: true, noMobile: true });
  const cgl = cg.findings.filter((f: any) => f.group === "law" || f.group === "business").map((f: any) => f.id);
  ok(cgl.length === 0, `正しい歯科：法令・店舗とも問題なし（${cgl.join(",") || "0"}）`);
  const pages = readdirSync("examples/personas").filter((f) => f.endsWith(".html"));
  const hits: string[] = [];
  for (const p of pages) {
    const r = await checkPage(`examples/personas/${p}`, { browser, lang: "zh", noInteract: true, noMobile: true });
    const n = r.findings.filter((f: any) => f.group === "business" || f.group === "law").length;
    if (n) hits.push(`${p}(${n})`);
  }
  ok(hits.length === 0, `${pages.length} 个不是实体店的页面：没有误报${hits.length ? "：" + hits.join(" ") : ""}`);
} finally { await browser.close(); }

if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ business");
