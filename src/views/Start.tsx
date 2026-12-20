/**
 * 首页 = the product's front door: say what you want, see what was heard, answer the few questions that change the
 * page, watch the page take shape, then open it. The preview on the right is the real output of the composer, drawn
 * with the catalog's own components: the page explains the product by being it.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { compose } from "../engine/compose";
import { lint } from "../engine/lint";
import { factsFromText, missingLabel, parseOffers, parsePeople, understand, wantsSite, type Facts, type Goal, type Question } from "../engine/intake";
import type { Trade } from "../theme/trades";
import { choosePalette, palettes, paletteVars, type Palette } from "../theme/palettes";
import { LIBRARY, type LibraryPalette } from "../theme/library";
import { ensureFonts, typeById } from "../theme/type";
import { paletteOptions } from "../engine/brief";
import type { Row } from "../engine/infer";
import { Thumb } from "./Thumb";
import { homeSpec } from "./homeSpec";
import { BRAND } from "../theme/brand";
import { demoSpec } from "./Gallery";
import { ZH } from "./galleryCopy";
import { defs } from "../catalog/defs";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { isLatin, UI_LANG, trIn } from "../i18n/ui";
const tr = trIn("views");

type Go = (v: "gate" | "pricing" | "gallery" | "projects") => void;
const EXAMPLES: string[] = [tr("一家咖啡店的官网"), tr("牙科诊所的网站，可以在线预约"), tr("摄影工作室的作品集网站"), tr("电商订单后台"), tr("客服工单，要搜索和分页"), tr("SaaS 订阅指标")];
// a chosen trade is added to the request as a word the trade table reads, so the palette and layout follow it
// i18n-skip-start
const TRADE_WORD: Partial<Record<Trade, string>> = { "consumer-product": "brand", devtool: "developer", ai: "AI", fintech: "fintech" };
// i18n-skip-end
const SITE = tr("网站");
const MAX_PHOTOS = 6;
const LIST = isLatin(UI_LANG) ? ", " : "、";

/** made-up businesses for the pictures on this page, marked as examples wherever they are shown. The photos are CC0 (see public/demo/NOTICE.md). */
const pic = (name: string, alt: string) => ({ src: `./demo/${name}.webp`, alt });
const DEMOS: { label: string; intent: string; facts: Facts }[] = [
  { label: tr("咖啡店"), intent: tr("一家咖啡店的官网"), facts: { name: tr("青叶咖啡"), about: tr("三轩茶屋的自家烘焙咖啡店，每天现烤。"), goal: "visit", offers: [{ group: tr("咖啡"), name: tr("手冲 今日豆子"), price: "¥650", note: tr("每天换一支豆，问吧台今天是哪支。") }, { group: tr("咖啡"), name: tr("拿铁"), price: "¥580" }, { group: tr("咖啡"), name: tr("冰美式"), price: "¥520" }, { group: tr("咖啡"), name: tr("抹茶拿铁"), price: "¥620" }, { group: tr("吃的和带走的"), name: tr("肉桂卷"), price: "¥420", note: tr("早上出炉，卖完为止。") }, { group: tr("吃的和带走的"), name: tr("松饼，两片"), price: "¥780" }, { group: tr("吃的和带走的"), name: tr("自家烘焙咖啡豆 200 克"), price: "¥1,600" }], hours: tr("周三至周一 8:00–20:00，周二休息"), address: tr("东京都世田谷区三轩茶屋 2-14-3"), phone: "03-1234-5678",
    images: [pic("cafe-pour", tr("手冲咖啡的吧台")), pic("cafe-beans", tr("手里捧着的生豆")), pic("cafe-plate", tr("窗边的一盘松饼")), pic("cafe-lamp", tr("店里的一盏暖灯"))] } },
  { label: tr("牙科诊所"), intent: tr("牙科诊所的网站，可以在线预约"), facts: { name: tr("枫叶牙科"), about: tr("一般牙科和儿童牙科，周六也看诊。"), goal: "book", offers: [{ name: tr("初诊检查"), price: "¥3,300", note: tr("含 X 光和口腔检查，约 40 分钟。") }, { name: tr("洗牙"), price: "¥5,500" }, { name: tr("儿童涂氟"), price: "¥2,200" }, { name: tr("牙齿美白，一次"), price: "¥16,500" }], people: [{ name: tr("枫 真理子"), role: tr("院长，一般牙科"), note: tr("周一到周五看诊。") }, { name: tr("森 健太"), role: tr("儿童牙科"), note: tr("周三、周六看诊。") }, { name: tr("小林 由纪"), role: tr("洁牙师") }], hours: tr("周一至周六 9:30–18:30"), address: tr("横滨市青叶区美丽丘 1-5-2"), phone: "045-123-4567", images: [pic("studio-leaf", tr("候诊室里的一盆绿植"))] } },
  { label: tr("摄影工作室"), intent: tr("摄影工作室的作品集网站"), facts: { name: tr("北窗摄影"), about: tr("给小店和手艺人拍照：菜单、空间、人物。"), goal: "contact", offers: [{ name: tr("半天拍摄"), price: "¥48,000", note: tr("四小时，交 30 张修好的照片。") }, { name: tr("整天拍摄"), price: "¥88,000", note: tr("八小时，交 60 张修好的照片。") }, { name: tr("菜单拍摄，每道"), price: "¥3,000" }],
    images: [pic("studio-desk", tr("桌上的相机、笔记本和放大镜")), pic("studio-room", tr("挂着画和外套的小店一角")), pic("flower-vase", tr("白墙前的一瓶花")), pic("food-berries", tr("一格一格的草莓")), pic("flower-rose", tr("黑底上的一朵白玫瑰"))] } },
  { label: tr("花店"), intent: tr("一家花店的网站"), facts: { name: tr("晨露花店"), about: tr("每天早上进花，可以当天送到。"), goal: "buy", offers: [{ name: tr("当季花束"), price: "¥3,800" }, { name: tr("桌花"), price: "¥5,500" }, { name: tr("每周一束，订一个月"), price: "¥12,000" }, { name: tr("开业花篮"), price: "¥11,000" }, { name: tr("市内当天配送"), price: "¥800" }], hours: tr("每天 10:00–19:00"), address: tr("京都市中京区三条通 88"), phone: "075-123-4567",
    images: [pic("flower-frangi", tr("一簇鸡蛋花")), { ...pic("flower-vase", tr("白墙前的一瓶花")), of: tr("当季花束") }, { ...pic("flower-white", tr("带着水珠的白花")), of: tr("桌花") }, { ...pic("flower-yellow", tr("深色背景前的黄色雏菊")), of: tr("每周一束，订一个月") }] } },
  { label: tr("民宿"), intent: tr("湖边民宿的网站，可以预约"), facts: { name: tr("湖畔小屋"), about: tr("湖边的四间房，带早餐，可以借独木舟。"), goal: "book", offers: [{ name: tr("双人房，一晚"), price: "¥18,000", note: tr("含早餐。") }, { name: tr("四人房，一晚"), price: "¥28,000", note: tr("含早餐。") }, { name: tr("整栋，一晚"), price: "¥62,000", note: tr("最多十人。") }], address: tr("长野县北安昙郡 湖畔 12"), phone: "0261-12-3456",
    images: [pic("stay-lake", tr("湖边的木屋和倒影")), pic("stay-canoe", tr("码头上的红色独木舟")), pic("stay-pier", tr("伸向湖面的木栈桥")), pic("stay-cabin", tr("雪夜里亮着灯的小屋"))] } },
  { label: tr("汉堡店"), intent: tr("一家汉堡店的官网"), facts: { name: tr("炭火汉堡"), about: tr("现点现煎，薯条是自己切的。"), goal: "visit", offers: [{ group: tr("汉堡"), name: tr("招牌牛肉堡"), price: "¥1,280", note: tr("150 克牛肉饼，炭火煎。") }, { group: tr("汉堡"), name: tr("双层芝士堡"), price: "¥1,580" }, { group: tr("配菜和喝的"), name: tr("手切薯条"), price: "¥480" }, { group: tr("配菜和喝的"), name: tr("洋葱圈"), price: "¥420" }, { group: tr("配菜和喝的"), name: tr("自制柠檬苏打"), price: "¥380" }, { group: tr("配菜和喝的"), name: tr("奶昔"), price: "¥620" }], hours: tr("每天 11:30–22:00"), address: tr("大阪市北区中崎町 3-2"), phone: "06-1234-5678",
    images: [pic("food-burger", tr("木板上的汉堡和薯条"))] } }, // only pictures of this shop: limes and apricots said nothing about a burger shop
];
// each example wears a different palette, typeface and first screen from the library, to show the range a person can pick from
const LOOKS: Record<number, { palette: string; hero: string; type?: string }> = {
  0: { palette: "lib-moss-sand", hero: "place", type: "playfair" }, 1: { palette: "lib-teal-on-paper", hero: "photo" }, 2: { palette: "lib-warm-black-gold", hero: "triptych", type: "archivo" },
  3: { palette: "lib-blush-aubergine", hero: "collage", type: "maru" }, 4: { palette: "lib-bottle-green-gold", hero: "film", type: "marcellus" }, 5: { palette: "lib-mustard-field", hero: "product", type: "poster" },
};
const ALL_PALETTES: Palette[] = [...palettes, ...LIBRARY];
/** the page and its look for one example: a made-up business in its chosen look, or a back-office request in a dark working palette */
function example(i: number | undefined, intent: string, datasets: Record<string, Row[]>) {
  const d = i != null ? DEMOS[i] : null; const look = i != null ? LOOKS[i] : null;
  const base = ALL_PALETTES.find((x) => x.id === (look?.palette ?? "nightdesk")) ?? choosePalette(d ? "marketing" : "tool", intent);
  // an example may wear another type voice than its palette came with, to show the range
  const pal = look?.type ? { ...base, type: look.type, fonts: typeById(look.type).fonts } : base;
  const type = (pal as Partial<LibraryPalette>).type; if (type) ensureFonts(type);
  return { spec: compose(d?.intent ?? intent, datasets, d ? { facts: d.facts, hero: look?.hero } : {}).spec, style: paletteVars(pal) as CSSProperties, palette: pal.name };
}
const FREE_HEROES = ["collage", "triptych", "photo", "editorial"] as const;
const HERO_NAME: Record<(typeof FREE_HEROES)[number], string> = { collage: tr("拼贴"), triptych: tr("三联"), photo: tr("一张大图"), editorial: tr("文字主导") };
const TASKS: { label: string; demo?: number; intent?: string }[] = [{ label: tr("咖啡店"), demo: 0 }, { label: tr("民宿"), demo: 4 }, { label: tr("花店"), demo: 3 }, { label: tr("订单后台"), intent: tr("电商订单后台") }, { label: tr("预约申请"), demo: 1 }];
// what the wall of examples shows: five sites with pictures and two back-office pages
const WALL: { demo?: number; label?: string; intent?: string }[] = [{ demo: 0 }, { demo: 4 }, { demo: 2 }, { demo: 3 }, { demo: 5 }, { demo: 1 }];
// catalog components shown live on this page: [type, columns of 12]
const BENTO: [string, number][] = [["Cart", 5], ["BookingSlots", 4], ["Rating", 3], ["DataTable", 7], ["LineChart", 5], ["Kanban", 6], ["ChatThread", 3], ["GoalRing", 3], ["WeekCalendar", 7], ["PlanPicker", 5], ["Inbox", 4], ["Checklist", 4], ["Timeline", 4]];

/** a live page drawn to the width of its box */
function Live({ spec, style, density, ratio = 0.9, min = 420 }: { spec: Parameters<typeof Thumb>[0]["spec"]; style: CSSProperties; density?: string; ratio?: number; min?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  useEffect(() => {
    const el = box.current; if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setW(Math.max(240, Math.round(el.clientWidth))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return <div ref={box} className="start-live">{/* drawn at its real size, never scaled down: text in the proof must be as readable as text anywhere else */}
    <Thumb spec={spec} style={style} density={density} width={w} height={Math.round(Math.max(w * ratio, min))} pageWidth={w} /></div>;
}

/** the hero's stage: real pages for three kinds of business, switched by tabs */
function Stage({ datasets }: { datasets: Record<string, Row[]> }) {
  const [at, setAt] = useState(0);
  // three different jobs, so the stage shows more of the catalog than one price list: a shop's site, a back office, a booking flow
  const pages = useMemo(() => TASKS.map((t) => example(t.demo, t.intent ?? "", datasets)), [datasets]);
  return (
    <div className="start-stage">
      <div className="start-stage-bar" role="tablist" aria-label={tr("示例页面")}>
        {TASKS.map((d, i) => <button key={d.label} role="tab" aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}
          onKeyDown={(e) => { const n = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (n) { const j = (at + n + TASKS.length) % TASKS.length; setAt(j); (e.currentTarget.parentElement?.children[j] as HTMLElement | undefined)?.focus(); } }}>{d.label}</button>)}
        <span>{tr("示例 · 由 KumiUI 生成")}</span>
      </div>
      <div role="tabpanel" aria-label={TASKS[at].label} className="start-stage-body" tabIndex={0} key={at}><Live spec={pages[at].spec} style={pages[at].style} ratio={1.6} /></div>
    </div>
  );
}

/** sections arrive once as they scroll into view (nothing moves under reduced motion, and nothing is hidden without script) */
function useReveal() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current; if (!root || typeof IntersectionObserver === "undefined" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const els = [...root.querySelectorAll<HTMLElement>("[data-reveal]")];
    for (const el of els) if (el.getBoundingClientRect().top > innerHeight) el.dataset.reveal = "wait";
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { (e.target as HTMLElement).dataset.reveal = "in"; io.unobserve(e.target); } }, { rootMargin: "0px 0px -80px 0px" });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return ref;
}

/** a wall of example pages, each the composer's real output; opening one continues in the editor */
function Wall({ datasets, onOpen }: { datasets: Record<string, Row[]>; onOpen: (intent: string, facts?: Facts, look?: { palette: string; hero?: string; type?: string }) => void }) {
  const cards = useMemo(() => WALL.map((x) => { const d = x.demo != null ? DEMOS[x.demo] : null; const intent = d?.intent ?? x.intent!;
    return { label: d?.label ?? x.label!, intent, facts: d?.facts, look: x.demo != null ? LOOKS[x.demo] : undefined, ...example(x.demo, intent, datasets) }; }), [datasets]);
  return (
    <section className="start-wall" aria-labelledby="start-wl" data-reveal>
      <div className="start-head k-site"><h2 id="start-wl">{tr("一句话，就到这个程度")}</h2>
        <p>{tr("下面每一张都是 KumiUI 按一句话和几条事实拼出来的真实页面，不是效果图。店名、价目是示例，照片是公共领域的图片。六张用了配色库里六套不同的配色、字体和首屏排法，都可以换。")}</p></div>
      <ul>{cards.map((c) => (
        <li key={c.label}>
          <div className="start-wall-shot" aria-hidden="true" ref={(el) => { el?.setAttribute("inert", ""); }}>{/* a picture of the page: the button below is the way in */}<Thumb spec={c.spec} style={c.style} width={384} height={456} pageWidth={1152} /></div>
          <div className="start-wall-cap"><div><b>{c.label}</b><span>{tr("配色：{name}", { name: c.palette })}</span></div>
            <button type="button" className="k-btn" onClick={() => onOpen(c.intent, c.facts, c.look)} aria-label={tr("打开示例：{name}", { name: c.label })}>{tr("打开")}</button></div>
        </li>))}</ul>
    </section>
  );
}

/** live catalog components in tiles of different sizes: they work here exactly as they do on a page */
function Bento({ datasets, themeStyle, density, onGo }: { datasets: Record<string, Row[]>; themeStyle: CSSProperties; density: string; onGo: Go }) {
  const tiles = useMemo(() => BENTO.map(([type, span]) => ({ type, span, spec: demoSpec(type, datasets), title: ZH[type]?.title ?? type })), [datasets]);
  const total = useMemo(() => Object.keys(defs).length, []);
  // one light working palette for every tile, whatever theme the app itself is set to
  const tileStyle = useMemo(() => ({ ...themeStyle, ...paletteVars(choosePalette("tool", "")) }) as CSSProperties, [themeStyle]);
  return (
    <section className="start-bento" aria-labelledby="start-b" data-reveal>
      <div className="start-head k-site"><h2 id="start-b">{tr("页面是用这些拼的，每一个都能直接用")}</h2>
        <p>{tr("目录里现在有 {n} 个组件，下面是其中 {m} 个，都是活的：可以点、可以填、可以用键盘操作。", { n: total, m: tiles.length })}</p></div>
      <div className="start-bento-grid">{tiles.map((t) => (
        <figure key={t.type} style={{ "--span": t.span } as CSSProperties}>
          <figcaption>{t.title}</figcaption>
          <div className="start-bento-in"><Live spec={t.spec} style={tileStyle} density={density} ratio={0} min={340} /></div>
        </figure>))}</div>
      <p className="start-bento-more"><button type="button" className="k-btn primary lp-big" onClick={() => onGo("gallery")}>{tr("看全部 {n} 个组件", { n: total })}</button></p>
    </section>
  );
}

/** the four steps, each shown with the real thing it produces for one example request (not a drawing of it) */
/** For developers: the example sites as React code, one command each (public/r/, written by scripts/registry-build.mts). */
const REGISTRY = "https://raw.githubusercontent.com/nekonotego/KumiUI/main/public/r/";
function TakeAway() {
  const [items, setItems] = useState<{ name: string; title: string }[]>([]);
  const [pick, setPick] = useState(""); const [copied, setCopied] = useState(false);
  useEffect(() => { fetch("./r/registry.json").then((r) => (r.ok ? r.json() : null)).then((j) => { const list = (j?.items ?? []).filter((x: { name?: string }) => typeof x.name === "string"); setItems(list); setPick(list[0]?.name ?? ""); }).catch(() => {}); }, []);
  if (!items.length) return null; // the list did not come with this copy of the app
  const cmd = `npx shadcn@latest add ${REGISTRY}${pick}.json`;
  return (
    <section className="start-take" aria-labelledby="start-take-h">
      <div>
        <h2 id="start-take-h">{tr("会写代码？把示例装进你自己的 React 项目")}</h2>
        <p>{tr("一条命令，得到一个组件文件和一个样式文件：纯 React 加 CSS，运行时不依赖 KumiUI，样式都关在一个类名里，不会动你项目里别的地方。示例照片换成了灰色占位图，表单和按钮留给你接。")}</p>
      </div>
      <div className="start-take-box">
        <label htmlFor="start-take-pick">{tr("哪个示例")}</label>
        <select id="start-take-pick" value={pick} onChange={(e) => { setPick(e.target.value); setCopied(false); }}>{items.map((i) => <option key={i.name} value={i.name}>{i.title}</option>)}</select>
        <pre tabIndex={0} role="region" aria-label={tr("安装命令")}><code>{cmd}</code></pre>
        <button type="button" className="k-btn" onClick={() => { void navigator.clipboard?.writeText(cmd).then(() => setCopied(true)).catch(() => {}); }}>{copied ? tr("已复制") : tr("复制命令")}</button>
        <small>{tr("你自己做出来的页面，在页面视图里点“下载 React 代码”。")}</small>
      </div>
    </section>
  );
}

function Steps({ datasets }: { datasets: Record<string, Row[]> }) {
  const eg = tr("一家咖啡店的官网，叫「青叶咖啡」，不要分页");
  const u = useMemo(() => understand(eg), [eg]);
  const page = useMemo(() => { const d = DEMOS[0]; const r = compose(d.intent, datasets, { facts: d.facts }); return { n: Object.keys(r.spec.elements).length, errors: lint(r.spec).filter((x) => x.severity === "error").length, warns: lint(r.spec).filter((x) => x.severity === "warn").length }; }, [datasets]);
  return (
    <section className="start-steps k-site" aria-labelledby="start-s" data-reveal>
      <h2 id="start-s">{tr("一句话是怎么变成页面的")}</h2>
      <p className="start-steps-eg">{tr("例子：")}<q>{eg}</q></p>
      <ol>
        <li><b>{tr("听")}</b><span>{tr("先把听到的列出来，听错了在动手之前就能改。")}</span>
          <dl className="start-heard">{u.heard.slice(0, 4).map((h) => <div key={h.label}><dt>{h.label}</dt><dd>{h.value}</dd></div>)}</dl></li>
        <li><b>{tr("问")}</b><span>{tr("只问会改变页面的问题；请求里说过的不再问。")}</span>
          <ul className="start-steps-q">{u.questions.slice(0, 4).map((q) => <li key={q.key}>{q.ask}</li>)}</ul></li>
        <li><b>{tr("拼")}</b><span>{tr("用目录里的组件拼出来，内容只来自你。")}</span>
          <p className="start-steps-n"><b className="num">{page.n}</b>{tr("个元素组成了上面那个咖啡店页面")}</p></li>
        <li><b>{tr("查")}</b><span>{tr("页面定义先过规则检查；浏览器里的检查另外跑。")}</span>
          <p className="start-steps-n"><b className="num">{page.errors}</b>{tr("个错误，{n} 条提醒", { n: page.warns })}</p></li>
      </ol>
    </section>
  );
}

/** "the same page, your call": palette, first screen and density changed live on one page */
function Freedom({ datasets }: { datasets: Record<string, Row[]> }) {
  const d = DEMOS[2]; // a business the stage above does not show
  const pals = useMemo<Palette[]>(() => { const first = choosePalette("marketing", d.intent); return [first, ...paletteOptions("marketing", d.intent, first.id, 3)]; }, [d.intent]);
  const [pal, setPal] = useState(0);
  const [hero, setHero] = useState<string>(FREE_HEROES[0]);
  const [dense, setDense] = useState(false);
  const spec = useMemo(() => compose(d.intent, datasets, { facts: d.facts, hero }).spec, [d, datasets, hero]);
  return (
    <section className="start-free" aria-labelledby="start-f" data-reveal>
      <div className="start-free-ctl k-site">
        <h2 id="start-f">{tr("内容是你的，样子也由你定")}</h2>
        <p>{tr("同一份内容，换配色、换首屏的排法、换疏密，页面立刻跟着变。配色的文字对比度事先都算过；整页在浏览器里的检查用“检查网页”来跑。")}</p>
        <fieldset><legend>{tr("配色")}</legend>
          <div className="start-swatches">{pals.map((x, i) => (
            <label key={x.id} data-on={i === pal || undefined}><input type="radio" name="free-pal" checked={i === pal} onChange={() => setPal(i)} />
              <i style={{ background: x.dominant.bg }} /><i style={{ background: x.secondary.bg }} /><i style={{ background: x.accent.bg }} /><span>{x.name}</span></label>))}</div>
        </fieldset>
        <fieldset><legend>{tr("首屏的排法")}</legend>
          <div className="start-chips">{FREE_HEROES.map((h) => <label key={h} data-on={h === hero || undefined}><input type="radio" name="free-hero" checked={h === hero} onChange={() => setHero(h)} /><span>{HERO_NAME[h]}</span></label>)}</div>
        </fieldset>
        <fieldset><legend>{tr("疏密")}</legend>
          <div className="start-chips">{[false, true].map((c) => <label key={String(c)} data-on={c === dense || undefined}><input type="radio" name="free-den" checked={c === dense} onChange={() => setDense(c)} /><span>{c ? tr("紧凑") : tr("宽松")}</span></label>)}</div>
        </fieldset>
      </div>
      <div>
        <div className="start-stage"><div className="start-stage-bar"><span>{tr("示例 · 由 KumiUI 生成")}</span></div><Live spec={spec} style={paletteVars(pals[pal]) as CSSProperties} density={dense ? "compact" : "comfortable"} /></div>
        {/* says what the last choice changed; re-keyed so it arrives again on every change */}
        <p className="start-free-now" role="status" key={`${pal}-${hero}-${dense}`}>{tr("现在是：")}<b>{pals[pal].name}</b>{" · "}<b>{HERO_NAME[hero as keyof typeof HERO_NAME]}</b>{" · "}<b>{dense ? tr("紧凑") : tr("宽松")}</b></p>
      </div>
    </section>
  );
}

const INTAKE = "kumi.intake";
export function Start(p: { datasets: Record<string, Row[]>; density: string; themeStyle: CSSProperties; onRun: (intent: string, facts?: Facts, look?: { palette: string; hero?: string; type?: string }, tool?: boolean) => void; onGo: Go; onCheck?: (url: string, said: string) => void }) {
  const home = useMemo(() => homeSpec(), []);
  const { registry } = getRegistries();
  // our own page wears a palette from the library, like any customer's page would
  const pageStyle = useMemo(() => ({ ...p.themeStyle, ...paletteVars(BRAND) }) as CSSProperties, [p.themeStyle]); // our own look, whatever palette the page being made wears: one front door, one palette
  const reveal = useReveal();
  // what the person wrote and answered is kept for this tab, so "back to fill in" from the page finds it again
  const kept = useMemo(() => { try { return JSON.parse(sessionStorage.getItem(INTAKE) ?? "null") as { text: string; asked: string; facts: Facts; offerText: string; kind: "site" | "tool" | null; peopleText?: string } | null; } catch { return null; } }, []);
  const [text, setText] = useState(kept?.text ?? "");
  const [asked, setAsked] = useState(kept?.asked ?? "");
  const [facts, setFacts] = useState<Facts>(kept?.facts ?? {});
  const [offerText, setOfferText] = useState(kept?.offerText ?? "");
  // the person can overrule what kind of page was heard: a public website, or a page to work in (a back office)
  const [kind, setKind] = useState<"site" | "tool" | null>(kept?.kind ?? null);

  const heardRef = useRef<HTMLHeadingElement>(null);
  // after "Start", reading continues at what was heard (keyboard and screen-reader users land there too)
  useEffect(() => { if (!asked) return; heardRef.current?.focus({ preventScroll: true }); heardRef.current?.closest("section")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [asked]);
  const request = useMemo(() => {
    if (!asked) return "";
    const site = kind ? kind === "site" : understand(asked, facts).site;
    // added on a line of their own, so the last thing the person wrote ("可颂 18 元") stays a clause by itself
    const trade = facts.trade ? `\n${TRADE_WORD[facts.trade] ?? facts.trade}` : "";
    const word = site && !wantsSite(asked) ? "\n" + SITE : "";
    return asked + trade + word;
  }, [asked, facts, kind]);
  const u = useMemo(() => {
    if (!asked) return null;
    const x = understand(request, facts);
    return kind === "tool" ? { ...x, site: false, questions: [], missing: [] } : x;
  }, [asked, request, facts, kind]);
  // the questions as first asked: answering one must not make its field disappear while the person is typing in it
  const questions = useMemo(() => (!asked || kind === "tool" ? [] : understand(kind === "site" && !wantsSite(asked) ? asked + "\n" + SITE : asked, {}).questions), [asked, kind]);
  const built = useMemo(() => {
    if (!asked) return null;
    const r = compose(request, p.datasets, u?.site ? { facts } : kind === "tool" ? { kind: "tool" } : {});
    const pageKind = Object.values(r.spec.elements).some((e) => e.type === "Site") ? "marketing" : "tool";
    const pal = choosePalette(pageKind, request);
    return { ...r, style: paletteVars(pal) as CSSProperties, palette: pal.name, errors: lint(r.spec).filter((x) => x.severity === "error").length };
  }, [asked, request, facts, u?.site, kind, p.datasets]);

  const set = (k: Question["key"], v: string) => {
    if (k === "offers") { setOfferText(v); setFacts((f) => ({ ...f, offers: parseOffers(v) })); }
    else if (k === "trade") setFacts((f) => ({ ...f, trade: (v || undefined) as Trade | undefined }));
    else if (k === "goal") setFacts((f) => ({ ...f, goal: (v || undefined) as Goal | undefined }));
    else setFacts((f) => ({ ...f, [k]: v }));
  };
  const val = (k: Question["key"]): string => (k === "offers" ? offerText : String((facts as Record<string, unknown>)[k] ?? ""));
  // a description they already have, sorted into the fields (engine/intake.ts factsFromText); a field they filled is left alone
  const [peopleText, setPeopleText] = useState(kept?.peopleText ?? "");
  useEffect(() => {
    if (!asked) return;
    const keep = (f: Facts) => sessionStorage.setItem(INTAKE, JSON.stringify({ text, asked, facts: f, offerText, kind, peopleText }));
    // photos can be more than a tab keeps; then keep everything else
    try { keep(facts); } catch { try { keep({ ...facts, images: [] }); } catch { /* storage blocked */ } }
  }, [text, asked, facts, offerText, kind, peopleText]);
  const [paste, setPaste] = useState(""), [pasteNote, setPasteNote] = useState("");
  const sortPaste = () => {
    const { facts: got, rest } = factsFromText(paste); const filled: string[] = []; const next: Facts = { ...facts };
    for (const k of ["about", "hours", "address", "phone"] as const) if (got[k] && !facts[k]?.trim()) { next[k] = got[k]; filled.push(missingLabel(k)); }
    if (got.email && !facts.email?.trim()) { next.email = got.email; filled.push(tr("邮箱")); }
    if (got.offers?.length && !facts.offers?.length) { next.offers = got.offers; setOfferText(got.offers.map((o) => (o.price ? `${o.name} ${o.price}` : o.name)).join("\n")); filled.push(missingLabel("offers")); }
    setFacts(next);
    setPasteNote(filled.length ? tr("已填好：{list}。", { list: filled.join(LIST) }) + (rest.length ? tr("有 {n} 行没认出来，没有放进去：{lines}", { n: rest.length, lines: rest.slice(0, 4).map((l) => `“${l.slice(0, 40)}”`).join(LIST) + (rest.length > 4 ? " …" : "") }) : "") : tr("没有认出能放进各栏的内容。"));
  };
  // the person's own pictures: made smaller in the browser (longest side 1280px) and kept inside the page definition
  const [photoNote, setPhotoNote] = useState("");
  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const room = MAX_PHOTOS - (facts.images ?? []).length, got: { src: string; alt: string }[] = []; let bad = 0;
    for (const f of [...files].slice(0, room)) {
      try {
        const bmp = await createImageBitmap(f);
        // smaller and smaller until it fits what a page may carry (engine/intake.ts okPic)
        let src = "";
        for (const [side, q] of [[1280, 0.8], [1280, 0.6], [960, 0.6], [720, 0.5]] as const) {
          const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
          const cv = Object.assign(document.createElement("canvas"), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
          cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
          src = cv.toDataURL("image/jpeg", q); if (src.length <= 300_000) break;
        }
        if (src.length > 420_000) throw new Error("too large");
        got.push({ src, alt: f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim() || tr("照片") });
      } catch { bad++; }
    }
    if (got.length) setFacts((x) => ({ ...x, images: [...(x.images ?? []), ...got].slice(0, MAX_PHOTOS) }));
    setPhotoNote(bad ? tr("有 {n} 个文件不是能用的图片，没有放进去。", { n: bad }) : files.length > room ? tr("最多放 {n} 张，多出来的没有放进去。", { n: MAX_PHOTOS }) : "");
  };
  const [emptyNote, setEmptyNote] = useState(false);
  const begin = (t: string) => { const x = t.trim(); setEmptyNote(!x); if (!x) { document.getElementById("start-in")?.focus(); return; }
    // an address in the sentence: the person already has a page, and the rest of the sentence is what is wrong with it
    const at = x.match(/https?:\/\/[^\s，。、]+/i);
    if (at && p.onCheck) { p.onCheck(at[0].replace(/[),.;!?」』]+$/, ""), x.replace(at[0], " ").replace(/\s+/g, " ").trim()); return; }
    setText(x); setAsked(x); setFacts({}); setOfferText(""); setKind(null); };

  return (
    <div className="start" ref={reveal}>
      <section className="start-top" aria-labelledby="start-h">
        <div className="start-top-in">
          <div className="start-top-text k-site">
            <div className="start-top-l">
              <p className="start-eyebrow">{tr("给小店老板，和替客户做网站的人")}</p>
              <h1 id="start-h">{tr("网页不协调、不好看？把问题写出来。")}</h1>
            </div>
            <div className="start-top-r">
            <p className="start-lead">{tr("AI 或 vibe coding 做出来的网页，贴上网址，写一句哪里不对，KumiUI 按一套设计规范找出原因、告诉你怎么改。还没有网页的话，说你要什么，它先确认听懂了，再只用你给的内容拼出页面。")}</p>
            <form className="start-ask" onSubmit={(e) => { e.preventDefault(); begin(text); }}>
              <label htmlFor="start-in">{tr("你要什么页面？或者贴上网址，写哪里不对")}</label>
              <div className="start-ask-row">
                <textarea id="start-in" rows={2} value={text} aria-describedby={emptyNote ? "start-empty" : undefined} onChange={(e) => { setText(e.target.value); if (emptyNote) setEmptyNote(false); }} placeholder={tr("例如：一家咖啡店的官网，要能看到价目和营业时间。或者：https://你的网站 看起来很廉价，按钮按了没感觉")}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); begin(text); } }} />
                <button type="submit" className="k-btn primary lp-big">{tr("开始")}</button>
              </div>
              <p id="start-empty" className="start-empty" role="status">{emptyNote ? tr("先写一句你要什么页面，或者贴上你的网址；也可以点下面的一个例子。") : ""}</p>
            </form>
            <ul className="start-eg" aria-label={tr("例子")}>
              {EXAMPLES.map((x) => <li key={x}><button type="button" onClick={() => begin(x)}>{x}</button></li>)}
            </ul>
            </div>
          </div>
          <div className="start-lattice"><Stage datasets={p.datasets} /></div>
        </div>
      </section>

      {u && built ? (
        <section className="start-work" aria-labelledby="start-w">
          <div className="start-left k-site">
            <h2 id="start-w" ref={heardRef} tabIndex={-1}>{tr("我听到的是")}</h2>
            <dl className="start-heard">
              {u.heard.map((h, i) => <div key={h.label}><dt>{h.label}</dt><dd>{i === 0 ? (<>
                {u.site ? tr("对外的网站（给客人看的）") : tr("工作用的页面（后台，给自己和同事用）")}
                <button type="button" className="k-btn sm start-kind" onClick={() => setKind(u.site ? "tool" : "site")}>{u.site ? tr("不对，是后台") : tr("不对，是对外的网站")}</button>
              </>) : h.value}</dd></div>)}
            </dl>
            {questions.length ? (
              <>
                <h2>{tr("再告诉我这几件事（都可以先不填）")}</h2>
                <div className="start-qs">
                  {questions.map((q) => (
                    <div className="start-q" key={q.key}>
                      {q.kind === "choice" ? (
                        <fieldset>
                          <legend>{q.ask}</legend>
                          <div className="start-chips">
                            {q.options!.map((o) => (
                              <label key={o.value} data-on={val(q.key) === o.value || undefined}>
                                <input type="radio" name={`q-${q.key}`} checked={val(q.key) === o.value} onChange={() => set(q.key, o.value)} />
                                <span>{o.label}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ) : (
                        <>
                          <label htmlFor={`q-${q.key}`}>{q.ask}</label>
                          {q.kind === "lines"
                            ? <textarea id={`q-${q.key}`} rows={3} value={val(q.key)} placeholder={q.placeholder} onChange={(e) => set(q.key, e.target.value)} />
                            : <input id={`q-${q.key}`} value={val(q.key)} placeholder={q.placeholder} onChange={(e) => set(q.key, e.target.value)} />}
                        </>
                      )}
                      <small>{q.why}</small>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
            {u.site ? (
              <details className="start-paste">
                <summary>{tr("已经有现成的介绍？贴进来，分到各栏里")}</summary>
                <p><small>{tr("菜单、营业时间、地址、电话，随便贴。每一栏放的都是你贴的原话，不会改写，也不会补；分错了直接在上面改。")}</small></p>
                <textarea rows={5} value={paste} aria-label={tr("现成的介绍")} onChange={(e) => setPaste(e.target.value)} />
                <button type="button" className="k-btn" disabled={!paste.trim()} onClick={sortPaste}>{tr("分到各栏")}</button>
                {pasteNote ? <p role="status"><small>{pasteNote}</small></p> : null}
              </details>
            ) : null}
            {u.site ? (
              <details className="start-paste">
                <summary>{tr("想介绍店里的人？")}</summary>
                <p><small>{tr("一行一位：名字，做什么，还想说的一句。只写你愿意公开的；不写就没有这一块。")}</small></p>
                <textarea rows={4} value={peopleText} aria-label={tr("店里的人")} placeholder={tr("田中一郎，院长，周六也看诊")} onChange={(e) => { setPeopleText(e.target.value); setFacts((f) => ({ ...f, people: parsePeople(e.target.value) })); }} />
              </details>
            ) : null}
            {u.site ? (
              <fieldset className="start-photos">
                <legend>{tr("你自己的照片（可以不放，最多 {n} 张）", { n: MAX_PHOTOS })}</legend>
                <p><small>{tr("放了照片，首屏会按照片来排。照片只留在这个页面里，不会用来做别的。没有照片，页面就不放图，不会替你找图。")}</small></p>
                {(facts.images ?? []).length < MAX_PHOTOS ? <label className="k-btn start-file">{tr("选择照片")}<input type="file" accept="image/*" multiple className="k-sr" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} /></label> : null}
                {photoNote ? <p role="status"><small>{photoNote}</small></p> : null}
                <ul>{(facts.images ?? []).map((im, i) => (
                  <li key={i}>
                    <img src={im.src} alt="" />
                    <label>{tr("照片里是什么（给看不到图的人）")}
                      <input value={im.alt} onChange={(e) => setFacts((f) => ({ ...f, images: (f.images ?? []).map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)) }))} /></label>
                    {(facts.offers ?? []).length ? (
                      <label>{tr("这张拍的是")}
                        <select value={im.of ?? ""} onChange={(e) => setFacts((f) => ({ ...f, images: (f.images ?? []).map((x, j) => (j === i ? { src: x.src, alt: x.alt, ...(e.target.value ? { of: e.target.value } : {}) } : x)) }))}>
                          <option value="">{tr("店里、环境或别的")}</option>
                          {(facts.offers ?? []).map((o, k) => <option key={`${o.name}-${k}`} value={o.name}>{o.name}</option>)}
                        </select></label>
                    ) : null}
                    <button type="button" className="k-btn" onClick={() => setFacts((f) => ({ ...f, images: (f.images ?? []).filter((_, j) => j !== i) }))}>{tr("去掉")}</button>
                  </li>))}</ul>
              </fieldset>
            ) : null}
          </div>
          <div className="start-right">
            <h2>{tr("页面现在长这样")}</h2>
            <div className="start-stage"><Live spec={built.spec} style={built.style} density={p.density} /></div>
            <ul className="start-facts">
              <li>{tr("配色：{name}", { name: built.palette })}</li>
              <li>{built.errors ? tr("页面定义的规则检查：{n} 个错误", { n: built.errors }) : tr("页面定义的规则检查：通过。打开页面后，会在浏览器里对画出来的页面再查一遍。")}</li>
              {u.site ? <li data-warn={u.missing.length > 0 || undefined}>{u.missing.length ? tr("还没给、所以页面上没有的：{list}", { list: u.missing.map(missingLabel).join("、") }) : tr("访客会找的内容都有了")}</li> : null}
            </ul>
            {u.site && ["about", "offers", "hours", "address", "phone"].every((k) => u.missing.includes(k as never)) && !(facts.images?.length) ? (
              <p className="start-thin" role="status">{tr("现在这页除了名字什么都没有。左边至少填一项（卖什么、营业时间、地址、电话，或者贴一段现成的介绍），页面才有内容；我们不会替你编。")}</p>
            ) : null}
            <button type="button" className="k-btn primary lp-big" onClick={() => p.onRun(request, u.site ? facts : undefined, undefined, kind === "tool")}>{tr("打开这个页面，继续改")}</button>
          </div>
        </section>
      ) : null}

      <Wall datasets={p.datasets} onOpen={p.onRun} />
      <TakeAway />

      <Steps datasets={p.datasets} />

      <Freedom datasets={p.datasets} />

      <Bento datasets={p.datasets} themeStyle={p.themeStyle} density={p.density} onGo={p.onGo} />

      <div className="start-page k-theme" style={pageStyle} data-astryx-theme="stone" data-density="comfortable">
        <MotionRoot>
          <JSONUIProvider registry={registry} initialState={home.state}>
            <Renderer spec={home as never} registry={registry} />
          </JSONUIProvider>
        </MotionRoot>
      </div>

      <section className="start-more" aria-label={tr("其他入口")}>
        <button type="button" className="k-btn" onClick={() => p.onGo("gate")}>{tr("我已经有网页，只想检查")}</button>
        <button type="button" className="k-btn" onClick={() => p.onGo("gallery")}>{tr("看全部组件")}</button>
        <button type="button" className="k-btn" onClick={() => p.onGo("projects")}>{tr("我保存的页面")}</button>
        <button type="button" className="k-btn" onClick={() => p.onGo("pricing")}>{tr("价格")}</button>
      </section>
    </div>
  );
}
