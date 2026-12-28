/**
 * 首页 = the product's front door: say what you want, see what was heard, answer the few questions that change the
 * page, watch the page take shape, then open it. The preview on the right is the real output of the composer, drawn
 * with the catalog's own components: the page explains the product by being it.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { compose, isGuess } from "../engine/compose";
import { lint } from "../engine/lint";
import { factsFromText, forWork, missingLabel, parseOffers, parsePeople, tidyFacts, understand, wantsSite, type Facts, type Goal, type Question } from "../engine/intake";
import type { Trade } from "../theme/trades";
import { choosePalette, palettes, paletteVars, type Palette } from "../theme/palettes";
import { LIBRARY, type LibraryPalette } from "../theme/library";
import { ensureFonts, facesFor, typeById } from "../theme/type";
import { feelVars, type Feel } from "../theme/surface";
import { answerFor, siteStyle, tellAnswer } from "./siteComplaint";
import { findComplaints } from "../engine/vocab";
import { paletteOptions } from "../engine/brief";
import type { Row } from "../engine/infer";
import { FitThumb, Thumb } from "./Thumb";
import { homeSpec } from "./homeSpec";
import { BRAND } from "../theme/brand";
import { refForPack, type StyleFamily } from "../theme/styleRefs";
import { STYLES, autoPack, restyle as restyleTo, siteLook, styleById, styleOf, styleVars, withSiteLook, withStyle, type StylePack } from "../theme/styles";
import { tradesOf } from "../theme/trades";
import { paletteName } from "../theme/paletteNames";
import { HERO_PICS } from "../catalog/heroLayouts";
import { demoSpec } from "./Gallery";
import { ZH } from "./galleryCopy";
import { defs } from "../catalog/defs";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { defaultProps } from "../editor/defaults";
import type { Spec } from "../engine/spec";
import { isLatin, UI_LANG, trIn, type UiLang } from "../i18n/ui";
const tr = trIn("views");
const trApp = trIn("app"); // the words the page view uses when it changes a page on a complaint

type Go = (v: "gate" | "pricing" | "gallery" | "projects" | "edit") => void;
const EXAMPLES: string[] = [tr("一家咖啡店的官网"), tr("记账软件的产品官网，介绍功能"), tr("摄影工作室的作品集网站"), tr("电商订单后台"), tr("客服工单，要搜索和分页"), tr("SaaS 订阅指标")];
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
  { label: tr("产品官网"), intent: tr("一个读书笔记软件的产品官网，介绍功能"), facts: { name: tr("页边"), about: tr("读书时划的线，以后都搜得到。"), goal: "contact", offers: [{ name: tr("拍一页，留一句"), note: tr("拍下书页，只存你划的那一句，连页码一起。") }, { name: tr("按意思找"), note: tr("记不清原话也行，写个大概就能找到。") }, { name: tr("带得走"), note: tr("随时导出成 Markdown，换软件不用重来。") }, { name: tr("个人版"), price: tr("免费") }, { name: tr("一年"), price: "¥2,400", note: tr("多设备同步。") }] } },
  { label: tr("设计工作室"), intent: tr("一家设计工作室的网站，介绍服务和报价，可以联系"), facts: { name: tr("南坡设计"), about: tr("给独立品牌做标志、包装和网站。"), goal: "contact", offers: [{ name: tr("标志和字体"), price: "¥180,000", note: tr("三个方向，选一个做完整。") }, { name: tr("包装"), price: "¥240,000", note: tr("一个系列，交印刷文件。") }, { name: tr("网站"), price: "¥320,000", note: tr("五页以内，交代码和说明。") }], people: [{ name: tr("川端 遥"), role: tr("标志、字体") }, { name: tr("李 南"), role: tr("网站") }] } },
];
// each example wears a different palette, typeface and first screen from the library, to show the range a person can pick from
const LOOKS: Record<number, { palette?: string; hero?: string; type?: string; /** a style pack, instead of a palette and a first screen */ style?: string }> = {
  0: { palette: "lib-moss-sand", hero: "place", type: "playfair" }, 1: { palette: "lib-teal-on-paper", hero: "photo" }, 2: { palette: "lib-warm-black-gold", hero: "triptych", type: "archivo" },
  3: { palette: "lib-blush-aubergine", hero: "collage", type: "maru" }, 4: { palette: "lib-bottle-green-gold", hero: "film", type: "marcellus" }, 5: { palette: "lib-mustard-field", hero: "product", type: "poster" }, 6: { style: "bento" }, 7: { style: "swiss" },
};
const ALL_PALETTES: Palette[] = [...palettes, ...LIBRARY];
/** the page and its look for one example: a made-up business in its chosen look, or a back-office request in a dark working palette */
function example(i: number | undefined, intent: string, datasets: Record<string, Row[]>) {
  const d = i != null ? DEMOS[i] : null; const look = i != null ? LOOKS[i] : null;
  if (d && look?.style) { const pack = STYLES.find((x) => x.id === look.style)!, made = styledShop(pack, datasets, d); return { spec: made.spec, style: made.style, palette: pack.name, look: { palette: pack.palette.id, type: pack.type, hero: made.hero, style: pack.id } }; }
  const base = ALL_PALETTES.find((x) => x.id === (look?.palette ?? "nightdesk")) ?? choosePalette(d ? "marketing" : "tool", intent);
  // an example may wear another type voice than its palette came with, to show the range
  const pal = look?.type ? { ...base, type: look.type, fonts: typeById(look.type).fonts } : base;
  const type = (pal as Partial<LibraryPalette>).type; if (type) ensureFonts(type);
  return { spec: compose(d?.intent ?? intent, datasets, d ? { facts: d.facts, hero: look?.hero } : {}).spec, style: paletteVars(pal) as CSSProperties, palette: paletteName(pal), look: look as { palette: string; hero?: string; type?: string; style?: string } | undefined };
}
const FREE_HEROES = ["collage", "triptych", "photo", "editorial"] as const;
const HERO_NAME: Record<(typeof FREE_HEROES)[number], string> = { collage: tr("拼贴"), triptych: tr("三联"), photo: tr("一张大图"), editorial: tr("文字主导") };
// what the wall of examples shows: the work people who make pages with AI take on, first the kinds with no shop behind them
const WALL: { demo?: number; label?: string; intent?: string }[] = [{ demo: 6 }, { demo: 7 }, { demo: 2 }, { demo: 0 }, { demo: 4 }, { demo: 3 }]; // the registry build takes each of these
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

/**
 * The two things KumiUI does, side by side and of equal weight: (1) say what you want and the page is made;
 * (2) once it is made, change it yourself. Both panels are the real thing: the left one is the composer's own output
 * for each request, the right one adds real catalog blocks and switches real style packs on the page in front of you.
 */
// each example in a whole look of its own, the way the model's plan would dress it
const SAYS: { demo: number; said: string; pack: string }[] = [
  { demo: 0, said: tr("一家咖啡店的官网，要看得到价目和营业时间"), pack: "bauhaus" },
  { demo: 4, said: tr("湖边民宿的网站，四间房，可以预约"), pack: "luxe" },
  { demo: 6, said: tr("读书笔记软件的产品官网，讲清楚三个功能和价格"), pack: "aurora" },
  { demo: 7, said: tr("设计工作室的网站，写上服务和报价"), pack: "barely" },
];
// the blocks the right panel can add, each with words for the example café (made up, like the café itself)
const ADDS: { type: string; label: string; title: string; props: () => Record<string, unknown> }[] = [
  { type: "Accordion", label: tr("常见问题"), title: tr("常见问题"), props: () => ({ items: [{ q: tr("可以带电脑来工作吗？"), a: tr("可以，靠窗的座位有插座。") }, { q: tr("豆子可以帮忙磨吗？"), a: tr("可以，告诉我们你用什么器具。") }] }) },
  { type: "PeopleList", label: tr("店里的人"), title: tr("店里的人"), props: () => ({ title: tr("店里的人"), look: "columns", people: [{ name: tr("青木 葵"), role: tr("店主，烘豆") }, { name: tr("林 小雨"), role: tr("吧台") }] }) },
  { type: "PostList", label: tr("文章"), title: tr("文章"), props: () => ({ title: tr("文章"), posts: [{ title: tr("我们为什么只用当季的豆子") }, { title: tr("开店第一年学到的三件事") }] }) },
  { type: "BookingSlots", label: tr("预约时间"), title: tr("预约"), props: () => defaultProps("BookingSlots", {}) },
  { type: "CouponCode", label: tr("优惠码"), title: tr("优惠"), props: () => defaultProps("CouponCode", {}) },
];
const SWATCH_PACKS = ["swiss", "memphis", "washi", "aurora", "deco", "riso"];
/** the café in a pack, with the blocks the person added put right under its first screen (newest first) */
function editedShop(packId: string, added: number[], datasets: Record<string, Row[]>) {
  const pack = STYLES.find((x) => x.id === packId) ?? STYLES[0];
  const base = styledShop(pack, datasets);
  const spec: Spec = JSON.parse(JSON.stringify(base.spec));
  const site = Object.entries(spec.elements).find(([, e]) => e.type === "Site");
  if (site) added.forEach((i, n) => {
    const a = ADDS[i]; const k = `add-${n}`;
    spec.elements[`${k}-el`] = { type: a.type, props: a.props(), children: [] } as never;
    spec.elements[`${k}-row`] = { type: "Row", props: { spans: [12] }, children: [`${k}-el`] } as never;
    spec.elements[`${k}-sec`] = { type: "Section", props: { title: a.title }, children: [`${k}-row`] } as never;
    const kids = site[1].children; const at = kids.findIndex((c) => spec.elements[c]?.type === "Hero");
    kids.splice(at + 1, 0, `${k}-sec`);
  });
  return { spec, style: base.style, pack };
}
function TwoUp({ datasets, ai, onEdit }: { datasets: Record<string, Row[]>; /** a model is connected and designs the page; without one the look comes from the trade (`autoPack`), and the page says so */ ai: boolean; onEdit: (look: { palette: string; hero?: string; type?: string; style?: string }, made: Spec) => void }) {
  // (1) say it: the request is typed out, then the page for it appears
  const [at, setAt] = useState(0);
  const [typed, setTyped] = useState(0);
  const calm = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const said = SAYS[at].said;
  useEffect(() => {
    if (calm) { setTyped(said.length); return; }
    setTyped(0); let n = 0;
    const t = setInterval(() => { n += 1; setTyped(n); if (n >= said.length) clearInterval(t); }, 45);
    return () => clearInterval(t);
  }, [at, said, calm]);
  const made = useMemo(() => SAYS.map((x) => styledShop(STYLES.find((k) => k.id === x.pack) ?? STYLES[0], datasets, DEMOS[x.demo])), [datasets]);
  useEffect(() => { const k = STYLES.find((x) => x.id === SAYS[at].pack); if (k) ensureFonts(k.type); }, [at]);
  const done = typed >= said.length;
  // (2) change it: add blocks, switch the look, take a step back
  const [edit, setEdit] = useState<{ pack: string; added: number[] }>({ pack: "memphis", added: [] });
  const [past, setPast] = useState<{ pack: string; added: number[] }[]>([]);
  const [note, setNote] = useState("");
  const page = useMemo(() => editedShop(edit.pack, edit.added, datasets), [edit, datasets]);
  useEffect(() => { ensureFonts(page.pack.type); }, [page.pack.type]);
  const go = (next: { pack: string; added: number[] }, msg: string) => { setPast([...past, edit]); setEdit(next); setNote(msg); };
  const packs = SWATCH_PACKS.map((id) => STYLES.find((x) => x.id === id)).filter((x): x is StylePack => !!x);
  return (
    <section className="twoup" aria-label={tr("KumiUI 做的两件事")}>
      <div className="twoup-in">
        <article className="twoup-card" aria-labelledby="twoup-1">
          <header><span className="twoup-n" aria-hidden="true">1</span><div><h2 id="twoup-1">{tr("说出来，页面就做好")}</h2><p>{ai ? tr("写一句你要什么。AI 来定颜色、字体和排法，只用你给的内容。") : tr("写一句你要什么。颜色、字体和排法按你的行业配成一整套，只用你给的内容。")}</p></div></header>
          <div className="twoup-tools"><div className="twoup-said" aria-live="off"><span className="k-sr">{said}</span><span aria-hidden="true">{said.slice(0, typed)}<i data-on={!done || undefined} /></span></div></div>
          <div className="twoup-shot" aria-hidden="true" ref={(el) => { el?.setAttribute("inert", ""); }} data-ready={done || undefined}>{done ? <FitThumb key={at} spec={made[at].spec} style={made[at].style} /> : <div className="twoup-wait" />}</div>
          <div className="twoup-ctl" role="group" aria-label={tr("换一句话")}>
            {SAYS.map((x, i) => <button key={x.demo} type="button" className="twoup-chip" aria-pressed={i === at} onClick={() => setAt(i)}>{DEMOS[x.demo].label}</button>)}
          </div>
        </article>
        <article className="twoup-card" aria-labelledby="twoup-2">
          <header><span className="twoup-n" aria-hidden="true">2</span><div><h2 id="twoup-2">{tr("做好了，你自己改")}</h2><p>{tr("加组件、换位置、改文字、换整套风格。每一步都能撤销。")}</p></div></header>
          <div className="twoup-tools">
          <div className="twoup-ctl" role="group" aria-label={tr("加一块")}>
            {ADDS.map((a, i) => <button key={a.type} type="button" className="twoup-chip twoup-add" onClick={() => go({ ...edit, added: [...edit.added, i] }, tr("加上了“{name}”，在首屏下面。", { name: a.label }))}>{a.label}</button>)}
          </div>
          <div className="twoup-ctl twoup-packs" role="group" aria-label={tr("换风格")}>
            {packs.map((x) => <button key={x.id} type="button" className="twoup-swatch" aria-pressed={edit.pack === x.id} onClick={() => go({ ...edit, pack: x.id }, tr("换成了“{name}”。", { name: x.name }))}
              style={{ "--sw-a": x.palette.dominant.bg, "--sw-b": x.palette.accent.bg, "--sw-c": x.palette.secondary.bg } as CSSProperties}><span className="twoup-dot" aria-hidden="true"><i /><i /><i /></span><span>{x.name}</span></button>)}
            <button type="button" className="twoup-chip" disabled={!past.length} onClick={() => { const last = past[past.length - 1]; if (last) { setEdit(last); setPast(past.slice(0, -1)); setNote(tr("退回了一步。")); } }}>{tr("撤销")}</button>
          </div>
          </div>
          <div className="twoup-shot" aria-hidden="true" ref={(el) => { el?.setAttribute("inert", ""); }} data-added={edit.added.length || undefined}><FitThumb key={`${edit.pack}-${edit.added.length}`} spec={page.spec} style={page.style} /></div>
          <div className="twoup-foot">
            <p role="status">{note || tr("这是示例页面。点上面的块或颜色试试。")}</p>
            <button type="button" className="k-btn primary" onClick={() => onEdit({ palette: page.pack.palette.id, type: page.pack.type, style: page.pack.id }, page.spec)}>{tr("在编辑器里打开")}</button>
          </div>
        </article>
      </div>
    </section>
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

/** What is not made up, shown: one request, and two pages for it. The left one is drawn by us from what public reviews and
 *  shop owners report about AI site builders (docs: the December 2026 survey); it says so, names no product and is no
 *  screenshot. The right one is the composer's real page for the same words, and its list is what the intake found missing. */
const SAME_SAY = tr("一个记账软件的官网，名字叫小账本。功能：拍小票记账，按月对账，导出表格。");
const MADE_UP: { text: string; why: string }[] = [
  { text: tr("超过 10,000 支团队在用"), why: tr("没人数过") },
  { text: tr("“彻底改变了我们的工作方式。” 某公司 CEO"), why: tr("没有这个人") },
  { text: tr("年度最佳效率工具"), why: tr("没得过奖") },
  { text: tr("99.9% 稳定运行"), why: tr("没量过") },
  { text: tr("专业版每月 29 美元"), why: tr("你没定过价") },
];
function NotMadeUp({ datasets }: { datasets: Record<string, Row[]> }) {
  const real = useMemo(() => { const pack = STYLES.find((x) => x.id === "nature")!; ensureFonts(pack.type);
    return { spec: withStyle(compose(SAME_SAY, datasets, { plan: pack.plan }).spec, pack.id), style: styleVars(pack) as CSSProperties, missing: understand(SAME_SAY).missing.filter((k) => k !== "goal" && k !== "trade").map(missingLabel).join(LIST) }; }, [datasets]);
  return (
    <section className="start-true" aria-labelledby="start-true-h" data-reveal>
      <div className="start-head k-site"><h2 id="start-true-h">{tr("同一句话，两种做法")}</h2><p>{SAME_SAY}</p></div>
      <div className="start-true-two">
        <article aria-labelledby="start-true-a">
          <h3 id="start-true-a">{tr("常见的 AI 建站：替你编满")}</h3>
          <ul className="start-true-page">{MADE_UP.map((x) => <li key={x.text}><s><span className="k-sr">{tr("编的：")}</span>{x.text}</s> <em>{x.why}</em></li>)}</ul>
          <p>{tr("示意图，按公开评测画的，不是哪一家产品的截图。这些话发布出去，担责的是你和你的客户。")}</p>
        </article>
        <article aria-labelledby="start-true-b">
          <h3 id="start-true-b">{tr("KumiUI：没写的就空着")}</h3>
          <div className="start-true-shot" aria-hidden="true" ref={(el) => { el?.setAttribute("inert", ""); }}><FitThumb spec={real.spec} style={real.style} /></div>
          <p>{tr("真的用这句话做出来的页面。它会告诉你还缺：{list}。", { list: real.missing })}</p>
        </article>
      </div>
    </section>
  );
}

/** What a person takes away: a page and its own React code side by side. The code is made on the spot from the page drawn
 *  here, by the same function as the download on the page view (src/lib/exportReact.ts), so it can never go stale. */
function TakeAway({ datasets, onOpen }: { datasets: Record<string, Row[]>; onOpen: (intent: string, facts?: Facts, look?: { palette: string; hero?: string; type?: string; style?: string }) => void }) {
  const d = DEMOS[7], made = useMemo(() => example(7, d.intent, datasets), [datasets, d]);
  const box = useRef<HTMLDivElement>(null); const [code, setCode] = useState("");
  useEffect(() => {
    const el = box.current; if (!el) return; let live = true;
    const write = async () => { try { await document.fonts.ready; const { exportReact } = await import("../lib/exportReact"), site = el.querySelector<HTMLElement>(".k-site"); if (!site || !live) return;
      const x = await exportReact(site, { name: "studio", title: d.facts.name! }); if (live) setCode(x.tsx); } catch { /* the page beside it still stands; the panel stays away */ } };
    if (typeof IntersectionObserver === "undefined") { void write(); return () => { live = false; }; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); void write(); } }, { rootMargin: "400px" }); io.observe(el); return () => { live = false; io.disconnect(); };
  }, [made, d]);
  return (
    <section className="start-code" aria-labelledby="start-code-h" data-reveal>
      <div className="start-head k-site"><h2 id="start-code-h">{tr("拿走的是代码")}</h2><p>{tr("一个 React 组件，一份样式。不装 KumiUI 也能跑，放进自己的项目接着写。也可以拿一个 HTML 文件。")}</p></div>
      <div className="start-code-two">
        <div className="start-true-shot" aria-hidden="true" ref={(el) => { box.current = el; el?.setAttribute("inert", ""); }}><FitThumb spec={made.spec} style={made.style} /></div>
        <pre className="start-code-src" tabIndex={0} role="region" aria-label={tr("左边这一页的代码")} data-ready={code ? true : undefined}><code>{code}</code></pre>
      </div>
      <button type="button" className="k-btn" onClick={() => onOpen(d.intent, d.facts, made.look)}>{tr("打开这一页，导出试试")}</button>
    </section>
  );
}

/** a wall of example pages, each the composer's real output; opening one continues in the editor */
function Wall({ datasets, onOpen }: { datasets: Record<string, Row[]>; onOpen: (intent: string, facts?: Facts, look?: { palette: string; hero?: string; type?: string; style?: string }) => void }) {
  const cards = useMemo(() => WALL.map((x) => { const d = x.demo != null ? DEMOS[x.demo] : null; const intent = d?.intent ?? x.intent!;
    return { demo: x.demo, label: d?.label ?? x.label!, intent, facts: d?.facts, ...example(x.demo, intent, datasets) }; }), [datasets]);
  return (
    <section className="start-wall" aria-labelledby="start-wl" data-reveal>
      <div className="start-head k-site"><h2 id="start-wl">{tr("说得越全，页面越满")}</h2><p className="start-wall-note">{tr("都是编出来的示例。你的页面只用你给的内容。")}</p></div>
      <ul className="start-strip" aria-label={tr("示例页面")}>{cards.map((c) => (
        <li key={c.label}>
          <div className="start-wall-shot" aria-hidden="true" ref={(el) => { el?.setAttribute("inert", ""); }}>{/* a picture of the page: the button below is the way in */}<FitThumb spec={c.spec} style={c.style} /></div>
          <div className="start-wall-cap"><div><b>{c.label}</b></div>
            <button type="button" className="k-btn" data-demo={c.demo} onClick={() => onOpen(c.intent, c.facts, c.look)} aria-label={tr("打开示例：{name}", { name: c.label })}>{tr("打开")}</button></div>
        </li>))}</ul>
    </section>
  );
}

const FAMILIES: StyleFamily[] = ["minimal", "depth", "retro-digital", "hand-made", "historical"];
const familyName = (f: StyleFamily) => ({ minimal: tr("极简与结构"), depth: tr("深度与质感"), "retro-digital": tr("复古数字"), "hand-made": tr("手作与表现"), historical: tr("历史流派") })[f];
/** one shop in every style pack: the same words and photos, a whole different look each time (src/theme/styles.ts) */
function styledShop(pack: StylePack, datasets: Record<string, Row[]>, d = DEMOS[0]) {
  const pics = d.facts.images?.length ?? 0;
  const hero = pack.hero.find((h) => (HERO_PICS as Record<string, number>)[h] <= pics) ?? pack.hero[0];
  const spec = withStyle(compose(d.intent, datasets, { facts: d.facts, hero, plan: pack.plan }).spec, pack.id);
  const t = pack.type; ensureFonts(t);
  return { spec, style: styleVars(pack) as CSSProperties, hero };
}
function Styles({ datasets, onOpen }: { datasets: Record<string, Row[]>; onOpen: (intent: string, facts?: Facts, look?: { palette: string; hero?: string; type?: string; style?: string }) => void }) {
  const d = DEMOS[0];
  const [fam, setFam] = useState<StyleFamily | "all">("all");
  const [all, setAll] = useState(false);
  const shots = useMemo(() => STYLES.map((s) => ({ pack: s, ref: refForPack(s.id), ...styledShop(s, datasets) })), [datasets]);
  const fams = FAMILIES.filter((f) => shots.some((x) => x.ref?.family === f));
  return (
    <section className="start-styles" aria-labelledby="start-st" data-reveal>
      <div className="start-head k-site"><h2 id="start-st">{tr("一家店，{n} 种样子", { n: STYLES.length })}</h2></div>
      <div className="start-style-fams" role="group" aria-label={tr("按流派看")}>
        {(["all", ...fams] as const).map((f) => <button key={f} type="button" className="k-btn" aria-pressed={fam === f} onClick={() => setFam(f)}>{f === "all" ? tr("全部") : familyName(f)}</button>)}
      </div>
      <ul className="start-styles-grid" id="start-styles-grid">{shots.filter((x) => fam === "all" || x.ref?.family === fam).filter((_, i) => all || fam !== "all" || i < 8).map((x) => (
        <li key={x.pack.id}>
          <div className="start-wall-shot start-style-shot" aria-hidden="true" ref={(el) => { el?.setAttribute("inert", ""); }}><FitThumb spec={x.spec} style={x.style} /></div>
          <div className="start-style-cap">
            <b>{x.pack.name}</b><span>{x.pack.signature.join(" · ")}</span>
            <button type="button" className="k-btn" onClick={() => onOpen(d.intent, d.facts, { palette: x.pack.palette.id, type: x.pack.type, hero: x.hero, style: x.pack.id })} aria-label={tr("用“{name}”打开这家店", { name: x.pack.name })}>{tr("打开")}</button>
          </div>
        </li>))}</ul>
      {fam === "all" ? <div className="start-styles-more"><button type="button" className="k-btn" aria-expanded={all} aria-controls="start-styles-grid" onClick={() => setAll(!all)}>{all ? tr("收起") : tr("看全部 {n} 种", { n: STYLES.length })}</button></div> : null}
    </section>
  );
}


/**
 * The first screen's answer to "why this one": one shop, the same words, first the way many AI tools set it (a picture,
 * public/shots/plain.*, scripts/plain-shot.mts), then in real style packs. It plays through once, in under five
 * seconds and once it is in view, and stops for good at the first press; with less motion asked for it simply shows the last one.
 */
const SHOP_LOOKS = ["luxe", "bauhaus", "washi", "nature"];
const SHOP_REST = SHOP_LOOKS.indexOf("washi"); // the whole first screen, the name included, fits the frame
function SameShop({ datasets, onEdit }: { datasets: Record<string, Row[]>; onEdit: (look: { palette: string; hero?: string; type?: string; style?: string }, made: Spec) => void }) {
  const [calm] = useState(() => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [show, setShow] = useState<{ at: number; from: number | null }>({ at: calm ? SHOP_REST : -1, from: null }); // -1: the AI-looking picture
  const [touched, setTouched] = useState(calm);
  const looks = useMemo(() => SHOP_LOOKS.map((id) => { const pack = STYLES.find((x) => x.id === id)!; return { pack, ...styledShop(pack, datasets) }; }), [datasets]);
  const box = useRef<HTMLDivElement>(null); const [w, setW] = useState(700);
  const [seen, setSeen] = useState(false); // on a phone the picture is under the ask box: nothing plays before it is in view
  useEffect(() => {
    const el = box.current; if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: 0.4 }); io.observe(el); return () => io.disconnect();
  }, []);
  const to = (at: number) => setShow((s) => (s.at === at ? s : { at, from: s.at }));
  useEffect(() => {
    if (touched || !seen || show.at >= SHOP_REST) return;
    const t = setTimeout(() => to(show.at + 1), show.at < 0 ? 1600 : 1200); return () => clearTimeout(t);
  }, [touched, seen, show.at]);
  useEffect(() => { const el = box.current; if (!el || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth))); ro.observe(el); return () => ro.disconnect(); }, []);
  const phone = w < 480, draw = (i: number) => i < 0
    ? <img src={`./shots/plain${phone ? "-phone" : ""}.${UI_LANG}.webp`} alt="" width={phone ? 480 : 1180} height={phone ? 560 : 920} />
    : <FitThumb spec={looks[i].spec} style={looks[i].style} pageWidth={phone ? 480 : 1180} height={Math.round(w * (phone ? 560 / 480 : 920 / 1180))} />;
  const pick = (i: number) => { setTouched(true); to(i); };
  const now = looks[show.at];
  return (
    <div className="shop">
      <div className="shop-ctl" role="group" aria-label={tr("同一家店，换一套设计")}>
        <button type="button" className="shop-pick" aria-pressed={show.at < 0} onClick={() => pick(-1)}>{tr("AI 常见的样子")}</button>
        {looks.map((x, i) => <button key={x.pack.id} type="button" className="shop-pick" aria-pressed={show.at === i} onClick={() => pick(i)}
          style={{ "--sw-a": x.pack.palette.dominant.bg, "--sw-b": x.pack.palette.accent.bg, "--sw-c": x.pack.palette.secondary.bg } as CSSProperties}><span className="look-dots" aria-hidden="true"><i /><i /><i /></span>{x.pack.name}</button>)}
      </div>
      <div className="shop-page" data-phone={phone || undefined} ref={(el) => { box.current = el; el?.setAttribute("inert", ""); }} aria-hidden="true">
        {show.from !== null ? <div className="shop-was" key={`was-${show.from}`}>{draw(show.from)}</div> : null}
        <div className="shop-now" key={`now-${show.at}`} data-wipe={show.from !== null || undefined}>{draw(show.at)}</div>
      </div>
      <button type="button" className="k-btn shop-open" disabled={!now} onClick={() => { if (now) onEdit({ palette: now.pack.palette.id, type: now.pack.type, style: now.pack.id, hero: now.hero }, now.spec); }}>{tr("打开这一套，自己改")}</button>
    </div>
  );
}

/** "say what is wrong": a real example page in a dark, glowing look many generated pages have, and the complaints a
 *  person would type; each is answered by the same code as on the page view (siteComplaint.ts) */
// shown in the person's language; heard by the Chinese words the complaint table already knows
// i18n-skip-next
const SAY: [string, string][] = [[tr("太土了"), "太土了"], [tr("高级一点"), "高级一点"], [tr("太挤了"), "太挤了"], [tr("颜色不搭"), "颜色不搭"]];
const SAY_FROM = "aurora";
function SayIt({ datasets }: { datasets: Record<string, Row[]> }) {
  const first = useMemo(() => { const d = DEMOS[3]; const pack = styleById(SAY_FROM)!; // the florist: a shop the first screen does not show
    return withStyle(compose(d.intent, datasets, { facts: d.facts, plan: pack.plan }).spec, pack.id); }, [datasets]);
  const [hist, setHist] = useState<Spec[]>([]), [now, setNow] = useState<Spec | null>(null), [note, setNote] = useState("");
  const spec = now ?? first, look = useMemo(() => siteStyle(spec), [spec]);
  useEffect(() => { if (look.type) ensureFonts(look.type); }, [look.type]);
  const undo = () => { const last = hist.at(-1); if (last) { setNow(last); setHist(hist.slice(0, -1)); setNote(trApp("改回去了。")); } }; // i18n-skip: translated through trApp (the app dictionary)
  const say = (heard: string) => {
    const said = findComplaints(heard), a = answerFor(said, spec, look.type, "retail", hist.map((x) => ({ ...siteLook(x), style: styleOf(x), type: siteStyle(x).type })));
    if (a.done.length) { setHist([...hist, spec]); setNow(withSiteLook(a.pack ? restyleTo(spec, styleById(a.pack)!) : spec, a.look)); }
    setNote(tellAnswer(a, said));
  };
  return (
    <section className="start-say k-site" aria-labelledby="start-say-h" data-reveal>
      <div className="start-say-ctl">
        <h2 id="start-say-h">{tr("哪里不好看，就说哪里")}</h2>
        <ul className="start-say-chips" aria-label={tr("例子")}>
          {SAY.map(([label, heard]) => <li key={heard}><button type="button" onClick={() => say(heard)}>{label}</button></li>)}
          <li><button type="button" className="start-say-undo" disabled={!hist.length} onClick={undo}>{tr("改回去")}</button></li>
        </ul>
        <p className="start-say-note" role="status">{note}</p>
      </div>
      <div className="start-stage start-say-stage"><div className="start-stage-bar"><span>{tr("示例 · 由 KumiUI 生成")}</span></div>
        <div className="start-say-page" key={hist.length + (styleOf(spec) ?? "")}><Live spec={spec} style={look.style} density={look.density} ratio={0.8} /></div></div>
    </section>
  );
}

/** the components' feel: the same live controls under the three feels; press and hold to feel the difference */
const FEEL_PICK: [Feel, string][] = [["quiet", tr("安静")], ["crisp", tr("清脆")], ["springy", tr("有弹性")]];
const FEEL_MOTION: Record<Feel, "quiet" | "standard" | "expressive"> = { quiet: "quiet", crisp: "standard", springy: "expressive" };
const FEEL_TILES: [string, number][] = [["ProductCard", 4], ["SizePicker", 4], ["CouponCode", 4], ["BookingSlots", 5], ["DeliveryCutoff", 3], ["Cart", 4]];

const INTAKE = "kumi.intake";
const LANG_NAME: Record<UiLang, string> = { zh: tr("中文"), en: tr("英文"), ja: tr("日文"), es: tr("西班牙文") };
/** the language a request is written in, when that is plain: a brand name in another script does not count */
function langOf(t: string): UiLang | null { // i18n-skip-start
  if (/[\u3040-\u30ff]/.test(t)) return "ja";
  if (/[\u4e00-\u9fff]/.test(t)) return UI_LANG === "ja" ? null : "zh"; // a short Japanese request can be all kanji
  if ((t.match(/[A-Za-zÀ-ÿ]{2,}/g) ?? []).length < 3) return null;
  return /[ñ¿¡]|\b(?:una?|para|mi|con|de|del|los|las|quiero|p[aá]gina)\b/i.test(t) ? "es" : "en";
} // i18n-skip-end
export function Start(p: { datasets: Record<string, Row[]>; /** the person brought their own table: a request may be about that */ ownData: boolean; ai: boolean; density: string; themeStyle: CSSProperties; onRun: (intent: string, facts?: Facts, look?: { palette: string; hero?: string; type?: string; style?: string }, tool?: boolean) => void; onGo: Go; onCheck?: (url: string, said: string) => void; onEditMade?: (intent: string, spec: Spec, look: { palette: string; type?: string; style?: string }) => void }) {
  const home = useMemo(() => homeSpec("faq"), []);
  const foot = useMemo(() => homeSpec("foot"), []);
  const [again, setAgain] = useState("");
  const [againEmpty, setAgainEmpty] = useState(false);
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

  // on a phone the panel stands alone once something was asked; "change the sentence" brings the front page back, answers kept
  const [rewording, setRewording] = useState(false);
  const heardRef = useRef<HTMLHeadingElement>(null);
  // after "Start", reading continues at what was heard (keyboard and screen-reader users land there too)
  useEffect(() => { if (!asked || rewording) return; heardRef.current?.focus({ preventScroll: true }); heardRef.current?.closest("section")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [asked, rewording]);
  const request = useMemo(() => {
    if (!asked) return "";
    const site = kind ? kind === "site" : understand(asked, facts).site;
    // added on a line of their own, so the last thing the person wrote ("可颂 18 元") stays a clause by itself
    const trade = facts.trade ? `\n${TRADE_WORD[facts.trade] ?? facts.trade}` : "";
    const word = site && !wantsSite(asked) ? "\n" + SITE : "";
    return asked + trade + word;
  }, [asked, facts, kind]);
  // the fixed words of a page follow the app's language: somebody who writes in another one is told, and offered that one
  const other = useMemo(() => { const l = langOf(asked); return l && l !== UI_LANG ? l : null; }, [asked]);
  const u = useMemo(() => {
    if (!asked) return null;
    const x = understand(request, facts);
    return kind === "tool" ? { ...x, site: false, questions: [], missing: [] } : x;
  }, [asked, request, facts, kind]);
  // the questions as first asked: answering one must not make its field disappear while the person is typing in it
  const questions = useMemo(() => {
    if (!asked || kind === "tool") return [];
    const said = kind === "site" && !wantsSite(asked) ? asked + "\n" + SITE : asked, first = understand(said, {}).questions;
    // an answer can bring a question of its own (a page to download from needs the link): it comes right under that answer
    return first.flatMap((q) => (q.key === "goal" && facts.goal ? [q, ...understand(said, { goal: facts.goal }).questions.filter((x) => !first.some((y) => y.key === x.key))] : [q]));
  }, [asked, kind, facts.goal]);
  const built = useMemo(() => {
    if (!asked) return null;
    const r = compose(request, p.datasets, u?.site ? { facts } : kind === "tool" ? { kind: "tool" } : {});
    const isSite = Object.values(r.spec.elements).some((e) => e.type === "Site");
    if (isSite) {
      // the same pack the page opens in (App.tsx run): the preview must not promise one look and open another
      const pack = autoPack(request, facts.trade ?? tradesOf(request)[0]);
      ensureFonts(pack.type);
      const spec = withStyle(compose(request, p.datasets, { facts, plan: pack.plan }).spec, pack.id);
      return { ...r, spec, style: styleVars(pack) as CSSProperties, palette: pack.name, errors: lint(spec).filter((x) => x.severity === "error").length };
    }
    const pal = choosePalette("tool", request);
    return { ...r, style: paletteVars(pal) as CSSProperties, palette: paletteName(pal), errors: lint(r.spec).filter((x) => x.severity === "error").length };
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
    for (const k of ["name", "about", "hours", "address", "phone"] as const) if (got[k] && !facts[k]?.trim()) { next[k] = got[k]; filled.push(missingLabel(k)); }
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
        const named = f.name.replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim();
        // a camera's or a phone's own file name says nothing: "照片 2" until the person writes what is in it
        got.push({ src, alt: /^(?:img|dsc|pxl|dji|mvi|screenshot|image|photo|picture|mmexport|whatsapp|wechat|signal|微信|截屏|截图|屏幕|图片|照片|画像|写真)|^[\d\s]*$|^[0-9a-f\s]{16,}$/i.test(named) ? `${tr("照片")} ${(facts.images ?? []).length + got.length + 1}` : named }); // i18n-skip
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
    setText(x); setRewording(false);
    if (x === asked) return; // the same sentence again: what was already filled in stays
    setAsked(x); setFacts({}); setOfferText(""); setPeopleText("");
    // words that name no kind of page ("农场", "taco truck") come from somebody who wants to be found, not from a back office
    setKind(!p.ownData && !understand(x).site && !forWork(x) && isGuess(compose(x, p.datasets)) ? "site" : null); };
  // A link can bring the request with it (?ask=…): an assistant that worked the request out with the person hands
  // them over this way (remote MCP tool make_page). It fills the box and starts the same intake as typing does. A
  // sentence with an address in it is only put in the box: sending that one runs a page check, which is the person's to start.
  useEffect(() => {
    const u = new URL(location.href), a = (u.searchParams.get("ask") ?? "").replace(/\s+/g, " ").trim().slice(0, 600);
    if (!a) return;
    // the facts the assistant was told come along as the same fields the person would fill in here: text only, and
    // only these (no pictures, no link for a button, nothing that decides the page's kind)
    let told: Facts = {}, lines = "";
    try {
      const j = JSON.parse((u.searchParams.get("facts") ?? "").slice(0, 4000) || "{}") as Record<string, unknown>;
      const str = (k: string) => (typeof j[k] === "string" ? (j[k] as string) : undefined);
      lines = (Array.isArray(j.offers) ? j.offers : []).filter((x): x is string => typeof x === "string").slice(0, 24).join("\n");
      told = tidyFacts({ name: str("name"), about: str("about"), hours: str("hours"), address: str("address"), phone: str("phone"), offers: lines ? parseOffers(lines) : undefined });
    } catch { /* not ours: the sentence alone */ }
    u.searchParams.delete("ask"); u.searchParams.delete("facts"); history.replaceState(null, "", u);
    if (/https?:\/\//i.test(a)) { setText(a); return; }
    begin(a); setFacts(told); setOfferText(lines);
  }, []);

  /** the example shop, opened in the editor in the look it is shown in */
  const editShop = (look: { palette: string; hero?: string; type?: string; style?: string }, made: Spec) => { const d = DEMOS[0]; if (p.onEditMade) p.onEditMade(d.intent, made, look); else { p.onRun(d.intent, d.facts, look); p.onGo("edit"); } };
  return (
    <div className="start" ref={reveal} data-asked={(asked && !rewording) || undefined}>
      <section className="start-top" aria-labelledby="start-h">
        <div className="start-top-in">
          <div className="start-top-text k-site">
            <div className="start-top-l">
              <h1 id="start-h"><span>{tr("你的网页，")}</span> <span>{tr("不该一眼就像 AI 做的。")}</span></h1>
            </div>
            <div className="start-top-r">

            <form className="start-ask" onSubmit={(e) => { e.preventDefault(); begin(text); }}>
              <label htmlFor="start-in" className="k-sr">{tr("你要什么页面？或者贴上网址，写哪里不对")}</label>
              <div className="start-ask-row">
                <textarea id="start-in" rows={2} value={text} aria-describedby={emptyNote ? "start-empty" : undefined} onChange={(e) => { setText(e.target.value); if (emptyNote) setEmptyNote(false); }} placeholder={tr("例如：一家咖啡店的官网，要能看到价目和营业时间。或者：https://你的网站 看起来很廉价，按钮按了没感觉")}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); begin(text); } }} />
                <button type="submit" className="k-btn primary lp-big">{tr("开始")}</button>
              </div>
              <p className="start-promise">{tr("只用你写的内容，不替你编评价、地址和价格。")}</p>
              <p id="start-empty" className="start-empty" role="status">{emptyNote ? tr("先写一句你要什么页面，或者贴上你的网址；也可以点下面的一个例子。") : ""}</p>
            </form>
            <ul className="start-eg" aria-label={tr("例子")}>
              {EXAMPLES.map((x) => <li key={x}><button type="button" onClick={() => begin(x)}>{x}</button></li>)}
            </ul>
            <SameShop datasets={p.datasets} onEdit={editShop} />
            </div>
          </div>
        </div>
      </section>
      <TwoUp datasets={p.datasets} ai={p.ai} onEdit={editShop} />

      {u && built ? (
        <section className="start-work" aria-labelledby="start-w">
          <div className="start-left k-site">
            <div className="start-back"><button type="button" className="k-btn" onClick={() => { setRewording(true); requestAnimationFrame(() => { window.scrollTo({ top: 0 }); document.getElementById("start-in")?.focus({ preventScroll: true }); }); }}>{tr("改这句话")}</button><span>{asked}</span></div>
            <h2 id="start-w" ref={heardRef} tabIndex={-1}>{tr("我听到的是")}</h2>
            <dl className="start-heard">
              {u.heard.map((h, i) => <div key={h.label}><dt>{h.label}</dt><dd>{i === 0 ? (<>
                {u.site ? tr("对外的网站（给客人看的）") : tr("工作用的页面（后台，给自己和同事用）")}
                <button type="button" className="k-btn sm start-kind" onClick={() => setKind(u.site ? "tool" : "site")}>{u.site ? tr("不对，是后台") : tr("不对，是对外的网站")}</button>
              </>) : h.value}</dd></div>)}
            </dl>
            {other ? (
              <p className="start-other" role="status"><span>{tr("你写的是{said}，但页面上固定的字（“价目”“营业时间”“预约”这些）会是{now}。", { said: LANG_NAME[other], now: LANG_NAME[UI_LANG] })}</span>{" "}
                <button type="button" className="k-btn" onClick={() => { const to = new URL(location.href); to.searchParams.set("lang", other); location.assign(to); }}>{tr("页面用{said}", { said: LANG_NAME[other] })}</button></p>
            ) : null}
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
                      {q.suggest && val(q.key) !== q.suggest ? <div><button type="button" className="k-btn" onClick={() => set(q.key, q.suggest!)}>{q.key === "name" ? tr("就叫「{name}」", { name: q.suggest }) : tr("就用「{text}」", { text: q.suggest })}</button></div> : null}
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
              <li>{tr("风格：{name}（打开后可以换）", { name: built.palette })}</li>
              {u.site ? <li data-warn={u.missing.length > 0 || undefined}>{u.missing.length ? tr("还没给、所以页面上没有的：{list}", { list: u.missing.map(missingLabel).join(LIST) }) : tr("访客会找的内容都有了")}</li> : null}
            </ul>
            {u.site && ["about", "offers", "hours", "address", "phone"].every((k) => u.missing.includes(k as never)) && !(facts.images?.length) ? (
              <p className="start-thin" role="status">{tr("这一页现在几乎是空的。至少填一项（卖什么、营业时间、地址、电话，或者贴一段现成的介绍），页面才有内容；我们不会替你编。")}</p>
            ) : null}
            <div className="start-go"><button type="button" className="k-btn primary lp-big" onClick={() => p.onRun(request, u.site ? facts : undefined, undefined, kind === "tool")}>{tr("打开这个页面，继续改")}</button></div>
          </div>
        </section>
      ) : null}

      <TakeAway datasets={p.datasets} onOpen={p.onRun} />
      <NotMadeUp datasets={p.datasets} />
      <Wall datasets={p.datasets} onOpen={p.onRun} />
      <div className="start-change">
        <section className="start-editor" aria-labelledby="start-ed-h" data-reveal>
          <div className="start-head k-site"><h2 id="start-ed-h">{tr("做好以后，整页都归你改")}</h2></div>
          <figure>
            <img src={`./shots/editor.${UI_LANG}.webp`} width={1440} height={804} loading="lazy" decoding="async" alt={tr("编辑器：左边是可以加的组件，中间是页面，右边是选中那一块的文字和按钮，上面可以换整套风格。")} />
            <figcaption>
              <ul>
                <li><b>{tr("左边")}</b>{tr("点一下就加一块：价目、常见问题、预约、优惠码……")}</li>
                <li><b>{tr("中间")}</b>{tr("点哪一块改哪一块，拖动换位置。")}</li>
                <li><b>{tr("右边")}</b>{tr("文字、按钮、价格一条一条改，不用碰代码。")}</li>
                <li><b>{tr("上面")}</b>{tr("一次换整套风格；每一步都能撤销。")}</li>
              </ul>
            </figcaption>
          </figure>
        </section>
        <SayIt datasets={p.datasets} />
        <Styles datasets={p.datasets} onOpen={p.onRun} />
      </div>

      <div className="start-page k-theme" style={pageStyle} data-astryx-theme="stone" data-density="comfortable">
        <MotionRoot>
          <JSONUIProvider registry={registry} initialState={home.state}>
            <Renderer spec={home as never} registry={registry} />
          </JSONUIProvider>
        </MotionRoot>
      </div>

      <section className="start-again" aria-labelledby="start-again-h">
        <h2 id="start-again-h">{tr("说一句，试试看")}</h2>
        <form className="start-ask start-again-ask" onSubmit={(e) => { e.preventDefault(); const t = again.trim(); setAgainEmpty(!t); if (!t) { document.getElementById("start-again-in")?.focus(); return; } setAgain(""); window.scrollTo({ top: 0 }); begin(t); }}>
          <label htmlFor="start-again-in" className="k-sr">{tr("你要什么页面？")}</label>
          <div className="start-ask-row">
            <input id="start-again-in" value={again} onChange={(e) => setAgain(e.target.value)} placeholder={tr("一家咖啡店的官网，有价目和营业时间")} />
            <button type="submit" className="k-btn primary lp-big">{tr("做这一页")}</button>
          </div>
          <p className="start-empty" role="status">{againEmpty ? tr("先写一句你要什么页面，或者点下面的一个例子。") : ""}</p>
        </form>
        <ul className="start-eg" aria-label={tr("例子")}>
          {EXAMPLES.slice(0, 3).map((x) => <li key={x}><button type="button" onClick={() => { window.scrollTo({ top: 0 }); begin(x); }}>{x}</button></li>)}
        </ul>
      </section>
      <div className="start-page k-theme" style={pageStyle} data-astryx-theme="stone" data-density="comfortable">
        <JSONUIProvider registry={registry} initialState={{}}>
          <Renderer spec={foot as never} registry={registry} />
        </JSONUIProvider>
      </div>

    </div>
  );
}
