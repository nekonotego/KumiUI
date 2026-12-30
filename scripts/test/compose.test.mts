/**
 * The composer reaches the newer parts without a person picking them: components a request names, the scenes
 * built on them, a trade palette when the request names a trade, and a hero layout for the trade.
 */
import "../../src/packs";
import { addressOf } from "../../src/editor/words";
import { ANSWER_PACKS, answerSite } from "../../src/engine/siteRestyle";
import { blankProps, compose, isGuess } from "../../src/engine/compose";
import { findComplaints } from "../../src/engine/vocab";
import { isUndo, restyle } from "../../src/engine/restyle";
import { schemaHours, schemaType } from "../../src/theme/trades";
import { lint } from "../../src/engine/lint";
import { samples } from "../../src/data/samples";
import { choosePalette, palettes } from "../../src/theme/palettes";
import { LIBRARY, tradesOf } from "../../src/theme/library";
import { defs } from "../../src/catalog/defs";
import { briefFor, listPalettes } from "../../src/engine/brief";
import { asksChange, askedCards, factsFromText, forWork, parseOffers, readFacts, understand } from "../../src/engine/intake";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const types = (intent: string) => { const r = compose(intent, samples as never); return { t: new Set(Object.values(r.spec.elements).map((e: any) => e.type as string)), errs: lint(r.spec).filter((i) => i.severity === "error"), spec: r.spec }; };
const has = (intent: string, ...want: string[]) => { const r = types(intent); ok(want.every((w) => r.t.has(w)) && r.errs.length === 0, `“${intent}” → ${want.join(", ")}${r.errs.length ? ` (lint: ${r.errs[0].message})` : want.every((w) => r.t.has(w)) ? "" : ` (got ${[...r.t].join(", ")})`}`); return r; };

has("购物车页面", "Cart", "Checkout");
has("shopping cart page", "Cart", "Checkout");
has("文件管理", "BulkList", "SearchBox", "Pagination", "Upload");
has("短信验证码页面", "CodeInput");
has("顾客评价页", "Rating", "Pagination");
has("餐厅订位页", "BookingSlots", "Quantity");
// named in the request, on top of the scene that matched
has("管客户和销售管道，要分页和搜索补全", "Kanban", "Pagination", "SearchBox");
has("a customer list with a bottom sheet and undo", "Sheet", "BulkList");
has("カートのページ", "Cart", "Checkout");
{ const r = types("law firm website"); ok((Object.values(r.spec.elements).find((e: any) => e.type === "Hero") as any)?.props.layout === "word", "a site with no picture opens with its name as wide as the screen, in English too"); }
{ const r = types("做一个渐变字和磁性按钮的页面"); ok(![...r.t].some((t) => defs[t]?.meta.tier === "showcase"), "showcase effects named in a request are not added by the composer (a person adds them)"); }

const cafe = choosePalette("marketing", "一家咖啡店的官网");
ok(LIBRARY.some((p) => p.id === cafe.id) && (cafe as any).trades.includes("cafe") && !(cafe as any).looks.some((l: string) => l === "single-field" || l === "flat-loud"), `a café site gets a café palette from the library, never a saturated full-page one (${cafe.id})`);
ok(choosePalette("marketing", "一家咖啡店的官网") === cafe, "the same request gets the very same palette object every time (a new object each time restarts everything that watches it)");
ok(palettes.includes(choosePalette("tool", "记账和预算")) && palettes.includes(choosePalette("marketing", "产品介绍页")), "no trade in the request → one of the eight built-in palettes, as before");
ok(palettes.includes(choosePalette("marketing", "一家咖啡店的官网", (p) => palettes.includes(p))), "a person's own palette filter still applies");
{ const law = types("律师事务所官网"), plain = types("产品官网");
  const hero = (s: any) => Object.values(s.elements).find((e: any) => e.type === "Hero") as any;
  ok(hero(law.spec)?.props.layout === "word" && hero(plain.spec)?.props.layout === "word", "a site with no picture opens on its name, a shop's and a product's alike"); }
// pictures: a picture layout only when pictures came with the request, and only real addresses with a description
{ const hero = (r: any) => Object.values(r.spec.elements).find((e: any) => e.type === "Hero") as any;
  const pic = (n: number) => Array.from({ length: n }, (_, i) => ({ src: `https://example.com/${i}.jpg`, alt: `店内 ${i + 1}` }));
  ok(hero(compose("一家酒店的官网", samples as never, { images: pic(1) })).props.layout === "photo", "a hotel with one picture opens on the photograph");
  ok(hero(compose("SaaS 产品官网", samples as never, { images: pic(1) })).props.layout === "product", "a product site with one picture shows the product shot");
  ok(hero(compose("摄影工作室官网", samples as never, { images: pic(3) })).props.layout === "triptych" && hero(compose("一家咖啡店的官网", samples as never, { images: pic(3) })).props.layout === "collage", "three pictures: a triptych for work that is shown, a collage otherwise");
  ok(!["photo", "product", "collage", "triptych", "film", "place"].includes(hero(compose("一家酒店的官网", samples as never)).props.layout ?? "split"), "no pictures, no picture layout");
  const bad = hero(compose("一家酒店的官网", samples as never, { images: [{ src: "javascript:alert(1)", alt: "x" }, { src: "https://example.com/a.jpg", alt: "" }] as never }));
  ok(!bad.props.images && bad.props.layout !== "photo", "a picture with a script address or no description is dropped, and no picture layout follows");
  ok(hero(compose("一家酒店的官网", samples as never, { hero: "word" })).props.layout === "word" && hero(compose("一家酒店的官网", samples as never, { hero: "nope" })).props.layout !== "nope", "a layout a person picks wins; an unknown one is ignored"); }
// the design brief follows the same choices and offers others
{ const z = briefFor({ intent: "一家咖啡店的官网，要图片灯箱", kind: "marketing" }), e = briefFor({ intent: "law firm website", kind: "marketing", lang: "en" });
  ok(/lib-/.test(z.split("## 可以换的选项")[1] ?? "") && /`Gallery`/.test(z) && /### 首屏/.test(z), "a café brief: first screen, the component it names, and other café palettes to swap in");
  ok(/“editorial” layout/.test(e) && !/[\u4e00-\u9fff]/.test(e), "an English brief names the editorial first screen and has no Chinese in it");
  ok(briefFor({ palette: "lib-oxblood-grey" }).includes("#7d0c14") && briefFor({ palette: "no-such" }).length > 500, "a library palette can be asked for by id; an unknown id falls back to the rules");
  ok(/120 \/ 200 \/ 320ms/.test(z) && /1440、1024、768、390/.test(z), "the brief gives the motion numbers and the four widths it is checked at");
  // the brief is a DESIGN.md in the open format (github.com/google-labs-code/design.md): token front matter, then the
  // sections it names, in its order
  { const fm = /^---\n([\s\S]*?)\n---\n/.exec(e)?.[1] ?? "", heads = e.split("\n").filter((l) => /^## /.test(l)).map((l) => l.slice(3));
    const known = ["Overview", "Colors", "Typography", "Layout", "Elevation & Depth", "Shapes", "Motion", "Voice & Content Strategy", "Components", "Do's and Don'ts"];
    const seen = heads.filter((h) => known.includes(h));
    ok(/^version: alpha\nname: /.test(fm) && /\ncolors:\n  primary: "#[0-9a-f]{6}"/.test(fm) && ["typography:", "spacing:", "rounded:", "motion:", "components:"].every((k) => fm.includes("\n" + k)), "the brief opens with DESIGN.md front matter: name, colors with a primary, type, spacing, radius, motion, components");
    ok(seen.join("|") === known.filter((k) => seen.includes(k)).join("|") && new Set(heads).size === heads.length && seen.length >= 8, `its sections use the format's names, in the format's order, none twice (${seen.length} of them)`);
    const refs = [...fm.matchAll(/\{([a-z]+)\.([a-z0-9-]+)\}/g)];
    ok(refs.length > 3 && refs.every(([, g, k]) => new RegExp(`\\n${g}:\\n(?:  .*\\n)*?  "?${k}"?:`).test("\n" + fm + "\n")), "every token a component refers to is defined");
    ok(!/\t/.test(fm) && fm.split("\n").every((l) => !/^\s*[^"\s][^:]*: #/.test(l)), "hex colors are quoted, so YAML does not read them as comments"); }
  ok(!/### 首屏/.test(briefFor({ intent: "客服工单", kind: "tool" })), "a tool page has no first-screen section");
  ok(listPalettes({ trade: "clinic" }).split("\n").filter((l) => /^lib-/.test(l)).every((l) => /clinic/.test(l)) && /^ledger|\nledger/.test(listPalettes({})), "list_palettes: a trade's palettes first, the built-in ones without one"); }
// a website for a business is made of the person's own facts and nothing else
{ const page = (intent: string, facts?: any) => { const r = compose(intent, samples as never, facts ? { facts } : {}); return { r, text: JSON.stringify(r.spec.elements), types: Object.values(r.spec.elements).map((e: any) => e.type) }; };
  const bare = page("一家咖啡店的官网");
  ok(bare.r.used[0].recipe === "business" && !/KumiUI|组UI|json-render|MIT/.test(bare.text) && !/KumiUI|json-render/.test(page("产品官网").text) && !bare.types.includes("PlanPicker") && bare.r.spec.elements[bare.r.spec.root].type === "Site", "a café asking for a website gets its own site, not this product's marketing page");
  ok(!bare.types.includes("PriceMenu") && !bare.types.includes("OpeningHours") && ["offers", "hours", "address"].every((k) => bare.r.missing?.includes(k as never)), "with no facts given there is no menu and no hours on the page, and it says they are missing");
  const full = page("一家咖啡店的官网", { name: "青叶咖啡", about: "三轩茶屋的自家烘焙咖啡店", offers: parseOffers("手冲咖啡 650 円\n拿铁 580 円"), hours: "周三至周一 8:00–20:00", address: "东京都世田谷区三轩茶屋 2-14-3", phone: "03-1234-5678", goal: "visit" });
  ok(["青叶咖啡", "三轩茶屋的自家烘焙咖啡店", "650 円", "周三至周一 8:00–20:00", "03-1234-5678"].every((x) => full.text.includes(x)) && full.r.missing?.length === 0 && lint(full.r.spec).every((x) => x.severity !== "error"), "every fact given is on the page word for word, nothing is missing, and it passes lint");
  ok(!page("牙科诊所的网站，可以在线预约").types.includes("BookingSlots") && page("牙科诊所的网站，可以在线预约").types.includes("Form"), "booking is a request form: no time slots are shown that nobody gave");
  ok(page("电商订单后台").r.used[0].recipe !== "business" && understand("电商订单后台").site === false, "a tool page still goes to the scenes");
  ok(understand("一家咖啡店的官网，叫「青叶咖啡」，电话 03-1234-5678").questions.every((q) => q.key !== "name" && q.key !== "phone" && q.key !== "trade"), "it does not ask for what the request already says");
  ok(JSON.stringify(parseOffers("手冲咖啡 650 円\n肉桂卷")) === JSON.stringify([{ name: "手冲咖啡", price: "650 円" }, { name: "肉桂卷" }]), "offers: a name with a price, or a name alone"); }
  ok(JSON.stringify(parseOffers("Croissant 280 yen\nDrip coffee 4 dollars")) === JSON.stringify([{ name: "Croissant", price: "280 yen" }, { name: "Drip coffee", price: "4 dollars" }]), "a price with its unit written out in English (yen, dollars) is read as a price");
// what one sentence says is on the page: the name, the day and place of an occasion, the sizes and what can be chosen
{ const of = (t: string) => { const r = compose(t, samples as never); const on: any[] = [], walk = (k: string) => { const e = (r.spec.elements as any)[k]; on.push(e); (e.children ?? []).forEach(walk); }; walk(r.spec.root); // only what is reached from the root: a part made and never placed is not on the page
    return { r, el: (type: string) => on.find((e) => e.type === type)?.props, text: JSON.stringify(r.spec.elements) }; };
  for (const t of ["青叶咖啡，三轩茶屋的自家烘焙咖啡店官网", "给我的店青叶咖啡做个官网，在三轩茶屋"]) ok(of(t).el("Site").product === "青叶咖啡", `the name is read from “${t}”`);
  ok(["拿铁，咖啡店官网", "简约，咖啡店官网", "上海，咖啡店的官网", "甜品店，三轩茶屋的甜品店官网"].every((t) => of(t).el("Site").product === "店名写在这里"), "a drink, a style, a city or a kind of shop set off in front is not a name");
  const cups = of("奶茶店点单页，小杯 12 元、中杯 15 元、大杯 18 元，糖量可以选无糖、半糖、全糖");
  ok(cups.el("SizePicker")?.sizes.map((x: any) => x.label + x.price).join() === "小杯12,中杯15,大杯18" && !cups.el("PriceMenu") && cups.el("ChoiceGroup")?.options.map((x: any) => x.label).join() === "无糖,半糖,全糖", "sizes are drawn as cups to press, and the sugar stands beside them");
  const film = of("电影放映会的报名页，1月16日 19:00，下北泽 Trollywood，40 个座位"), tk = film.el("EventTicket");
  ok(tk?.date === "1月16日" && tk.time === "19:00" && tk.place === "下北泽 Trollywood" && tk.seats === "40 个座位" && film.el("Form")?.title === "报名" && lint(film.r.spec).every((x) => x.severity !== "error"), "a screening is a ticket with its day, time, place and seats, and a form to sign up");
  const jazz = of("周六晚上的爵士音乐会，1月23日 18:30 开场，票价 3500 日元，限 60 人").el("EventTicket");
  ok(jazz?.title === "爵士音乐会" && jazz.price === "3500 日元" && jazz.seats === "限 60 人" && jazz.place == null, "a concert has its price and seats, and no place when none was said");
  ok([["Film night sign up page, Jan 16, 7pm, at The Little Theatre, 40 seats", "The Little Theatre"], ["映画上映会の申し込みページ、1月16日（土）19:00、会場：下北沢トリウッド、定員40名、無料", "下北沢トリウッド"], ["Página para nuestro concierto, 23 de enero, 18:30, en Sala Apolo, entradas 15 €", "Sala Apolo"]].every(([t, place]) => of(t).el("EventTicket")?.place === place), "the same in English, Japanese and Spanish");
  ok(of("爵士音乐会，1月23日 18:30，预算5000元，票价100元").el("EventTicket")?.price === "100元" && of("Film night, Jan 16, free parking, tickets $20").el("EventTicket")?.price === "$20" && of("爵士音乐会，1月23日，预算5000元").el("EventTicket")?.price == null, "a budget or free parking is not the ticket's price");
  ok(JSON.stringify(compose("cafetería", samples as never, { facts: { name: "Sol", trade: "cafe", offers: [{ name: "S", price: "2,50 €" }, { name: "M", price: "3,50 €" }, { name: "L", price: "1.200,00 €" }] } }).spec.elements).includes('"sizes":[{"label":"S","price":2.5},{"label":"M","price":3.5},{"label":"L","price":1200}]'), "a decimal comma stays one");
  ok(JSON.stringify(compose("奶茶店官网", samples as never, { facts: { offers: [{ name: "S", price: "12 元", note: "250 ml" }, { name: "M", price: "15 元", note: "400 ml" }] } }).spec.elements).includes('"amount":"250 ml"'), "what was said of a size stands on its cup");
  ok(JSON.stringify(readFacts("Cafe website, choice of milk: oat, soy or whole, choice of sugar: none or half, open 9am to 5pm").choices) === JSON.stringify([{ name: "milk", options: ["oat", "soy", "whole"] }, { name: "sugar", options: ["none", "half"] }]), "two lists of choices stay two, and what follows is in neither");
  ok(JSON.stringify(compose("奶茶店官网", samples as never, { facts: { offers: [{ name: "S", price: "1200.50 €" }, { name: "M", price: "1500.75 €" }] } }).spec.elements).includes("1200.50 €"), "a price the cup would round stays as written");
  { const reg = of("Film night sign up website, Jan 16, register at https://example.com/register"); ok(reg.el("Site").ctaHref === "https://example.com/register" && reg.el("Hero").actions[0].href === "https://example.com/register" && !reg.el("Form") && !!reg.el("EventTicket"), "a sign-up link that was given is where the button goes"); }
  ok([parseOffers("S 12-18 元\nM 20-25 元"), parseOffers("S 12 元/小时\nM 15 元/小时"), [{ name: "S", price: "12 元", group: "Coffee" }, { name: "M", price: "15 元", group: "Coffee" }, { name: "S", price: "8 元", group: "Tea" }, { name: "M", price: "10 元", group: "Tea" }]].every((offers) => { const x = JSON.stringify(compose("奶茶店官网", samples as never, { facts: { offers } }).spec.elements); return !x.includes('"SizePicker"') && offers.every((o) => x.includes(o.price!)); }), "ranges, hourly prices and the sizes of two things stay a list, word for word");
  for (const [t, want] of [["Jazz concert, Jan 16, 40 places available, at Town Hall", { place: "Town Hall", seats: "40 places" }], ["Concert page, Jan 16, 1,500 seats", { seats: "1,500 seats" }], ["Página del concierto, 16 de enero, 1.500 plazas", { seats: "1.500 plazas" }], ["Jazz concert, Jan 16, tickets $20, venue: Town Hall", { place: "Town Hall", price: "$20" }], ["Jazz concert, Jan 16, venue: Town Hall, tickets $20-$30", { date: "Jan 16", place: "Town Hall", price: "$20-$30" }], ["电影放映会，1月16日，票价100元起，在青叶书屋", { date: "1月16日", place: "青叶书屋", price: "100元起" }], ["Jazz concert, 16 January 2027, 7pm", { date: "16 January 2027", time: "7pm" }], ["电影放映会，1月16日，下午7点30分，票价100元", { time: "下午7点30分" }], ["映画上映会のページ、1月16日、午後7時30分から午後9時、会場：青葉ホール", { time: "午後7時30分から午後9時", place: "青葉ホール" }], ["Film night, Jan 16, 7pm to 9:30pm", { time: "7pm to 9:30pm" }], ["Un concierto, 23 de enero de 2027, 18:30", { date: "23 de enero de 2027", time: "18:30" }], ["Workshop sign up page, 2027-01-16, 10:00-12:30, tickets 1,500 yen", { date: "2027-01-16", time: "10:00-12:30", price: "1,500 yen" }]] as const) { const e = of(t).el("EventTicket") ?? {}; ok(Object.entries(want).every(([k, v]) => e[k] === v), `“${t}” is read to the end of each part (${JSON.stringify(e)})`); }
  ok(["活动报表，1月16日到1月20日的数据", "项目看板，1月16日发布会前完成", "8/3 折的派对用品店官网", "tickets dashboard Jan 16 party"].every((t) => !of(t).el("EventTicket")), "a report, a board, a discount and a party shop are no occasion");
  ok(["联系我们页面", "报名页面", "contact page"].every((t) => !/example\.com|24 小时/.test(of(t).text)), "a contact page has no address of ours and no promise of when somebody answers"); }
// trades that are on no list of ours (a customer of 2026-12-30 asked for five brands nobody had written down: four were
// taken for software, never asked when they open, and their prices ran into their descriptions)
{ const { understand, parsePeople } = await import("../../src/engine/intake");
  for (const t of ["野渡，千岛湖的独木舟向导官网", "豆腐処みなと屋、函館の豆腐店のホームページ", "a website for small-batch marmalade made in Leith", "石缘攀岩馆的官网", "web de un apicultor en Soria"]) { const m = understand(t).missing; ok(m.includes("hours") && m.includes("address"), `“${t}” is a place: asked when it opens and where it is`); }
  for (const t of ["Berthline, a product website for software that marinas use", "一个记账软件的官网", "my personal website", "个人博客网站"]) { const m = understand(t).missing; ok(!m.includes("hours") && !m.includes("address"), `“${t}” is not a place`); }
  const one = (l: string) => { const o = parseOffers(l)[0]; return [o.name, o.price ?? "", o.note ?? ""].join("|"); };
  ok(one("半日划行 260 元 清晨六点下水，三小时") === "半日划行|260 元|清晨六点下水，三小时" && one("Seville Orange £7.50 thick cut, a little bitter") === "Seville Orange|£7.50|thick cut, a little bitter" && one("木綿豆腐 280円 しっかり固め") === "木綿豆腐|280円|しっかり固め", "a price in the middle of a line: name before it, words after it");
  ok(one("Canoe rental $20-$30 per hour") === "Canoe rental|$20-$30 per hour|" && one("包场 800-1200 元 看人数") === "包场|800-1200 元|看人数" && one("Boat £20 – £35 with a guide") === "Boat|£20 – £35|with a guide" && one("新手课 45 分钟 168 元 含门票") === "新手课 45 分钟|168 元|含门票", "a range stays whole, and minutes are not a price");
  ok(one("Small repairs £45 an hour sticking keys, pedals") === "Small repairs|£45 an hour|sticking keys, pedals" && one("Trastes nuevos desde 180 € una semana") === "Trastes nuevos|desde 180 €|una semana" && one("老表估价 免费 只说能不能修") === "老表估价|免费|只说能不能修" && one("Free parking") === "Free parking||", "a price keeps what it is for, and that it is the lowest: £45 an hour is not £45 for the job, and “from 180” is not 180");
  ok(JSON.stringify(parsePeople("Inés Robledo Lutier aprendió en un taller del Albaicín\nMaría Fernández empezó con su abuelo en el taller de la calle Real")) === JSON.stringify([{ name: "Inés Robledo", role: "Lutier", note: "aprendió en un taller del Albaicín" }, { name: "María Fernández", note: "empezó con su abuelo en el taller de la calle Real" }]), "a name is never a sentence cut in the middle of a word");
  ok(JSON.stringify(parsePeople("James Baker\nMary Ann Gardener\nTom Baker bakes at night\nAnna Lee tuner works weekends")) === JSON.stringify([{ name: "James Baker" }, { name: "Mary Ann Gardener" }, { name: "Tom Baker bakes at night" }, { name: "Anna Lee", role: "tuner", note: "works weekends" }]), "a surname that is also a job stays a surname");
  { const s = Object.values(compose("a website for a piano tuner who drives out", samples as never, { facts: { name: "Hollis", hours: "Mon to Sat 9:00–17:00", phone: "01422 555 014" } }).spec.elements) as any[]; const all = JSON.stringify(s); ok(!all.includes("怎么来\",\"primary") && !all.includes("营业时间和地址") && all.includes("什么时候打电话"), "with no address nothing on the page says how to get there"); }
  ok(understand("Hivenote, a product website for an app that beekeepers use").screen && !understand("石缘攀岩馆的官网").screen && !understand("my personal website").screen, "a product used on a screen is asked for a picture of that screen, a place for its photos");
  ok(one("Harbour chart: drag a boat to a free berth and the whole bill follows it to the new place") === "Harbour chart||drag a boat to a free berth and the whole bill follows it to the new place", "a thing and what it does, not cut short");
  ok(JSON.stringify(parsePeople("老周 向导 在湖边长大，划了二十年\n山田 太郎")) === JSON.stringify([{ name: "老周", role: "向导", note: "在湖边长大，划了二十年" }, { name: "山田 太郎" }]), "a person's job is read from words apart, and a full name stays whole");
  const nav = (Object.values(compose("野渡，独木舟向导官网，可以预约", samples as never, { facts: { name: "野渡", goal: "book" } }).spec.elements) as any[]).find((e) => e.type === "Site").props; ok(!nav.nav.some((x: any) => x.label === nav.cta), "the bar does not say the same word twice"); }
// figures nobody gave are not shown as the person's own
{ const el = (intent: string, type: string) => Object.values(compose(intent, samples as never).spec.elements).find((e: any) => e.type === type) as any;
  ok(el("顾客评价页", "Rating").props.counts.every((n: number) => n === 0) && el("顾客评价页", "Pagination").props.total === 0, "a reviews page with no review data starts at zero reviews");
  ok(el("SaaS 订阅指标，要留存表", "CohortGrid")?.props.cohorts.length === 0, "a retention table named in a request is added empty, not with the gallery's demo figures"); }
// trade words: whole words only, and no interface or page words
for (const [text, want] of [["workspace settings", ""], ["flawless dashboard", ""], ["app store metrics", ""], ["restore a backup", ""], ["dropdown menu component", ""], ["investment portfolio tracker", ""],
  ["Visual Studio extension", ""], ["travel agent bookings", ""], ["a SPA dashboard", ""], ["device management", ""], ["gamification settings", ""], ["项目任务看板", ""], ["后台管理", ""], ["代理服务器设置", ""], ["パンくずリスト", ""],
  ["day spa website", "wellness"], ["law firm website", "law"], ["photography portfolio", "studio"], ["online store for candles", "retail"], ["SaaS 订阅指标", "saas"], ["牙科诊所官网", "clinic"], ["カフェのサイト", "cafe"], ["coffee shop site", "cafe,retail"]] as const)
  ok(tradesOf(text).join(",") === want, `trade of “${text}” → ${want || "none"}${tradesOf(text).join(",") === want ? "" : ` (got ${tradesOf(text).join(",")})`}`);
// what a request rules out is not added
for (const [text, no] of [["客户列表，不要分页", "Pagination"], ["a customer list without pagination", "Pagination"], ["顧客一覧、ページネーションなし", "Pagination"]] as const) { const r = types(text); ok(!r.t.has(no), `“${text}” does not add ${no}`); }
// hostile and odd requests: whatever is typed, the composer returns a page that passes its own lint
{ const scenes = ["电商订单后台", "客服工单", "SaaS 订阅指标", "产品官网", "购物车页面", "文件管理", "顾客评价页", "餐厅订位页", "律师事务所官网", "dashboard for sales", "予約ページ", "CRM", "设置页", ""];
  const asks = ["要分页", "带搜索补全", "底部面板", "要撤销", "不要分页", "渐变字和磁性按钮", "with a bottom sheet and undo", "留存表", "新手引导", "@提及", "瀑布流", "验证码", "タグ入力", "", "要" + "分页、".repeat(40)];
  const noise = ["", " 🙂🙂", " <script>alert(1)</script>", " ${7*7} {{x}} %s \\n", " (.*)+$^[a-z]{99}", " مرحبا بالعالم", " " + "很长".repeat(1500), " \u0000\u202e", " ' OR 1=1 --", " null undefined NaN"];
  let seed = 11; const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31), seed % n);
  let n = 0; const bad: string[] = []; const t0 = Date.now();
  for (let i = 0; i < 400; i++) {
    const intent = `${scenes[rnd(scenes.length)]}${rnd(2) ? "，" : " "}${asks[rnd(asks.length)]} ${asks[rnd(asks.length)]}${noise[rnd(noise.length)]}`; n++;
    try {
      const r = compose(intent, samples as never, rnd(3) ? {} : { hero: ["word", "photo", "nope"][rnd(3)], images: [{ src: rnd(2) ? "https://example.com/a.jpg" : "javascript:1", alt: rnd(2) ? "a" : "" }] });
      const els = Object.entries(r.spec.elements) as [string, any][];
      const errs = lint(r.spec).filter((x) => x.severity === "error");
      const rows = els.filter(([, e]) => e.type === "Row" && (e.props.spans as number[]).reduce((a, x) => a + x, 0) !== 12);
      const dangling = els.flatMap(([, e]) => (e.children ?? []).filter((c: string) => !r.spec.elements[c]));
      if (errs.length) bad.push(`lint ${errs[0].rule}: ${intent.slice(0, 50)}`);
      else if (rows.length || dangling.length) bad.push(`layout: ${intent.slice(0, 50)}`);
      else if (els.some(([, e]) => defs[e.type]?.meta.tier === "showcase")) bad.push(`showcase added: ${intent.slice(0, 50)}`);
      else if (els.some(([, e]) => !defs[e.type])) bad.push(`unknown component: ${intent.slice(0, 50)}`);
      else if (els.length > 220) bad.push(`${els.length} elements: ${intent.slice(0, 50)}`);
      else if (els.some(([, e]) => e.type === "Hero" && (e.props.images ?? []).some((im: any) => !/^https:/.test(im.src) || !im.alt))) bad.push(`bad picture kept: ${intent.slice(0, 50)}`);
    } catch (e) { bad.push(`threw ${String(e).slice(0, 80)}: ${intent.slice(0, 50)}`); }
  }
  ok(bad.length === 0 && Date.now() - t0 < 60000, `${n} odd and hostile requests each give a page that passes lint (${Date.now() - t0} ms)${bad.length ? `: ${bad.length} failed, e.g. ${bad.slice(0, 3).join(" | ")}` : ""}`); }
// opening hours go into a downloaded page's structured data only when they can be read exactly
{
  ok(schemaHours("Mon–Sat 9:30–18:30") === "Mo-Sa 09:30-18:30" && schemaHours("Every day 11:30–22:00") === "Mo-Su 11:30-22:00", "English hours → schema.org");
  ok(schemaHours("月〜土 9:30–18:30") === "Mo-Sa 09:30-18:30" && schemaHours("周二至周日 10:00-19:00") === "Tu-Su 10:00-19:00" && schemaHours("每天 8:00-20:00") === "Mo-Su 08:00-20:00", "Japanese and Chinese hours → schema.org");
  ok(schemaHours("Wed–Mon 8:00–20:00, closed Tuesday") === undefined && schemaHours("平日 9:00-18:00 土日祝休み") === undefined && schemaHours("by appointment") === undefined, "anything else is left out, never guessed");
  ok(schemaType("一家牙科诊所的网站") === "Dentist" && schemaType("湖边民宿的网站") === "LodgingBusiness" && schemaType("a website for my plumbing business") === "LocalBusiness", "schema.org type from the request, LocalBusiness when unsure");
}
// the forge's components are reached by name, and never carry their gallery demo onto a person's page
{
  const all = (q: string) => Object.values(compose(q, samples as any).spec.elements) as { type: string; props: Record<string, unknown> }[];
  const els = all("咖啡店官网，拿铁有大中小杯可以选尺寸，下午 15:00 前下单当天发货，商品可以放大看细节，优惠码 SPRING10");
  const by = (t: string) => els.find((e) => e.type === t);
  ok(!!by("SizePicker") && !!by("DeliveryCutoff") && !!by("ProductZoom") && !!by("CouponCode"), "sizes, a cut-off, a closer look and a code named in a request are each added");
  ok(by("DeliveryCutoff")?.props.cutoff === "15:00" && by("CouponCode")?.props.code === "SPRING10", "the cut-off time and the code are read from the request");
  ok(!JSON.stringify(els).includes("demo/") && !JSON.stringify(els).includes("compare/"), "no gallery photo reaches the page");
  ok((by("SizePicker")?.props.sizes as unknown[]).length === 0 && by("ProductZoom")?.props.src == null, "sizes nobody listed and a photo nobody gave stay empty");
  const sized = all("奶茶店网站，要能选尺寸：S 480 円，M 560 円，L 640 円").find((e) => e.type === "SizePicker");
  ok(JSON.stringify(sized?.props.sizes) === JSON.stringify([{ label: "S", price: 480 }, { label: "M", price: 560 }, { label: "L", price: 640 }]) && sized?.props.currency === "JPY", "sizes and prices written in the request are used as written");
  const card = all("花店网站，要商品卡").find((e) => e.type === "ProductCard");
  ok(card?.props.price == null && card?.props.image == null && typeof card?.props.name === "string" && !String(card?.props.name).includes("咖啡豆"), "a product card someone only named has no made-up product, price or photo");
}
// a complaint about the page on screen changes its look, not its content; what only a person can decide is named
{
  const base = { material: "frosted", surface: "raised", motion: "expressive", density: "compact", type: "plex", palette: "pal-x" } as const;
  const r1 = restyle(findComplaints("太土了"), { ...base }, ["playfair", "maru"]);
  ok(r1.next.material === "solid" && r1.next.surface === "flat" && r1.next.motion === "expressive" && r1.done.join() === "material,surface", "“太土” → solid, flat; motion untouched");
  const r2 = restyle(findComplaints("能不能高级一点"), { ...base }, ["playfair", "maru"]);
  ok(r2.next.motion === "quiet" && r2.next.density === "comfortable" && r2.next.type === "playfair" && r2.next.material === "solid", "“高级一点” → restraint: solid, quiet, more space, the trade's face");
  const r3 = restyle(findComplaints("字体很廉价"), { ...base, type: "playfair" }, ["playfair", "maru"]);
  ok(r3.next.type === "maru" && r3.done.join() === "type", "“字体很廉价” on the trade's first face → its second");
  const rDead = restyle(findComplaints("按钮按了没感觉"), { ...base, motion: "quiet" }, []);
  ok(rDead.next.motion === "standard" && rDead.done.join() === "motion" && findComplaints("buttons feel dead")[0]?.id === "dead-press" && findComplaints("押しても反応がない")[0]?.id === "dead-press", "“按了没感觉” on the quiet level → the crisp feel (standard motion); English and Japanese heard too");
  const r4 = restyle(findComplaints("颜色不协调"), { ...base }, []);
  ok(r4.next.palette === null && r4.done.join() === "palette", "“颜色不协调” with a palette the person picked → the trade's own");
  ok(restyle(findComplaints("颜色不协调"), { ...base, palette: null }, []).left.join() === "palette", "… and with the trade's own already: left to the person");
  const r5 = restyle(findComplaints("字太多，太乱"), { ...base, density: "comfortable" }, []);
  ok(r5.left.includes("wordy") && r5.left.includes("messy") && r5.done.length === 0, "“字太多，太乱” → named for the person, nothing guessed");
  ok(restyle(findComplaints("太土"), { ...base, material: "solid", surface: "flat" }, []).done.length === 0, "already flat and solid: nothing to change, said so");
  { const r = restyle(findComplaints("太土"), { ...base, material: "solid", surface: "flat", type: "anton" }, ["anton", "playfair"], ["anton"]);
    ok(r.next.type === "playfair" && r.left.includes("directions"), "already flat: a quieter face, and a whole different direction offered"); }
  ok(restyle(findComplaints("もっと上品に"), { ...base, type: "anton" }, ["anton", "playfair"], ["anton"]).next.type === "playfair", "classier never picks a loud face");
  ok(restyle(findComplaints("太挤了"), { ...base, density: "comfortable" }, []).left.includes("messy"), "already roomy: fewer things is left to the person");
  // the same complaints about a website: there every one has an answer that can be seen, and said again it goes one further
  { const { STYLES, styleById } = await import("../../src/theme/styles");
    const offers = { colours: () => ["lib-a", "lib-b"], faces: ["marcellus", "zilla"] }, fits = (id: string) => id === "nature";
    const say = (t: string, now: Parameters<typeof answerSite>[1], worn: Parameters<typeof answerSite>[2] = []) => answerSite(findComplaints(t), now, worn, fits, offers);
    const seen = STYLES.flatMap((s) => ["太土了", "高级一点", "太像AI做的", "太挤了", "看不清", "字体很廉价", "颜色不协调", "太乱了"].filter((t) => { const r = say(t, { style: s.id, type: s.type }); return !r.done.length || r.pack === s.id; }).map((t) => `${s.id} ${t}`));
    ok(seen.length === 0, `on a website every complaint changes something in every style (${seen.join(", ") || "all"})`);
    const never = STYLES.map((s) => s.id).filter((id) => ["clay", "glass", "aurora", "y2k", "aero", "neu", "skeuo", "terminal", "blueprint", "barely", "brutal", "memphis", "pop"].includes(id));
    ok(Object.values(ANSWER_PACKS).flat().every((id) => !!styleById(id) && !never.includes(id)), "and none answers with a style only a person or the model may choose");
    ok(say("太土了", { style: "swiss" }).pack === "nature" && say("太土了", { style: "nature" }, [{ style: "swiss" }]).pack === "washi", "the style drawn for the trade first; said again, one that has not been on the page yet");
    const all = ANSWER_PACKS.tacky.map((style) => ({ style })); ok(!!say("太土了", { style: "washi" }, all).pack && say("太土了", { style: "washi" }, all).pack !== "washi", "every one tried: round again, never the one on the page");
    const both = say("太挤了，颜色也不搭", { style: "swiss" }); ok(!both.pack && both.look.roomy === true && both.look.colours === "lib-a", "two complaints in one sentence are both answered, without another style");
    ok(say("太挤了", { style: "swiss", roomy: true }).left.join() === "messy" && say("按了没感觉", { style: "swiss" }).rest.length === 1, "roomy already: what to cut is the person's; the feel of a press is left to the page's settings"); }
  // one page the composer made itself is not told off for its own headings; two real blocks with one name still are
  { const made = compose("给土音陶艺教室做个网站，可以预约", {}, { facts: { name: "土音陶艺教室", goal: "book", phone: "075-123-4567", offers: [{ name: "手捏体验", price: "3500 日元" }] } }).spec;
    ok(!lint(made).some((i) => i.rule === "L10"), "a site as it was made has no “same title twice”: a section and the block in it share one heading");
    const kids = Object.entries(made.elements).filter(([, e]) => e.type === "Section").map(([k]) => k); const twice = { ...made, elements: { ...made.elements, [kids[0]]: { ...made.elements[kids[0]], props: { ...made.elements[kids[0]].props, title: "同名" } }, [kids[1]]: { ...made.elements[kids[1]], props: { ...made.elements[kids[1]].props, title: "同名" } } } };
    const told = lint(twice).filter((i) => i.rule === "L10"); ok(told.length > 0 && !/[A-Z][a-z]+/.test(told[0].message), `two sections with one title are, in words without our own names for blocks (${told[0]?.message.slice(0, 24)})`); }
  ok(addressOf("03-1234-5678") === "tel:03-1234-5678" && addressOf(" me@shop.jp ") === "mailto:me@shop.jp" && addressOf("https://x.jp/a") === "https://x.jp/a" && addressOf("  ") === undefined && addressOf("mailto:me@shop.jp") === "mailto:me@shop.jp" && addressOf("tel:0312345678") === "tel:0312345678", "a phone number or a mail address written as a link becomes one that opens");
  // things heard in one sentence of a request (the fifty-person run)
  { const f = readFacts("我开了一家咖啡店叫“小满咖啡”，手冲 38 元，拿铁 32 元");
    ok(f.offers?.length === 2 && f.offers[0].name === "手冲" && f.offers[0].price === "38 元", "prices written into the request become the menu"); }
  ok(readFacts("ラーメン屋のサイト。メニュー：醤油ラーメン 900円、味噌ラーメン 950円。11:00〜22:00、水曜定休").hours === "11:00〜22:00、水曜定休", "the closed day after the hours stays with them");
  ok(readFacts("美容室のサイト。カット 5,500円（税込）、カラー 7,700円（税込）").offers?.[0].price === "5,500円（税込）", "a price with a thousands comma and a tax note is one price");
  ok(readFacts("民宿网站，大床房 480 元/晚，家庭房 680 元/晚").offers?.[1].price === "680 元/晚", "a price per night keeps its unit");
  ok(readFacts("手冲 38 元，拿铁 32 元，可颂 18 元\n官网").offers?.length === 3, "a word the front door adds on its own line leaves the last item alone");
  ok(readFacts("website for my yoga studio called \"Breathe In Breathe Out Community Wellness and Movement Collective of the Upper West Side\"").name === "Breathe In Breathe Out Community Wellness and Movement", "a long quoted name is cut between words");
  ok(readFacts("Página web para mi panadería, en Calle Mayor 5, Madrid").address?.startsWith("Calle Mayor") === true, "\"en\" is not part of an address");
  ok(askedCards("做一个落地页，包含标题、主按钮和三张特性卡片") === 3 && askedCards("a landing page with three feature cards") === 3 && askedCards("咖啡店网站") === undefined, "feature cards asked for by number");
  { const r = compose("帮我做一个关于“智能睡眠平台”的落地页，三张特性卡片", {}, {});
    const types = Object.values(r.spec.elements).map((e) => (e as { type: string }).type);
    const text = JSON.stringify(r.spec.elements);
    ok(r.used[0]?.recipe === "business" && types.includes("FeatureList") && !/KumiUI|先过检查/.test(text), "a product landing page is the person's, never this product's own copy"); }
  ok(compose("量化交易看板：持仓、收益曲线、风险指标", samples, {}).used[0]?.recipe === "quant", "the scene named first wins");
  ok(["智能睡眠平台的落地页，深色风格", "landing page, dark", "Landing para una app, oscura", "ダークモードのLP", "咖啡店官网，深色"].every((x) => choosePalette("marketing", x).mode === "dark") && choosePalette("marketing", "咖啡店官网，浅色风格").mode !== "dark", "a request that says dark gets a dark palette, light a light one");
  { const withLink = JSON.stringify(compose("Landing para una app de meditación llamada Calma, con un botón para descargar: https://apps.example.com/calma", {}, {}).spec.elements);
    const without = compose("Landing para una app de meditación llamada Calma, con un botón para descargar", {}, {});
    const heroOf = (r: any) => Object.values(r.spec.elements).find((e: any) => e.type === "Hero") as any;
    ok(withLink.includes("https://apps.example.com/calma") && heroOf(without).props.actions.length === 0 && without.missing?.includes("link") === true, "a download button goes to the link given, and with no link there is no button but a question"); }
  ok(compose("一个后台：用户管理、权限、审计日志", samples, {}).used[0]?.recipe === "admin", "users, roles and an audit log have a scene");
  ok(isUndo("算了你先改回去") && isUndo("改回去") && isUndo("元に戻して") && isUndo("undo") && !isUndo("改回去以前的蓝色配色再加个按钮"), "“改回去” is undo; a longer request is not");
}
// complaints in plain words become changes someone can make and check; ordinary requests are not complaints
{
  const ids = (t: string) => findComplaints(t).map((c) => c.id);
  ok(ids("还是有点土，而且太挤了").join() === "tacky,cramped", "“有点土，太挤” → tacky, cramped");
  ok(ids("能不能高级一点").includes("classier"), "“高级一点” is heard as restraint, not effects");
  ok(ids("この画面AIっぽい").includes("ai-look") && ids("なんかダサい").includes("tacky"), "Japanese complaints are understood");
  ok(ids("改成蓝色").length === 0 && ids("加一个预约按钮").length === 0 && ids("a dashboard for my orders").length === 0, "ordinary requests are not complaints");
  ok(findComplaints("太土").every((c) => c.checks.length > 0 && c.changes.length > 0), "every complaint names its changes and the checks that confirm them");
}

// Every block a person can add starts as a valid one, on a website and on a page to work in: the price list, the
// pictures with prices, the opening hours and the address (a shop's own parts) started empty and showed a raw message.
{
  const { defaultProps } = await import("../../src/editor/defaults"); const { fillNullable } = await import("../../src/engine/spec");
  const { FRAMES: frames } = await import("../../src/editor/ops"); // the same list the editor and the gallery leave out
  const bad = Object.keys(defs).filter((t) => !frames.has(t)).flatMap((t) => [blankProps, defaultProps].filter((f) => !(defs as any)[t].props.safeParse(fillNullable(t, f(t, samples as never))).success).map(() => t));
  const { choosePalette: choose } = await import("../../src/theme/palettes");
  const desk = ["电商订单后台", "咖啡店的库存后台", "consumer brand order admin", "bakery stock dashboard", "花店订单管理"].map((q) => choose("tool", q)) as { type?: string; looks?: string[] }[];
  ok(desk.every((p) => !p.type || ["public", "hanken", "figtree"].includes(p.type)) && desk.every((p) => !p.looks?.includes("pastel-fields")), `a page to work in takes a plain face and no candy colours (${desk.map((p) => p.type ?? "built-in").join(", ")})`);
  ok(!bad.length, `every block that can be added starts whole (${[...new Set(bad)].join(", ") || "all"})`);
}

// AI designs, rules check: the model's plan sets the look and structure; the content is only the person's
{
  const { designSite } = await import("../../src/engine/pipeline");
  const { mockModel } = await import("../../src/engine/providers");
  const { checkPlan } = await import("../../src/engine/design");
  const { TYPE_PAIRS } = await import("../../src/theme/type");
  const choices = { palettes: LIBRARY.slice(0, 6).map((p) => ({ id: p.id, name: p.name, mode: p.mode })), types: TYPE_PAIRS.slice(0, 4).map((t) => ({ id: t.id, name: t.name, kind: t.kind, moods: [...t.moods] })) };
  const facts = { name: "青叶咖啡", about: "自家烘焙", goal: "visit" as const, offers: [{ name: "拿铁", price: "¥580" }, { name: "手冲", price: "¥650" }], people: [{ name: "田中", role: "店长" }], hours: "8:00–20:00", address: "三轩茶屋 2-14-3" };
  const r = await designSite("一家咖啡店的官网", facts, samples, mockModel, choices);
  ok(r.path === "design" && r.plan?.palette === choices.palettes[0].id, "with a model, the plan comes from the model and the page is built from it");
  const els = Object.values(r.spec.elements);
  ok(els.some((e) => e.type === "Section" && e.props.tone === "tint"), "the plan's tones are on the sections");
  ok(els.some((e) => e.type === "PriceMenu" && e.props.look === "large") && els.some((e) => e.type === "PeopleList" && e.props.look === "names"), "the plan's layouts are on the components");
  const prices = JSON.stringify(r.spec).match(/¥[\d,]+/g) ?? [];
  ok(prices.every((x) => x === "¥580" || x === "¥650"), "no price that the person did not give");
  // The model is asked for exactly what this page has. With nothing required inside `tone` and `look` the live model
  // answered `{}` for both, and the design was only a choice among the packs: a tone must be asked for every section
  // the page has and a layout for every list it has, and for nothing the page does not have.
  { const { planSchemaFor, sectionsOf } = await import("../../src/engine/design");
    const sch = planSchemaFor(facts).schema.properties as unknown as { tone: { required: string[]; properties: Record<string, { enum: string[] }> }; look: { required: string[]; properties: Record<string, unknown> } };
    const has = sectionsOf(facts);
    ok(has.join() === "offers,team,visit" && sch.tone.required.join() === has.join() && Object.keys(sch.tone.properties).join() === has.join(), `a tone is required for each section this page has, and only those (${sch.tone.required.join()})`);
    ok(sch.look.required.join() === "offers,team,visit" && Object.keys(sch.look.properties).join() === "offers,team,visit", "a layout is required for each list this page has");
    const form = planSchemaFor({ ...facts, people: [], goal: "book" as const }).schema.properties as unknown as typeof sch;
    ok(form.tone.required.includes("contact") && !form.tone.properties.contact.enum.includes("deep") && !form.tone.required.includes("team") && !("team" in form.look.properties), "a page with a form is asked for the form's tone but never offered the deep one; a section it lacks is not asked about");
    let asked: unknown; await designSite("一家咖啡店的官网", facts, samples, async (sy, u, o) => { asked = o?.schema; return mockModel(sy, u, o); }, choices);
    ok(JSON.stringify(asked) === JSON.stringify(planSchemaFor(facts)), "that schema is the one the model is called with");
    // Everything said in one sentence and no field filled in is the commonest request. The designer was handed the empty
    // fields, saw a page with no sections and answered no tone and no layout (live, 2026-12-25). It must be asked about
    // exactly the sections the page then has.
    const { siteFacts } = await import("../../src/engine/intake");
    for (const say of ["青叶牙科，三轩茶屋的社区牙科诊所官网。洗牙 4000 日元，补牙 6000 日元。周一至周六 9:30–18:30。地址：东京都世田谷区三轩茶屋 2-14-3。要能预约。", "一家面包店的官网。可颂 380 日元。周二至周日 8:00–18:00。", "A website for a coffee shop", "一个摄影工作室的网站"]) {
      let sent: any, brief = ""; const made = await designSite(say, {}, samples, async (sy, u, o) => { sent = o?.schema; brief = u; return mockModel(sy, u, o); }, choices);
      const there = Object.values(made.spec.elements).filter((e) => e.type === "Section").map((e) => String(e.props.id)).filter((x) => ["photos", "offers", "team", "visit", "contact"].includes(x)).sort().join();
      const req = [...(sent?.schema.properties.tone.required ?? [])].sort().join();
      ok(made.path === "design" && req === there && sectionsOf(siteFacts(say)).sort().join() === there, `said in one sentence, the designer is asked about the page's own sections (${req || "none"} / ${there || "none"}): ${say.slice(0, 14)}`);
      if (say.startsWith("青叶")) ok(brief.includes("洗牙") && brief.includes("9:30"), "and it is shown what the sentence says"); }
    // sentences in Latin script end in a full stop and a space: a thing sold and the hours were read with their neighbours
    // ("A website for a bakery. Croissant" as the name of a product)
    const en = siteFacts("A website for a bakery. Croissant ¥380, sandwich loaf ¥620. Tue–Sun 8:00–18:00."), es = siteFacts("Una web para una panadería. Cruasán 2,50 €, pan de molde 4 €. Mar–Dom 8:00–18:00.");
    ok(en.offers?.map((o) => o.name + o.price).join("|") === "Croissant¥380|sandwich loaf¥620" && en.hours === "Tue–Sun 8:00–18:00", `an English request is read sentence by sentence (${JSON.stringify([en.offers, en.hours])})`);
    ok(es.offers?.length === 2 && es.offers[0].name === "Cruasán" && /^Mar–Dom/.test(es.hours ?? ""), `so is a Spanish one (${JSON.stringify([es.offers, es.hours])})`);
    const pm = siteFacts("A salon site. Open Mon–Fri 9 a.m.–5 p.m. Cut $40, color $90.");
    ok(pm.offers?.length === 2 && /5 p\.m\.$/.test(pm.hours ?? "") && /Tuesday/.test(siteFacts("Site for a bar. Open 5 p.m. Tuesday to Sunday.").hours ?? ""), `"5 p.m." ends a sentence before a price and not before a weekday (${JSON.stringify([pm.offers, pm.hours])})`);
    ok(/St\. Mary/.test(siteFacts("A cafe website, address: 12 St. Mary Street, open Mon–Fri 9:00–17:00").address ?? ""), "a short form's full stop does not cut an address in two");
    ok(siteFacts("A cafe website. Lunch incl. drink $12.").offers?.[0]?.name === "Lunch incl. drink", "a full stop before a small letter is not the end of a sentence");
    // the glossy, narrow and hard-shadow packs are a person's or the model's choice, never what a page gets unasked
    const { autoPack, STYLES: ALL } = await import("../../src/theme/styles");
    const auto = new Set<string>(); for (const t of [undefined, ...new Set(ALL.flatMap((x) => x.fits))]) for (let i = 0; i < 60; i++) auto.add(autoPack("店" + i, t).id);
    ok(!["brutal", "memphis", "pop", "clay", "glass", "aurora", "y2k", "terminal"].some((x) => auto.has(x)) && auto.size >= 8, `packs picked unasked: ${[...auto].sort().join()}`); }
  const bad = checkPlan({ palette: "nope", hero: "collage", tone: { contact: "deep" }, look: { offers: "giant" } }, facts, choices);
  ok(!bad.plan.palette && !bad.plan.hero && !bad.plan.tone?.contact && !bad.plan.look?.offers && bad.dropped.length >= 3, "a plan's unknown ids, a first screen without its photos and a dark form are dropped");
  { const { STYLES } = await import("../../src/theme/styles");
    const withStyles = { ...choices, styles: STYLES.map((x) => ({ id: x.id, name: x.en, recipe: x.recipe, fits: x.fits })) };
    const st = await designSite("一家咖啡店的官网", facts, samples, mockModel, withStyles);
    const site = Object.values(st.spec.elements).find((e) => e.type === "Site");
    ok(st.plan?.style === STYLES[0].id && site?.props.kstyle === STYLES[0].id, "the model picks a whole style, and the page carries it");
    const { styleProblems } = await import("../../src/theme/styles");
    ok(styleProblems().length === 0, "every style pack's palette reads at 4.5:1 like any other");
    // the catalog's list of pack ids is written by hand: it must name exactly the packs there are
    const kst = (defs.Site.props as unknown as { shape: Record<string, { safeParse: (v: unknown) => { success: boolean } }> }).shape.kstyle;
    ok(STYLES.every((x) => kst.safeParse(x.id).success) && !kst.safeParse("no-such-pack").success, "the Site schema accepts every style pack and nothing else");
    // switching a made page into a pack gives the page that pack would have made, whatever pack it came from
    const { restyle: into, withStyle } = await import("../../src/theme/styles");
    const shape = (sp: import("../../src/engine/spec").Spec) => { const root = Object.values(sp.elements).find((e) => e.type === "Site");
      return JSON.stringify({ order: (root?.children ?? []).map((k) => (sp.elements[k].props as { id?: string }).id ?? sp.elements[k].type),
        tones: Object.values(sp.elements).filter((e) => e.type === "Section").map((e) => `${(e.props as { id?: string }).id}:${(e.props as { tone?: string }).tone ?? "-"}`).sort(),
        looks: Object.values(sp.elements).filter((e) => ["PriceMenu", "PeopleList", "StoreLocation"].includes(e.type)).map((e) => `${e.type}:${(e.props as { look?: string }).look ?? "-"}`).sort(),
        kstyle: root?.props.kstyle }); };
    const made = (id: string) => { const pk = STYLES.find((x) => x.id === id)!; return withStyle(compose("一家咖啡店的官网", samples, { facts, plan: pk.plan }).spec, id); };
    const off = STYLES.filter((to) => { const direct = shape(made(to.id));
      return [STYLES[0], STYLES[3], STYLES[STYLES.length - 1]].some((from) => shape(into(made(from.id), to)) !== direct); }).map((x) => x.id);
    ok(off.length === 0, `switching into a pack gives the page made in it, from any pack (off: ${off.join(", ")})`);
    // What the first real design on the live site answered (2026-12-24): the style by its name inside a phrase, the first
    // screen the same way, and nothing for the tones and layouts. The page it gave was barer than the rules' own.
    const full = { ...choices, styles: STYLES.map((x) => ({ id: x.id, name: x.en, recipe: x.recipe, fits: x.fits, plan: x.plan })) };
    const lazy = { style: "Bento grid style", hero: "product hero", order: [], tone: {}, look: {}, motion: "standard", density: "comfortable", why: "fits a café" };
    let asked: string[] = [];
    const says = (answers: unknown[]) => { asked = []; return async (_sys: string, user: string) => { asked.push(user); return JSON.stringify(answers[Math.min(asked.length, answers.length) - 1]); }; };
    const lz = await designSite("一家咖啡店的官网", facts, samples, says([lazy]), full);
    ok(lz.path === "design" && lz.plan?.style === "bento" && asked.length === 1 && shape(lz.spec) === shape(made("bento")),
      `a model that names the style inside a phrase and says nothing else gets the page that pack would have made, in one call (${lz.plan?.style}; ${lz.log.join(" / ").slice(0, 90)})`);
    ok(lz.log.some((l) => l.includes("Bento grid style") && l.includes("bento")) && lz.log.some((l) => l.includes("product")), "and the log says what was read as what, and that the first screen without its photo was left out");
    const withPhoto = await designSite("一家咖啡店的官网", { ...facts, images: [{ src: "data:image/png;base64,AA==", alt: "店面" }] }, samples, says([lazy]), full);
    ok(JSON.stringify(withPhoto.spec).includes('"layout":"product"'), "with a photo to show, “product hero” is the product first screen");
    // what the model does say still wins over the pack's own
    const firm = await designSite("一家咖啡店的官网", facts, samples, says([{ ...lazy, style: "bento", tone: { offers: "deep" }, look: { offers: "large" } }]), full);
    const fe = Object.values(firm.spec.elements);
    ok(fe.some((e) => e.type === "Section" && (e.props as { id?: string }).id === "offers" && e.props.tone === "deep") && fe.some((e) => e.type === "PriceMenu" && e.props.look === "large"), "a tone and a layout the model names stand over the pack's");
    // no style on the list: asked once more with the ids; still none, the rules' page stays and nothing barer is shown
    const lost = await designSite("一家咖啡店的官网", facts, samples, says([{ ...lazy, style: "something modern and clean" }]), full);
    ok(lost.path === "rules (design failed)" && asked.length === 2 && asked[1].includes("exactly one of these ids") && asked[1].includes("bento") && !Object.values(lost.spec.elements).some((e) => e.type === "Site" && e.props.kstyle),
      `a model that names no style on the list is asked once more with the ids, and after that the answer is “not designed” (${lost.path}, ${asked.length} calls)`);
    const second = await designSite("一家咖啡店的官网", facts, samples, says([{ ...lazy, style: "modern" }, { ...lazy, style: "swiss" }]), full);
    ok(second.path === "design" && second.plan?.style === "swiss" && asked.length === 2, "and one that gets it right the second time is used");
    const { nearest } = await import("../../src/engine/design");
    const ids = full.styles;
    ok(nearest("bento", ids) === "bento" && nearest("Bento grid", ids) === "bento" && nearest("the BENTO-grid look", ids) === "bento" && nearest("bento or swiss", ids) === undefined && nearest("bentobox", ids) === undefined && nearest("", ids) === undefined && nearest("grid", ids) === undefined,
      "a name is read as an id only when exactly one pack's id or name stands in it as whole words"); }
  const down = await designSite("一家咖啡店的官网", facts, samples, async () => { throw new Error("offline"); }, choices);
  ok(down.path === "rules (design failed)" && Object.keys(down.spec.elements).length > 3, "a model that fails leaves the rules' page, and says so");
}

// page types people look for by name (Refero's list: log in, sign up, pricing, 404)
{
  const props = (intent: string, type: string) => Object.values(types(intent).spec.elements).filter((e: any) => e.type === type).map((e: any) => e.props);
  { const d = (props("海边民宿的官网，可以在线预约", "Form")[0]?.fields ?? []).filter((x: any) => x.kind === "date"); ok(d.length === 2 && d[1].after === d[0].name, "a place to stay asks for the day of arriving and the day of leaving"); }
  has("做一个登录页", "Form"); has("sign up page", "Form"); has("ログインページ", "Form"); has("404 页面", "SearchBox");
  const pw = (props("做一个登录页", "Form")[0]?.fields ?? []).find((f: any) => f.kind === "password");
  ok(!!pw && !pw.min, "signing in: a plain password field, no rules shown");
  const npw = (props("注册页", "Form")[0]?.fields ?? []).find((f: any) => f.kind === "password");
  ok(npw?.name === "new-password" && npw?.min === 8, "signing up: a new password with its one rule");
  const plans = props("定价页：免费版 0，专业版 49 元/月，团队版 199 元/月", "PlanPicker")[0];
  ok(plans?.currency === "CNY" && plans.plans.map((p: any) => `${p.name}:${p.monthly}`).join() === "免费版:0,专业版:49,团队版:199", "a pricing page shows exactly the plans and prices the request wrote");
  ok(props("ライト 980円、スタンダード 1980円の料金ページ", "PlanPicker")[0]?.currency === "JPY" || props("料金ページ：ライト 980円、スタンダード 1980円", "PlanPicker")[0]?.currency === "JPY", "yen written in a Japanese request is JPY");
  for (const q of ["pricing page", "定价页", "做一个产品官网，带价格方案", "带套餐选择的页面"]) ok(props(q, "PlanPicker").every((p: any) => p.plans.every((x: any) => !/^(Basic|Pro|基础版|专业版)$/.test(x.name)) ) && (q !== "pricing page" || props(q, "PlanPicker").length === 0), `“${q}”: no made-up prices`);
  ok(types("pricing page").t.has("AxEmptyState"), "a pricing page with no prices says what is missing");
  ok(!types("做一个报名表").t.has("PlanPicker") && types("联系我们表单").t.has("Form"), "contact and sign-up forms still reach the form page");
}
// editing a website: a whole section goes between sections, anything else into a new section before the foot
{
  const { insert } = await import("../../src/editor/ops");
  const sp = compose("咖啡店官网：店名 晴空咖啡，手冲 600 円", samples as never).spec;
  const site = Object.entries(sp.elements).find(([, e]) => e.type === "Site")!;
  const order = (s: any) => s.elements[site[0]].children.map((k: string) => s.elements[k].type).join(">");
  const a = insert(sp, "Accordion", { items: [{ q: "a", a: "b" }, { q: "c", a: "d" }] });
  ok(order(a.spec) === order(sp).replace(/>Footer$/, ">Section>Footer") && a.spec.elements[a.key].type === "Accordion", `an added block gets its own section before the foot (${order(a.spec)})`);
  const c = insert(sp, "Band", { title: "x" }, site[1].children[0]);
  ok(order(c.spec).startsWith("Hero>Band"), "a band added after the first screen sits between sections, not inside a row");
}
// Whatever is selected and whatever is done, the page stays whole: adding a price list with the first screen selected
// once made a block that was in the data and nowhere on the page, with its settings open beside it.
{
  const ops = await import("../../src/editor/ops");
  const PARTS = new Set(["Section", "Hero", "Band", "Footer"]);
  const rowsOf = (type: string) => ops.insert(compose("咖啡店官网：店名 晴空咖啡", samples as never).spec, type, { title: "价目表", groups: [] });
  const wrong = (s: any): string | null => {
    const seen = new Set<string>(); let bad: string | null = null;
    const go = (k: string, up: string | null) => {
      const e = s.elements[k]; if (!e) { bad ??= `missing ${k}`; return; }
      if (seen.has(k)) { bad ??= `${e.type} twice`; return; } seen.add(k);
      if (up === "Site" && !PARTS.has(e.type)) bad ??= `${e.type} loose on the site`;
      if (up === "Row" && e.type === "Row") bad ??= "a row inside a row";
      if (up === "Row" && PARTS.has(e.type)) bad ??= `${e.type} inside a row`;
      if (up === "Site" && e.type === "Section" && !e.children.length && !e.props.title) bad ??= "an empty section";
      if (e.type === "Row") { const sp = e.props.spans as number[]; if (sp.length !== e.children.length || !e.children.length) bad ??= `row of ${e.children.length} with ${sp.length} widths`; }
      (e.children ?? []).forEach((c: string) => go(c, e.type));
    };
    go(s.root, null);
    const loose = Object.keys(s.elements).find((k) => !seen.has(k)); if (!bad && loose) bad = `${s.elements[loose].type} not on the page`;
    return bad;
  };
  const found = new Map<string, number>(); let tried = 0;
  const see = (what: string, s: any) => { tried++; const w = wrong(s); if (w) found.set(`${what}: ${w}`, (found.get(`${what}: ${w}`) ?? 0) + 1); };
  for (const ask of ["咖啡店官网：店名 晴空咖啡，手冲 600 円，拿铁 700 円，营业时间 8:00-18:00，东京都世田谷区 1-2-3", "牙科诊所的网站，可以在线预约", "电商订单后台", "客服工单，要搜索和分页", "SaaS 订阅指标"]) {
    const sp = compose(ask, samples as never).spec as any, keys = Object.keys(sp.elements);
    if (wrong(sp)) found.set(`made “${ask}”: ${wrong(sp)}`, 1);
    const movable = keys.filter((k) => !["Site", "Page", "Shell", "Row", "Section", "Screens", "Screen"].includes(sp.elements[k].type));
    for (const at of [null, ...keys]) for (const type of ["Accordion", "PriceMenu", "Hero", "Band", "Section", "Footer"]) {
      if (type !== "Accordion" && type !== "PriceMenu" && !keys.some((k) => sp.elements[k].type === "Site")) continue;
      const r = ops.insert(sp, type, type === "Section" ? { title: "x" } : {}, at); see(`add ${type} with ${at ? sp.elements[at].type : "nothing"} selected`, r.spec);
      if (at && movable.includes(at)) for (const side of ["above", "below", "left", "right"] as const) { const n = ops.insertAt(sp, type, type === "Section" ? { title: "x" } : {}, { by: at, side }); see(`drop a new ${type} ${side} ${sp.elements[at].type}`, n.spec); if (!ops.parentOf(n.spec, n.key)) found.set(`a new ${type} dropped ${side} ${sp.elements[at].type} is lost`, 1); }
    }
    for (const k of keys.filter((x) => movable.includes(x) || sp.elements[x].type === "Row")) {
      see(`copy ${sp.elements[k].type}`, ops.duplicate(sp, k)); see(`delete ${sp.elements[k].type}`, ops.remove(sp, k));
      for (const d of [-1, 1] as const) { see(`step ${sp.elements[k].type}`, ops.moveStep(sp, k, d)); see(`step ${sp.elements[k].type} along`, ops.moveAlong(sp, k, d)); }
      for (const to of keys.filter((x) => movable.includes(x) || ["Row", "Section"].includes(sp.elements[x].type))) for (const side of ["above", "below", "left", "right"] as const) { const to2 = ops.place(sp, k, { by: to, side }), hollow = (x: any) => Object.values(x.elements).filter((e: any) => e.type === "Section" && !e.children.length).length; see(`drag ${sp.elements[k].type} ${side} ${sp.elements[to].type}`, to2); if (hollow(to2) > hollow(sp)) found.set(`dragging ${sp.elements[k].type} ${side} ${sp.elements[to].type} leaves a heading with nothing under it`, 1); }
    }
  }
  // a block can be stepped from the top of a website to its bottom and back, each press moving it one place, its section with it
  { const sp = compose("咖啡店官网：店名 晴空咖啡，手冲 600 円，拿铁 700 円，营业时间 8:00-18:00，东京都世田谷区 1-2-3", samples as never).spec, k = Object.keys(sp.elements).find((x) => sp.elements[x].type === "PriceMenu")!, site = Object.keys(sp.elements).find((x) => sp.elements[x].type === "Site")!;
    const at = (s: any) => s.elements[site].children.findIndex((c: string) => { for (let p: string | null = k; p; p = ops.parentOf(s, p)) if (p === c) return true; return false; });
    let s: any = sp; while (ops.moveStep(s, k, -1) !== s) s = ops.moveStep(s, k, -1); const seen = [at(s)]; while (ops.moveStep(s, k, 1) !== s) { s = ops.moveStep(s, k, 1); seen.push(at(s)); }
    ok(seen.join() === sp.elements[site].children.map((_: string, i: number) => i).join() && Object.keys(s.elements).length === Object.keys(sp.elements).length, "the arrows take a block through every place on the page, and its section goes with it"); }
  // "a tool for ourselves" is answered with one, whatever the sentence said, and never with a public page
  { const bad = ["一家咖啡店的官网", "牙科诊所的网站", "摄影工作室的作品集网站", "a website for a bakery", "电商订单后台", "律所官网", "花店网站，要价目和联系表单"].filter((q) => { const s = compose(q, samples as never, { kind: "tool" }).spec as any; return Object.values(s.elements).some((e: any) => ["Site", "Hero", "Footer"].includes(e.type)) || Object.keys(s.elements).length < 5; });
    ok(!bad.length, `told it is a tool for themselves, a request for a site becomes a page to work in${bad.length ? ": " + bad.join(" / ") : ""}`); }
  const site0 = compose("咖啡店官网：店名 晴空咖啡", samples as never).spec, sec = ops.insert(site0, "Section", { title: "x" }), into = ops.insert(sec.spec, "Accordion", {}, sec.key);
  ok(ops.parentOf(into.spec, ops.parentOf(into.spec, into.key)!) === sec.key, "a block added with an empty section selected goes into that section");
  // a heading can be emptied and typed again: the setting shows what is on the page at every step
  { let h = rowsOf("PriceMenu"); const k = h.key, shows = () => ops.shownProps(h.spec, k).title, up = () => h.spec.elements[ops.parentOf(h.spec, ops.parentOf(h.spec, k)!)!].props.title;
    const steps = ["", "喝", "喝的"].map((t) => { h = { ...h, spec: ops.setShown(h.spec, k, { ...ops.shownProps(h.spec, k), title: t }) }; return shows() === t && up() === t; });
    ok(steps.every(Boolean), "a block's heading can be cleared and typed again"); }
  // a name the person has given is not changed by another heading, and hours added by hand count only once written
  const { stillMissing } = await import("../../src/engine/intake"); const { blankProps } = await import("../../src/engine/compose");
  const blank = ops.insert(site0, "OpeningHours", blankProps("OpeningHours", samples as never)).spec, rows = ops.insert(site0, "PriceMenu", blankProps("PriceMenu", samples as never)).spec;
  ok(stillMissing(["name", "offers", "hours"], site0.elements as never).join() === "offers,hours" && stillMissing(["hours"], blank.elements as never).length === 1 && stillMissing(["offers"], rows.elements as never).length === 1, "marked gaps still count as missing");
  ok(found.size === 0, `after any add, drag, copy or delete the page is whole (${tried} tried; ${[...found].slice(0, 12).map(([w, c]) => `${w} ×${c}`).join("; ") || "all whole"})`);
}
// the adversarial review's findings, kept fixed
{
  const { readFacts } = await import("../../src/engine/intake");
  const { blankProps } = await import("../../src/engine/compose");
  for (const [q, price] of [["一家面包店，叫麦香，营业时间 7:00-19:00，周一休息，地址 大阪市北区 1-2-3，可颂 18 元", "18 元"], ["パン屋のサイト、クロワッサン 350円", "350円"], ["panadería, cruasán 2 €", "2 €"], ["面包店麦香，可颂18元", "18元"]] as const)
    ok(readFacts(q).offers?.[0]?.price === price, `one thing with its price is read: ${q}`);
  ok(!readFacts("餐厅，人均 50 元").offers, "a budget per head is not something sold");
  const lead = Object.values(compose("一家面包店，叫麦香，可颂 18 元，法棍 25 元", samples as never, { facts: {} }).spec.elements).find((e: any) => e.type === "Hero") as any;
  ok(lead?.props.actions?.[0]?.label !== "怎么来", "with no address the main button does not say how to get here");
  const demo = /田中|SPRING10|212|4\.4|12\/12|深烘|内科/;
  // every block a website is offered: its first form fits the schema (it used to fall back to the demo without a word:
  // a class at ¥3,500, plans at ¥49, real share prices), and says nothing of its gallery demo
  const { fitsSite } = await import("../../src/editor/ops"), { ZH } = await import("../../src/views/galleryCopy"), { placeholderTexts } = await import("../../src/engine/intake");
  const words = (v: unknown): string[] => typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(words) : v && typeof v === "object" ? Object.values(v).flatMap(words) : [], numbers = (v: unknown): number[] => typeof v === "number" ? [v] : Array.isArray(v) ? v.flatMap(numbers) : v && typeof v === "object" ? Object.values(v).flatMap(numbers) : [];
  const offered = Object.keys(defs).filter(fitsSite), gaps = new Set(placeholderTexts()), wrong: string[] = [];
  for (const t of offered) { const b = blankProps(t, samples as never), fit = (defs as any)[t].props.safeParse((await import("../../src/engine/spec")).fillNullable(t, b)); if (!fit.success) wrong.push(`${t}: does not fit (${fit.error.issues[0].path.join(".")})`);
    const said = new Set(words((ZH as any)[t]?.demo ?? {}).filter((x) => /[\u4e00-\u9fff]{3,}/.test(x) && !gaps.has(x))), told = words(b).filter((x) => said.has(x)); if (told.length > 1) wrong.push(`${t}: says its demo (${told.slice(0, 2).join(", ")})`);
    if (numbers(b).some((x) => x > 100)) wrong.push(`${t}: brings a figure (${numbers(b).filter((x) => x > 100)[0]})`); }
  ok(offered.length > 45 && !wrong.length, `each of the ${offered.length} blocks a website is offered starts with nothing made up${wrong.length ? `: ${wrong.join("; ")}` : ""}`);
  for (const t of ["PeopleList", "BookingSlots", "Rating", "CouponCode", "ProductCard", "SizePicker", "Masonry", "Cart", "CompareTable", "EvidenceStrip"]) {
    const b = blankProps(t, samples as never);
    ok(!demo.test(JSON.stringify(b)), `${t} added by hand to a website brings no demo names, codes, figures or dates`);
  }
}
// blog, about, careers, paywall: only what the request lists; otherwise a marked gap saying what to write
{
  const props = (intent: string, type: string) => Object.values(types(intent).spec.elements).filter((e: any) => e.type === type).map((e: any) => e.props);
  const posts = props("博客：我们为什么只用当季的豆子，开店第一年学到的三件事", "PostList")[0]?.posts ?? [];
  ok(posts.map((p: any) => p.title).join("|") === "我们为什么只用当季的豆子|开店第一年学到的三件事" && posts.every((p: any) => !p.date), "a blog lists the titles written, with no dates made up");
  const roles = props("招聘：前端工程师（东京，全职），设计师（远程，兼职）", "KeyValue")[0]?.items ?? [];
  ok(roles.map((r: any) => `${r.label}=${r.value}`).join("|") === "前端工程师=东京，全职|设计师=远程，兼职", "careers lists the roles written, with place and terms");
  ok((props("招聘：前端工程师（东京，全职），设计师（远程，兼职）", "Form")[0]?.fields ?? []).some((f: any) => f.kind === "select" && f.options.join() === "前端工程师,设计师"), "the application asks which of those roles");
  ok((props("关于我们：成立：2019 年，地点：大阪", "KeyValue")[0]?.items ?? []).map((r: any) => r.value).join() === "2019 年,大阪", "about shows the facts written");
  ok(props("付费墙：月度 30 元/月，年度 25 元/月", "PlanPicker")[0]?.plans.length === 2, "a paywall offers the plans written");
  for (const q of ["blog page", "关于我们页面", "careers page", "paywall"]) { const t = types(q).t; ok(t.has("AxEmptyState") && !t.has("PlanPicker") && !t.has("PostList"), `“${q}” with nothing listed: a gap that says what to write`); }
}

// a block deleted in the editor leaves the menu pointing at nothing: the editor's own check says so (a visitor would
// press a link that does nothing; before, only the browser check of the drawn page noticed) and offers to remove it
{
  const { deadAnchors } = await import("../../src/engine/lint");
  const { coach } = await import("../../src/editor/coach");
  const { remove } = await import("../../src/editor/ops");
  const page = compose("给青叶咖啡做个官网。拿铁 520 日元，可颂 320 日元。营业时间 9:00-18:00，地址 东京都涩谷区 1-2-3，电话 03-1234-5678", samples as never).spec;
  const nav = (s: typeof page) => ((s.elements[s.root].props as any).nav ?? []).map((n: any) => n.href).join();
  ok(deadAnchors(page).length === 0 && nav(page).includes("#offers"), `a page as it is made has no link to a part that is not there (${nav(page)})`);
  const offers = Object.entries(page.elements).find(([, e]) => (e.props as any)?.id === "offers")?.[0] ?? "";
  const cut = remove(page, offers);
  const said = lint(cut).filter((i) => i.rule === "L11");
  ok(said.length >= 1 && said.every((i) => i.severity === "warn" && i.message.includes("offers")), `with the price list deleted, the check names every link that still points at it (${said.length})`);
  const fix = coach(cut, "x", undefined, samples as never).suggestions.find((x: any) => x.title.includes("链接"));
  const mended = fix ? (fix as any).apply(cut) : cut;
  ok(!!fix && deadAnchors(mended).filter((d) => d.at === said[0]?.at).length === 0 && !nav(mended).includes("#offers") && nav(mended).includes("#visit"), `and one press takes those links off, leaving the others (${nav(mended)})`);
}

// an app's menu is where the person finds their way: no arrangement moves it, or the page ends up squeezed into the menu's column
{
  const { variantsOf } = await import("../../src/editor/variants");
  const { directionsFor } = await import("../../src/engine/directions");
  const menuRow = (s: any) => { const kids = s.elements[s.root].children, at = kids.findIndex((k: string) => s.elements[k].children.some((c: string) => s.elements[c].type === "AppSidebar")); const row = s.elements[kids[at]]; return row && JSON.stringify([at, row.children, row.props.spans]); };
  for (const q of ["AI 助手应用"]) {
    const page = compose(q, samples as never).spec, was = menuRow(page);
    const moved = variantsOf(page, q).filter((v) => menuRow(v.spec) !== was).map((v) => v.id);
    ok(!!was && !moved.length, `“${q}”: every arrangement leaves the menu beside the page (${was ? moved.join() || "all" : "no menu"})`);
    const ways = directionsFor(page, q, "tool"); ok(ways.length === 3 && ways.every((d) => menuRow(d.layout.spec) === was), `“${q}”: so do the three directions (${ways.map((d) => d.layout.id)})`);
    // a choice says what the person will see: nothing is called a swap or side by side when the screen in the picture stays as it is
    const shown = (s: any) => JSON.stringify(Object.fromEntries(Object.entries(s.elements).filter(([k]) => { const away = (x: string): string[] => [x, ...(s.elements[x].children ?? []).flatMap(away)]; return !Object.values<any>(s.elements).filter((e) => e.type === "Screens").flatMap((e) => e.children.slice(1).flatMap(away)).includes(k); })));
    // opened on another screen, it is that screen's rows that count
    const under = (x: string): string[] => [x, ...(page.elements[x].children ?? []).flatMap(under)], uneven = (k: string) => page.elements[k].type === "Row" && page.elements[k].children.length === 2 && (page.elements[k].props.spans as number[])[0] !== (page.elements[k].props.spans as number[])[1];
    const frame = Object.values<any>(page.elements).find((e) => e.type === "Screens"), at = frame.children.findIndex((k: string) => under(k).some(uneven));
    const swaps = (nav?: string) => variantsOf(nav ? { ...page, state: { ...page.state, ui: { ...(page.state as any)?.ui, nav } } } : page, q).some((v) => v.id === "flip");
    ok(at > 0 && swaps(frame.props.screens[at].value) && !swaps() && !swaps(frame.props.screens[0].value), `“${q}”: the swap is offered by the screen that is open (${frame.props.screens[at]?.value}: ${swaps(frame.props.screens[at]?.value)}, as made: ${swaps()})`);
    const empty = variantsOf(page, q).filter((v) => v.id !== "current" && !v.density && shown(v.spec) === shown(page)).map((v) => v.name);
    ok(!empty.length && variantsOf(page, q).find((v) => v.id === "pair")?.name === "紧凑" && ways.slice(1).every((d) => shown(d.layout.spec) !== shown(page) || d.pitch.endsWith("排法不动")), `“${q}”: an arrangement nobody would see is not offered (${ways.map((d) => d.pitch).join(" / ")})`);
  }
}

// a name said without being labelled as one: read where it is safe, offered where it is not, never a description printed as the name
{
  const name = (q: string) => readFacts(q).name, asks = (q: string) => understand(q).questions.find((x) => x.key === "name");
  const said: [string, string][] = [["给青叶咖啡做个官网，三轩茶屋的自家烘焙咖啡店，每天现烤", "青叶咖啡"], ["帮小满花房做一个网站", "小满花房"], ["Make a website for Aoba Coffee", "Aoba Coffee"], ["website for Crumb & Co with online booking", "Crumb & Co"], ["Make a website for Aoba Coffee. Address: 12 Main St.", "Aoba Coffee"], ["Make a website for Aoba Coffee. Open Monday to Friday.", "Aoba Coffee"], ["website for St. Mary's Bakery, open daily", "St. Mary's Bakery"], ["Página web para Café Aoba", "Café Aoba"]];
  for (const [q, n] of said) ok(name(q) === n && asks(q)?.placeholder === n && !understand(q).missing.includes("name"), `“${q}”: the name is ${n}, and it can be put right (${name(q)})`);
  for (const [q, n] of [["青叶咖啡的官网", "青叶咖啡"], ["给老陈做个官网", "老陈"], ["给茶路做个官网", "茶路"], ["做一个枫叶牙科的网站", "枫叶牙科"], ["青葉珈琲のホームページを作って", "青葉珈琲"]]) ok(!name(q) && asks(q)?.suggest === n && understand(q).missing.includes("name"), `“${q}”: ${n} is offered, not used (${asks(q)?.suggest})`);
  const none = ["给一家咖啡店做个官网", "给我做个官网", "给客户做个官网", "给我的花店做个网站", "给年轻人做一个网站", "给会员做个网站", "给咖啡爱好者们做个官网", "给宠物店做个官网", "一家咖啡店的官网", "牙科诊所的网站，可以在线预约", "律师事务所官网", "湖边民宿的网站", "摄影工作室的作品集网站", "SaaS 产品官网", "旧书交换的网站", "おしゃれなカフェのサイト", "駅前のパン屋のホームページ", "Make a website for my bakery", "website for New York bakeries", "Website For My Coffee Shop", "Website for Coffee Shop", "Página web para mi panadería"];
  const wrong = none.filter((q) => name(q) || asks(q)?.suggest); ok(!wrong.length, `a kind of place, or who it is for, is not taken for a name (${wrong.join("；") || none.length})`);
  const site = Object.values(compose(said[0][0], samples as never).spec.elements).find((e) => e.type === "Site")!; ok((site.props as any).product === "青叶咖啡", "and the page is headed by it");
}

// what the place says about itself, written into the request: offered word for word, a wish about the page is not
{
  const offer = (q: string) => understand(q).questions.find((x) => x.key === "about")?.suggest;
  for (const [q, a] of [["给青叶咖啡做个官网，三轩茶屋的自家烘焙咖啡店，每天现烤。手冲 650 日元", "三轩茶屋的自家烘焙咖啡店，每天现烤"], ["枫叶牙科的网站。我们是横滨的一家儿童牙科诊所，要能预约", "我们是横滨的一家儿童牙科诊所"], ["给小满花房做个网站，开在老街上的小花店，周一休息", "开在老街上的小花店"], ["青葉珈琲のホームページ。三軒茶屋の自家焙煎カフェ、毎朝焼いています", "三軒茶屋の自家焙煎カフェ、毎朝焼いています"], ["Make a website for Aoba Coffee, a neighborhood coffee roastery in Sangenjaya, open 8:00-20:00", "a neighborhood coffee roastery in Sangenjaya"], ["website for Maple Dental, a family dental clinic for kids, book online", "a family dental clinic for kids"], ["给阿明面馆做个网站，开了二十年的老街面馆，每天营业", "开了二十年的老街面馆"]] as const) ok(offer(q) === a && q.includes(a) && !readFacts(q).about && understand(q).missing.includes("about"), `“${q.slice(0, 24)}…”: its own line is offered, and only offered (${offer(q)})`);
  const wishes = ["一家咖啡店的官网，要能看到价目和营业时间", "牙科诊所的网站，可以在线预约", "给青叶咖啡做个官网，风格参考隔壁的面包店", "给青叶咖啡做个官网，想要温暖一点的咖啡店", "街头小吃店的网站，菜单和营业时间", "湖边民宿的网站，四间房，可以预约", "给青叶咖啡做个官网，咖啡店", "给青叶咖啡做个官网，目标是年轻人常去的咖啡店", "Make a website for Aoba Coffee, like a cosy coffee shop", "A website for my bakery, Crumb & Co, open Tue–Sun 7am–3pm, 215 Maple Street", "SaaS 产品官网，年轻人喜欢的"];
  const wrong = wishes.filter(offer); ok(!wrong.length, `a wish about the page is not offered as its introduction (${wrong.map((q) => `${q} → ${offer(q)}`).join("；") || wishes.length})`);
}

// a person changing a page by hand never reads a name out of the code: not a block's, not a setting's, not a choice's
{
  const { FIELD, TECH, choiceName } = await import("../../src/editor/words"); const { ZH } = await import("../../src/views/galleryCopy");
  const inner = (r: any): any => { while (r?.def?.innerType) r = r.def.innerType; return r; };
  const raw = new Set<string>(Object.keys(defs).filter((t) => !ZH[t]?.title)); let read = 0;
  const walk = (shape: any, t: string) => { for (const [k, r] of Object.entries<any>(shape ?? {})) {
    if (TECH.has(k)) continue; // folded away under "more"
    read++; if (!FIELD[k]) raw.add(`${t}.${k}`);
    const s = inner(r); if (s?.def?.type === "enum") for (const o of s.options) { read++; if (choiceName(k, o) === o) raw.add(`${t}.${k}=${o}`); }
    const e = s?.def?.type === "array" ? inner(s.def.element) : null; if (e?.shape) walk(e.shape, t);
  } };
  for (const [t, d] of Object.entries<any>(defs)) walk(d.props?.shape, t);
  ok(read > 500 && !raw.size, `every block, setting and choice in the editor has a plain name (${[...raw].slice(0, 12).join(", ") || `${read} read`})`);
}

// what fifty made-up people wrote (scripts/test/people.data.ts), held here where it is quick
{
  const list = (t: string) => parseOffers(t).map((o) => `${o.group ? o.group + ">" : ""}${o.name}=${o.price ?? ""}`).join("|");
  ok(list("珍珠奶茶18元 杨枝甘露25元 柠檬茶15元") === "珍珠奶茶=18元|杨枝甘露=25元|柠檬茶=15元", "several things on one line are a line each, not one long name");
  ok(list("6寸 198-258元\n甜品台 面议\n味玉 +150円") === "6寸=198-258元|甜品台=面议|味玉=+150円", "a range, a price on request and an extra are prices, not part of the name");
  ok(list("Bread\nSourdough $8\nRye $7.50\nPastries\nCroissant $4\nRoll $5") === "Bread>Sourdough=$8|Bread>Rye=$7.50|Pastries>Croissant=$4|Pastries>Roll=$5", "bare headings over priced lines are headings");
  ok(list("劳动纠纷\n合同审查 2000元/份\n离婚与继承") === "劳动纠纷=|合同审查=2000元/份|离婚与继承=", "… and a service without a price among others is a service");
  ok(parseOffers(Array.from({ length: 60 }, (_, i) => `菜${i} ${i + 10}元`).join("\n")).length === 60, "a menu of sixty dishes loses none");
  { const { lint: check } = await import("../../src/engine/lint"), menu = (heads: number) => parseOffers(Array.from({ length: 80 }, (_, i) => (heads && i % 4 === 0 ? `【类${i}】\n` : "") + `菜${i} ${i + 10}元`).join("\n"));
    const bad = [0, 1].flatMap((h) => check(compose("川菜馆的网站", samples, { facts: { name: "辣得好", offers: menu(h) } }).spec).filter((x) => x.severity === "error").map((x) => x.message));
    ok(bad.length === 0, `the longest menu the intake takes is one the page may hold, with headings and without (${bad[0] ?? "no errors"})`); }
  ok(readFacts("奶茶店官网 珍珠奶茶18元 柠檬茶15元").offers?.[0].name === "珍珠奶茶" && readFacts("修车的 换机油200 补胎50 洗车30").offers?.length === 3, "a list inside the sentence is read, without the words about the site");
  ok(["咖啡店官网 预算2000 人均50", "餐厅官网 座位20 面积80", "咖啡店官网，人均 50 元，预算 2000 元"].every((t) => !readFacts(t).offers), "a budget, a figure per head and a count of seats are nobody's price list");
  ok(readFacts("健身房官网，24小时营业").hours === "24小时营业" && readFacts("花店網站，台北市大安區").address === "台北市大安區", "round the clock is hours, a district is a place");
  ok(factsFromText("💅小满美甲💅\n电话：0571-0000-0000").facts.name === "小满美甲" && factsFromText("さくら整体院\n9:00〜19:00").facts.name === "さくら整体院", "the name on top of a pasted listing is read as the name");
  ok(understand("搬家公司网站", {}).questions.some((q) => q.key === "phone") && !understand("a SaaS landing page", {}).questions.some((q) => q.key === "phone"), "everybody but a product is asked for a phone");
  ok(understand("Landing page for an app", { goal: "get" }).questions.some((q) => q.key === "link"), "“download or try” brings the question where to");
  ok(isGuess(compose("农场", samples)) && !forWork("农场") && forWork("员工请假审批的页面") && !isGuess(compose("库存管理", samples)), "words that name no page are told from a page to work in");
  ok(["加一个地图", "把电话改成 123", "add a map", "地図を追加して", "quita el menú"].every(asksChange) && !["咖啡店的网站", "a website for a bakery", "改做一个牙科诊所的网站", "换成库存管理页面", "change to an inventory dashboard"].some(asksChange), "words about the page on screen are told from a request for another page");
  ok(["颜色太艳了", "too bright colours", "换个颜色"].every((t) => findComplaints(t).some((c) => c.id === "clashing")) && ["好丑", "muy feo", "I don't like it"].every((t) => findComplaints(t).some((c) => c.id === "ugly")) && findComplaints("字体太丑了").map((c) => c.id).join() === "cheap-type" && ["too plain", "太素了", "地味"].every((t) => findComplaints(t)[0]?.id === "plain"), "plain dislike is heard, and what is disliked is told apart");
  const { autoPack } = await import("../../src/theme/styles");
  ok(["农场网站", "tutor website", "搬家公司网站"].every((t) => ["swiss", "editorial", "washi", "nature", "bento", "material", "riso", "bauhaus"].includes(autoPack(t).id)), "a trade nobody knows gets a look that suits anybody");
}

// a fact given on the page itself goes where it would have been, and leaves the rest of the page alone
{
  const { fillGap } = await import("../../src/engine/fill"), { lint: check } = await import("../../src/engine/lint");
  const ask = "咖啡店的官网", start = compose(ask, samples, { facts: { offers: [{ name: "手冲", price: "38元" }] } }).spec;
  const mine = { ...start, elements: Object.fromEntries(Object.entries(start.elements).map(([k, e]) => [k, e.type === "PriceMenu" ? { ...e, props: { ...e.props, title: "我改过的标题" } } : e])) };
  const put = (s: typeof start, k: Parameters<typeof fillGap>[2], v: string) => fillGap(s, ask, k, v)!;
  const done = [["name", "青叶咖啡"], ["phone", "03-0000-0000"], ["hours", "8:00–18:00"], ["address", "三轩茶屋 2-14-3"], ["about", "自家烘焙"]].reduce((s, [k, v]) => put(s, k as never, v), mine), all = Object.values(done.elements), text = JSON.stringify(all);
  const site = all.find((e) => e.type === "Site")!, acts = all.find((e) => e.type === "Hero")!.props.actions as { href: string }[];
  ok(text.includes("我改过的标题") && all.filter((e) => e.type === "PriceMenu").length === 1 && all.filter((e) => e.type === "StoreLocation").length === 1 && !text.includes("店名写在这里"), "what was changed by hand stays, and three facts about the place share one block");
  ok(acts.filter((a) => a.href.startsWith("tel:")).length === 1 && (site.props.nav as { href: string }[]).some((n) => n.href === "#visit") && site.children.every((k) => done.elements[k]) && check(done).filter((x) => x.severity === "error").length === 0, "the phone is one button, the new part is in the menu, and the page has no errors");
  const { stillMissing } = await import("../../src/engine/intake"), app = "记账 App 的落地页", bare = compose(app, samples, { facts: { name: "小账本", goal: "get" } }).spec, linked = fillGap(bare, app, "link", "https://example.org/get")!, listed = fillGap(linked, app, "offers", "记一笔\n看月报\n导出表格")!;
  const heads = (s: typeof start) => Object.values(s.elements).filter((e) => e.type === "Hero" || e.type === "Site").map((e) => (e.type === "Site" ? e.props.ctaHref : (e.props.actions as { href: string; primary?: boolean }[]).filter((a) => a.primary).map((a) => a.href).join()));
  ok(heads(linked).every((x) => x === "https://example.org/get") && heads(listed).every((x) => x === "https://example.org/get") && stillMissing(["link", "offers"], listed.elements).length === 0, "a link given on the page is where both main buttons go, and a list of what an app does counts as given");
  const empty = { ...linked, elements: { ...linked.elements, m: { type: "Section", props: {}, children: ["mr"] }, mr: { type: "Row", props: { spans: [12] }, children: ["mm"] }, mm: { type: "PriceMenu", props: blankProps("PriceMenu", samples), children: [] } } }, met = fillGap(empty, app, "offers", "记一笔\n看月报\n导出表格")!;
  ok(JSON.stringify(met.elements.mm.props).includes("导出表格") && stillMissing(["offers"], met.elements).length === 0, "an empty price list added by hand takes the list, prices or none");
  const { styleById: pack } = await import("../../src/theme/styles"), plan = pack("bento")!.plan, order = (first: "hours" | "offers") => { const one = compose(ask, samples, { facts: {}, plan }).spec, v = { hours: "8:00–18:00", offers: "手冲 38元" }, s = [first, first === "hours" ? "offers" : "hours"].reduce((x, k) => fillGap(x, ask, k as "hours", v[k as "hours"], plan)!, one); return s.elements[s.root].children.map((k) => s.elements[k].props.id).filter(Boolean).join(); };
  ok(order("hours") === "visit,offers" && order("offers") === "visit,offers", `a part goes where the style puts it, whichever is given first (${order("hours")} / ${order("offers")})`);
  const cards = compose("App 的落地页，三个特性卡片", samples, { facts: { name: "X" } }).spec, wrote = fillGap(cards, "App 的落地页，三个特性卡片", "offers", "记一笔\n看月报\n导出表格")!, said = JSON.stringify(wrote.elements);
  ok(!said.includes("写在这里") && !said.includes("用一句话写它") && said.includes("看月报") && Object.values(wrote.elements).filter((e) => e.type === "FeatureList").length === 1 && Object.keys(cards.elements).every((k) => wrote.elements[k]), "cards left as gaps give way to what is given, never stand beside it");
  const priced = fillGap(cards, "App 的落地页，三个特性卡片", "offers", "月付 12 元\n年付 98 元")!, ids = priced.elements[priced.root].children.map((k) => priced.elements[k].props.id).filter(Boolean) as string[];
  ok(JSON.stringify(priced.elements).includes("98 元") && ids.includes("features") && ids.includes("offers") && new Set(ids).size === ids.length && stillMissing(["offers"], priced.elements).length === 0, `prices given beside cards still to be written: both stand, each under its own name (${ids.join()})`);
  const picked = compose("一个网站\ncafe", samples, { facts: { name: "X", trade: "cafe" } }).spec; // the front door hands the trade picked there on in the request itself (Start.tsx `request`)
  { const ask = "一个记账软件的官网", both = "拍小票记账\n按月对账\n导出表格\n月付 12 元", ids = (x: any) => x.elements[x.root].children.map((c: string) => x.elements[c].props.id).filter(Boolean).join(), says = (x: any, t: string) => JSON.stringify(Object.values(x.elements).filter((e: any) => e.type === t));
    const made = compose(ask, samples, { facts: { name: "X", offers: parseOffers(both) } }).spec, put = fillGap(compose(ask, samples, { facts: { name: "X" } }).spec, ask, "offers", both)!;
    ok([made, put].every((x) => ids(x).includes("features,offers") && says(x, "FeatureList").includes("按月对账") && !says(x, "PriceMenu").includes("按月对账") && says(x, "PriceMenu").includes("12")), `a product told with what it does and what it costs shows them as two parts, made at once or filled in later (${ids(made)} / ${ids(put)})`);
    const read = (t: string) => (readFacts(t).offers ?? []).map((o) => o.name + (o.price ?? "")).join("|");
    ok(read("一个记账软件的官网，名字叫小账本。功能：拍小票记账，按月对账，导出表格。") === "拍小票记账|按月对账|导出表格" && read("A website for an expense app called Ledgerly. Features: scan receipts, monthly summaries and spreadsheet export.") === "scan receipts|monthly summaries|spreadsheet export" && read("家計簿アプリの公式サイト。機能：レシート撮影、月ごとの集計、表への書き出し。") === "レシート撮影|月ごとの集計|表への書き出し" && read("Sitio web de una app de gastos. Funciones: escanear recibos, resumen mensual, exportar a hoja de cálculo.") === "escanear recibos|resumen mensual|exportar a hoja de cálculo", `what a product does, listed in the request, is read word for word (${read("一个记账软件的官网。功能：拍小票记账，按月对账，导出表格。")})`);
    ok(read("牙科诊所的网站，功能：在线预约、地图、会员") === "" && read("一个记账软件的官网，要好看，简单，大气") === "" && read("一家理发店的官网。服务：剪发，染发，烫发") === "剪发|染发|烫发", "a wish about a place's page is not something it sells; its services are");
    ok(read("A website for a design studio. Services: Logo £2,000, Packaging £3,000, Website £5,000.") === "Logo£2,000|Packaging£3,000|Website£5,000" && read("A product website. Features: Android support, yearly reports, and spreadsheet export.") === "Android support|yearly reports|spreadsheet export" && read("一个设计软件的官网。功能：和风模板，自动排版，以及导出") === "和风模板|自动排版|导出", "listed things keep their own words: a comma inside a number and a word that begins like “and” are left alone");
    ok(read("A website for a design studio. Services: Logo £200, Packaging £300, Website £500.") === "Logo£200|Packaging£300|Website£500" && read("设计工作室的网站。服务：标志 2000 元，包装，网站") === "包装|网站|标志2000 元", `a listed thing with a price is there once, in any currency the price list knows (${read("A website for a design studio. Services: Logo £200, Packaging £300, Website £500.")} / ${read("设计工作室的网站。服务：标志 2000 元，包装，网站")})`);
    const shop = compose("设计工作室的网站", samples, { facts: { name: "X", offers: parseOffers("标志\n包装\n网站\n咨询 5000 元") } }).spec; ok(!says(shop, "FeatureList").includes("标志") && says(shop, "PriceMenu").includes("包装"), "a studio's services stay in one list, priced or not"); }
  ok(Object.values(fillGap(picked, "一个网站\ncafe", "offers", "手冲\n拿铁\n司康")!.elements).some((e) => e.type === "PriceMenu"), "the trade picked at the front door still decides how the list is set");
  ok(stillMissing(["offers"], compose("App 的落地页，三个特性卡片", samples, { facts: { name: "X" } }).spec.elements).length === 1, "… while feature cards left as gaps do not");
  ok(fillGap(start, ask, "phone", "没有") === null && fillGap(start, ask, "offers", "  ") === null && JSON.stringify(start) === JSON.stringify(compose(ask, samples, { facts: { offers: [{ name: "手冲", price: "38元" }] } }).spec), "what cannot be used is refused, and the page handed in is not touched");
}

if (fails) { console.log(`\n✗ compose: ${fails} failed`); process.exit(1); }
console.log("\n✓ compose");
