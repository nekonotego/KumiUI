/**
 * 门店包 Store pack — the page a small shop puts online: what it sells and for how much, when it is open, how to get there.
 *   components  PriceMenu (价目表), OpeningHours (营业时间，标出今天), StoreLocation (地址、电话、怎么走)
 *   scene       "store" 店铺主页, matched by: 店铺主页 / 门店主页 / 实体店 / 咖啡店 / 面包店 / 店舗ページ …
 *               (booking a time stays with the built-in 顾客预约 scene; this one is the shop's front page)
 *   rules       STORE01 价格要写 · STORE02 营业时间要写全 7 天 · STORE03 地址和电话
 * Checked with `npm run pack:check -- store`.
 */
import { useEffect, useState } from "react";
import { z } from "zod";
import { registerPack } from "../../src/kit";
import { Frame, Empty } from "../../src/components/shared";
import { txt } from "../../src/lib/data";
import type { Recipe } from "../../src/engine/recipes";

/* ───────────────────────── PriceMenu ───────────────────────── */
type MenuItem = { name: string; price?: string | null; note?: string | null; tag?: string | null };
type MenuGroup = { name: string; items: MenuItem[] };
type PMProps = { title: string; groups: MenuGroup[]; note?: string | null };

function PriceMenu({ props }: { props: PMProps }) {
  const groups = (props.groups ?? []).filter((g) => g && g.name).map((g) => ({ ...g, items: (g.items ?? []).filter((it) => it && it.name) })).filter((g) => g.items.length);
  return (
    <Frame title={props.title}>
      {groups.length ? (
        <div className="st-menu">
          {groups.map((g, gi) => (
            <section key={`${g.name}-${gi}`} aria-label={g.name}>
              {groups.length > 1 ? <h3>{g.name}</h3> : null}
              <ul>
                {g.items.map((it, i) => (
                  <li key={`${it.name}-${i}`}>
                    <span className="st-name">
                      {it.name}
                      {it.tag ? <em>{it.tag}</em> : null}
                      {it.note ? <small>{it.note}</small> : null}
                    </span>
                    <span className="num st-price">{txt(it.price)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {props.note ? <p className="st-note">{props.note}</p> : null}
        </div>
      ) : (
        <Empty text="还没有价目" next="把卖的东西和价格写上，顾客最先看这一块。" />
      )}
    </Frame>
  );
}

/* ───────────────────────── OpeningHours ───────────────────────── */
type Day = { day: string; open?: string | null; close?: string | null; closed?: boolean | null };
type OHProps = { title: string; days: Day[]; exceptions?: { date: string; text: string }[] | null; timezone?: string | null };
const HM = /^([01]?\d|2[0-3]):[0-5]\d$/;
const mins = (s: string) => Number(s.split(":")[0]) * 60 + Number(s.split(":")[1]);

/** today's index (0 = Monday) and minutes since midnight, in the shop's time zone when it is given */
function nowAt(tz?: string | null): { d: number; m: number } {
  const at = new Date();
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz || undefined, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(at);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    const d = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday"));
    return { d: d < 0 ? (at.getDay() + 6) % 7 : d, m: Number(get("hour")) * 60 + Number(get("minute")) };
  } catch {
    return { d: (at.getDay() + 6) % 7, m: at.getHours() * 60 + at.getMinutes() };
  }
}

function OpeningHours({ props }: { props: OHProps }) {
  const days = (props.days ?? []).filter((d) => d && d.day).slice(0, 7);
  const [now, setNow] = useState(() => nowAt(props.timezone));
  useEffect(() => {
    const t = setInterval(() => setNow(nowAt(props.timezone)), 60_000);
    return () => clearInterval(t);
  }, [props.timezone]);
  if (!days.length) return <Frame title={props.title}><Empty text="还没有写营业时间" next="写上每天几点开门、几点关门，休息日也写出来。" /></Frame>;
  const valid = (d: Day) => !d.closed && !!d.open && !!d.close && HM.test(d.open) && HM.test(d.close);
  // only say "open now" when the week is complete and today's hours are readable; otherwise just mark today
  const today = days.length === 7 ? days[now.d] : undefined;
  const status = today ? (valid(today) ? (now.m >= mins(today.open!) && now.m < mins(today.close!) ? "open" : "closed") : today.closed ? "closed" : null) : null;
  const exc = (props.exceptions ?? []).filter((e) => e && e.date && e.text).slice(0, 6);
  return (
    <Frame title={props.title} meta={status ? <span className="st-status" data-open={status === "open" || undefined}>{status === "open" ? "现在营业中" : "现在不营业"}</span> : null}>
      <table className="st-hours">
        <caption className="k-sr">每天的营业时间{props.timezone ? `（${props.timezone} 时间）` : ""}</caption>
        <tbody>
          {days.map((d, i) => (
            <tr key={`${d.day}-${i}`} aria-current={days.length === 7 && i === now.d ? "date" : undefined}>
              <th scope="row">{d.day}{days.length === 7 && i === now.d ? <span className="st-today">今天</span> : null}</th>
              <td className="num">{d.closed ? "休息" : d.open || d.close ? `${txt(d.open)}–${txt(d.close)}` : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {exc.length ? (
        <ul className="st-exc" aria-label="特别营业安排">
          {exc.map((e, i) => <li key={`${e.date}-${i}`}><b className="num">{e.date}</b>{e.text}</li>)}
        </ul>
      ) : null}
    </Frame>
  );
}

/* ───────────────────────── StoreLocation ───────────────────────── */
type SLProps = { title: string; address?: string | null; phone?: string | null; transit?: string[] | null; parking?: string | null; mapUrl?: string | null };
const safeUrl = (u?: string | null) => (u && /^https:\/\/[^\s"'<>]+$/i.test(u) ? u : null);

function StoreLocation({ props }: { props: SLProps }) {
  const address = props.address?.trim();
  const phone = props.phone?.trim();
  const transit = (props.transit ?? []).filter((t) => typeof t === "string" && t.trim()).slice(0, 6);
  if (!address && !phone && !transit.length) return <Frame title={props.title}><Empty text="还没有写地址" next="写上地址和电话，顾客才找得到、联系得上。" /></Frame>;
  // the map is a link, not an embedded frame: no third-party script on the page, and it opens in the visitor's own map app
  const map = safeUrl(props.mapUrl) ?? (address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null);
  const tel = phone ? phone.replace(/[^\d+]/g, "") : "";
  return (
    <Frame title={props.title}>
      <dl className="st-loc">
        {address ? <><dt>地址</dt><dd>{address}{map ? <> <a href={map} target="_blank" rel="noopener noreferrer">在地图上看<span className="k-sr">（新窗口）</span></a></> : null}</dd></> : null}
        {phone ? <><dt>电话</dt><dd>{tel ? <a className="num" href={`tel:${tel}`}>{phone}</a> : phone}</dd></> : null}
        {transit.length ? <><dt>怎么走</dt><dd><ul>{transit.map((t, i) => <li key={`${t}-${i}`}>{t}</li>)}</ul></dd></> : null}
        {props.parking ? <><dt>停车</dt><dd>{props.parking}</dd></> : null}
      </dl>
    </Frame>
  );
}

const css = `
.st-menu section + section { margin-top: 16px; }
.st-menu h3 { margin: 0 0 4px; font-size: var(--fs-sm); color: var(--text-2); font-weight: 600; }
.st-menu ul { list-style: none; margin: 0; padding: 0; }
.st-menu li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 16px; align-items: baseline; padding: 8px 0; border-bottom: var(--hairline); }
.st-name { font-size: var(--fs-md); color: var(--text-1); overflow-wrap: anywhere; }
.st-name em { font-style: normal; font-size: var(--fs-xs); color: var(--text-accent); margin-left: 8px; }
.st-name small { display: block; font-size: var(--fs-sm); color: var(--text-2); }
.st-price { font-size: var(--fs-md); color: var(--text-1); overflow-wrap: anywhere; text-align: right; }
.st-note { margin: 12px 0 0; font-size: var(--fs-sm); color: var(--text-2); }
.st-hours { width: 100%; border-collapse: collapse; }
.st-hours th, .st-hours td { padding: 8px 0; border-bottom: var(--hairline); font-size: var(--fs-md); color: var(--text-1); text-align: left; font-weight: 400; }
.st-hours td { text-align: right; }
.st-hours tr[aria-current] th, .st-hours tr[aria-current] td { font-weight: 600; }
.st-today { margin-left: 8px; font-size: var(--fs-xs); color: var(--text-accent); }
.st-status { font-size: var(--fs-sm); color: var(--text-2); }
.st-status[data-open] { color: var(--pos); }
.st-exc { list-style: none; margin: 12px 0 0; padding: 0; font-size: var(--fs-sm); color: var(--text-2); }
.st-exc li { padding: 4px 0; overflow-wrap: anywhere; }
.st-exc b { margin-right: 8px; color: var(--text-1); font-weight: 500; }
.st-loc { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px 16px; margin: 0; font-size: var(--fs-md); color: var(--text-1); }
.st-loc dt { color: var(--text-2); font-size: var(--fs-sm); }
.st-loc dd { margin: 0; overflow-wrap: anywhere; }
.st-loc ul { list-style: none; margin: 0; padding: 0; }
.st-loc a { color: var(--text-accent); text-decoration: underline; text-underline-offset: 2px; }
`;
if (typeof document !== "undefined" && !document.getElementById("pack-store-css")) {
  const st = document.createElement("style");
  st.id = "pack-store-css";
  st.textContent = css;
  document.head.appendChild(st);
}

/* ───────────────────────── scene ───────────────────────── */
const store: Recipe<Record<string, never>> = {
  id: "store",
  label: "店铺主页",
  icon: "globe",
  kind: "content",
  needsIntent: true,
  keywords: /(店铺主页|门店主页|店铺首页|门店页面|店铺页面|实体店|小店主页|咖啡店|面包店|甜品店|花店|书店|杂货店|store page|shop page|storefront page|店舗ページ|お店のページ|カフェのページ)/i,
  select: () => ({}),
  build(b, _s, intent = "") {
    const cafe = /(咖啡|甜品|面包|カフェ|cafe|coffee|bakery)/i.test(intent);
    const menu = b.el("PriceMenu", cafe
      ? { title: "价目表", groups: [
          { name: "咖啡", items: [{ name: "手冲 今日豆子", price: "¥ 650", tag: "推荐" }, { name: "拿铁", price: "¥ 580", note: "可换燕麦奶 +¥ 50" }, { name: "美式", price: "¥ 480" }] },
          { name: "点心", items: [{ name: "肉桂卷", price: "¥ 420" }, { name: "司康", price: "¥ 380", note: "每天 11 点出炉" }] },
        ], note: "价格含税。可以外带。" }
      : { title: "价目表", groups: [
          { name: "常用", items: [{ name: "基础项目", price: "¥ 4,000" }, { name: "标准项目", price: "¥ 6,500", tag: "最多人选" }] },
          { name: "加项", items: [{ name: "加长 30 分钟", price: "¥ 2,500" }, { name: "上门服务", price: "面议", note: "先打电话确认地区" }] },
        ], note: "价格含税。" });
    const week = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
    const hours = b.el("OpeningHours", {
      title: "营业时间",
      days: week.map((day, i) => (i === 1 ? { day, closed: true } : { day, open: cafe ? "08:00" : "10:00", close: i >= 5 ? "18:00" : "20:00" })),
      exceptions: [{ date: "12/31–1/3", text: "新年休息" }],
      timezone: "Asia/Tokyo",
    });
    const where = b.el("StoreLocation", {
      title: "怎么来",
      address: "东京都 世田谷区 三轩茶屋 2-14-3 1 楼",
      phone: "03-1234-5678",
      transit: ["东急田园都市线 三轩茶屋站 南口，走 3 分钟", "巴士 三轩茶屋站 下车，走 1 分钟"],
      parking: "没有停车场，附近有投币停车场。",
    });
    const faq = b.el("Accordion", { title: "常见问题", items: cafe
      ? [{ q: "可以用电脑吗？", a: "可以，有插座。周末中午人多的时候请让一让。" }, { q: "可以带宠物吗？", a: "外面的座位可以。" }]
      : [{ q: "要预约吗？", a: "不用，直接来也可以。预约的客人优先。" }, { q: "能刷卡吗？", a: "可以用信用卡和交通卡。" }] });
    return b.el("Page", { title: "店铺主页", subtitle: "价格、营业时间和地址" }, [b.row([7, menu], [5, hours]), b.row([5, where], [7, faq])]);
  },
};

const wk = z.object({ day: z.string(), open: z.string().nullish(), close: z.string().nullish(), closed: z.boolean().nullish() });

registerPack({
  id: "store",
  name: "门店包",
  version: "0.1.0",
  license: "MIT",
  description: "小店的主页：价目表、营业时间（标出今天，显示现在是否营业）、地址和怎么走。",
  components: {
    PriceMenu: {
      props: z.object({
        title: z.string(),
        groups: z.array(z.object({ name: z.string(), items: z.array(z.object({ name: z.string(), price: z.string().nullish(), note: z.string().nullish(), tag: z.string().max(8).nullish() })).max(40) })).max(8),
        note: z.string().nullish(),
      }),
      description: "A shop's price list, grouped (drinks / food, services / add-ons). Prices are text so '面议' or '¥ 4,000~' work.",
      meta: { group: "detail", useWhen: "what a shop sells and for how much", avoidWhen: "product catalogs with stock and filters (use DataTable); plans to compare (use PlanPicker)", span: { min: 4, ideal: 7 } },
      impl: PriceMenu,
    },
    OpeningHours: {
      props: z.object({ title: z.string(), days: z.array(wk).max(7), exceptions: z.array(z.object({ date: z.string(), text: z.string() })).max(6).nullish(), timezone: z.string().nullish() }),
      description: "Opening hours Monday→Sunday, today highlighted, 'open now' in the shop's own time zone, plus holiday exceptions.",
      meta: { group: "detail", useWhen: "a shop, clinic or office that people visit", avoidWhen: "bookable time slots (use BookingSlots)", span: { min: 3, ideal: 5 } },
      impl: OpeningHours,
    },
    StoreLocation: {
      props: z.object({ title: z.string(), address: z.string().nullish(), phone: z.string().nullish(), transit: z.array(z.string()).max(6).nullish(), parking: z.string().nullish(), mapUrl: z.string().nullish() }),
      description: "Address with a map link (no embedded map), a tap-to-call phone, how to get there and parking.",
      meta: { group: "detail", useWhen: "telling visitors where the shop is and how to reach it", avoidWhen: "a list of many branches (use DataTable)", span: { min: 4, ideal: 5 } },
      impl: StoreLocation,
    },
  },
  recipes: [store],
  rules: [
    {
      id: "STORE01",
      title: "价目表要写价格",
      level: "warn",
      check: ({ elements, report }) => elements
        .filter(([, e]) => e.type === "PriceMenu" && ((e.props.groups as MenuGroup[]) ?? []).some((g) => (g?.items ?? []).some((it) => !it?.price)))
        .forEach(([k]) => report(k, "有项目没写价格。顾客最先看价格，写上数字，或者写“面议”。")),
    },
    {
      id: "STORE02",
      title: "营业时间要写全一周",
      level: "warn",
      check: ({ elements, report }) => elements
        .filter(([, e]) => e.type === "OpeningHours")
        .forEach(([k, e]) => {
          const days = (e.props.days as Day[]) ?? [];
          if (days.length !== 7) report(k, `营业时间只写了 ${days.length} 天。七天都写上，休息日写“休息”，顾客才不会白跑一趟。`);
          else if (days.some((d) => !d?.closed && (!d?.open || !d?.close || !HM.test(d.open) || !HM.test(d.close)))) report(k, "有一天的时间没写清楚。用 10:00 这样的格式，休息日设成休息。");
        }),
    },
    {
      id: "STORE03",
      title: "要有地址和电话",
      level: "warn",
      check: ({ elements, report }) => {
        const loc = elements.filter(([, e]) => e.type === "StoreLocation");
        const shop = elements.some(([, e]) => e.type === "PriceMenu" || e.type === "OpeningHours");
        if (shop && !loc.length) report(elements[0]?.[0] ?? "root", "店铺页面上没有地址和电话。加一个“怎么来”的区块。");
        loc.filter(([, e]) => !e.props.address || !e.props.phone).forEach(([k]) => report(k, "地址或电话没写。两样都写上，顾客才找得到、联系得上。"));
      },
    },
  ],
});
