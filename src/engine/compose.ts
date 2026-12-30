/**
 * Deterministic composer: intent text + datasets → json-render spec.
 * No LLM needed. The LLM agent (scripts/agent.ts) is the flexible path;
 * this is the fast, always-on-brand path, and the fallback when the agent fails lint.
 */
import type { SitePlan } from "./intake";
import { profileAll, readIntent, type Row } from "./infer";
import { heroLayoutForImages, recipes, type Recipe } from "./recipes";
import { HERO_LAYOUTS, HERO_PICS } from "../catalog/heroLayouts";
import { businessSite, okPic, wantsSite, type FactKey, type Facts } from "./intake";
import { tradesOf } from "../theme/trades";
import { componentsFor } from "./vocab";
import { defs } from "../catalog/defs";
import { defaultProps } from "../editor/defaults";
import { SpecBuilder, withData, type Spec } from "./spec";
import { isLatin, UI_LANG as LANG_FOR_LIST, trIn } from "../i18n/ui";
/** a list in running text: "a, b" in Latin languages, "a、b" in Chinese and Japanese */
const LIST_SEP = isLatin(LANG_FOR_LIST) ? ", " : "、";
const tr = trIn("engine");

export interface ComposeResult {
  spec: Spec;
  used: { recipe: string; why: string }[];
  skipped: { recipe: string; why: string }[];
  /** for a business website: facts a visitor would look for that the person has not given yet */
  missing?: FactKey[];
}

/** A component that shows measurements is added empty when the request only named it: its demo figures are for the
 *  gallery, and on a person's page they would read as their own numbers. The empty state says what data it needs. */
const NO_INVENTED_FIGURES: Record<string, Record<string, unknown>> = { CohortGrid: { cohorts: [] }, Rating: { counts: [0, 0, 0, 0, 0] }, EvidenceStrip: { items: [] } };
/** What a request itself says about a named component: a cut-off time, a code, sizes with prices. Only what is
 *  written there is taken; anything else stays a gap. */
// i18n-skip-start
function factsFor(t: string, text: string): Record<string, unknown> {
  if (t === "DeliveryCutoff") {
    const m = /(\d{1,2})[:：](\d{2})\s*(?:前|之前|以前|まで|までに|before|by)/i.exec(text) ?? /(?:before|by|until)\s*(\d{1,2})[:：](\d{2})/i.exec(text);
    return m && +m[1] < 24 ? { cutoff: `${m[1].padStart(2, "0")}:${m[2]}` } : {};
  }
  if (t === "CouponCode") {
    const m = /(?:优惠码|折扣码|优惠券|promo code|discount code|coupon(?: code)?|クーポン(?:コード)?|código(?: de descuento)?)\s*(?:是|为|：|:|=)?\s*([A-Z0-9][A-Z0-9_-]{3,19})\b/i.exec(text);
    return m ? { code: m[1].toUpperCase() } : {};
  }
  if (t === "SizePicker") {
    const sizes = [...text.matchAll(/(?:^|[\s，,、;；:：(（])(XS|S|M|L|XL|小杯|中杯|大杯|小|中|大)\s*[:：]?\s*[¥￥$€]?\s*(\d{2,6})(?=\s*(?:円|元|日元|yen|[，,、;；)）]|$|\s))/gi)]
      .map((m) => ({ label: m[1].toUpperCase(), price: Number(m[2]) })).filter((x, i, a) => a.findIndex((y) => y.label === x.label) === i);
    const cur = /円|日元|yen|¥|￥/i.test(text) ? "JPY" : /元|人民币|rmb/i.test(text) ? "CNY" : /\$/.test(text) ? "USD" : /€/.test(text) ? "EUR" : null;
    return sizes.length >= 2 ? { sizes, currency: cur } : {};
  }
  return {};
}
// i18n-skip-end
/** The same for facts and pictures: a product, a price, a code, a cut-off time or a photo named in a request is the
 *  person's to give. Their gallery demos (our own photos, made-up prices) never reach a person's page: each starts
 *  as a marked gap (placeholderTexts() warns about these on download) or as its empty state. */
const two = <T,>(one: () => T): T[] => [one(), one()];
const card = () => ({ title: tr("标题写在这里"), caption: null, image: null, meta: null });
const NO_INVENTED_FACTS = (): Record<string, Record<string, unknown>> => ({
  ProductCard: { name: tr("商品名写在这里"), price: null, currency: null, detail: null, image: null, imageAlt: null, details: [] },
  FilterGallery: { title: tr("按类别看"), items: [] },
  CookieNotice: { text: tr("这里写网站用 Cookie 做什么。"), more: null, href: null },
  EventTicket: { title: tr("标题写在这里"), date: tr("哪一天写在这里"), time: null, place: null, seats: null, price: null },
  CouponCode: { code: tr("优惠码写在这里"), title: null, detail: null, until: null },
  SeatPrice: { title: tr("按人数算价格"), unitPrice: null, currency: null, unit: null, min: null, max: null, value: null },
  BlurPhoto: { src: null, alt: null, caption: null },
  ProductHotspots: { image: null, alt: null, title: null, spots: [] },
  SizePicker: { title: tr("选尺寸"), sizes: [] },
  DeliveryCutoff: { cutoff: "", note: null },
  ProductZoom: { src: null, alt: null },
  // people, times, reviews and plans are as much the person's own as prices are
  PeopleList: { title: tr("店里的人"), people: [] },
  BookingSlots: { note: null, duration: null, days: [{ label: tr("哪一天写在这里"), date: null, slots: [], taken: [] }] },
  Masonry: { items: [] },
  PostList: { posts: [] },
  Cart: { items: [], codes: [], shipping: null, freeShippingAt: null },
  CompareTable: { title: tr("对比"), options: [{ name: tr("选项一写在这里") }, { name: tr("选项二写在这里") }], rows: [{ feature: tr("比较的项目写在这里"), values: ["", ""] }, { feature: tr("比较的项目写在这里"), values: ["", ""] }] },
  PlanPicker: { plans: ["a", "b"].map((id) => ({ id, name: tr("方案名写在这里"), monthly: null, yearly: null, features: [], note: null, recommended: null })) },
  FeatureTabs: { title: null, items: two(() => ({ label: tr("选项写在这里"), title: tr("标题写在这里"), body: tr("内容写在这里"), points: null, image: null })) },
  StickyStory: { title: null, steps: two(() => ({ title: tr("标题写在这里"), body: tr("内容写在这里"), image: null })) },
  ExpandGrid: { title: null, items: two(() => ({ title: tr("标题写在这里"), caption: null, meta: null, image: null, body: tr("内容写在这里") })) },
  SwipeDeck: { title: tr("标题写在这里"), items: two(() => ({ title: tr("选项写在这里"), body: tr("内容写在这里"), meta: null, image: null })) },
  CoverFlow: { title: null, items: [...two(card), card()] },
  TiltCard: { title: tr("标题写在这里"), body: tr("内容写在这里"), meta: null, image: null },
  CompareSlider: { title: null, before: { label: tr("修改前"), image: null, seed: null }, after: { label: tr("修改后"), image: null, seed: null } },
  Gallery: { title: tr("标题写在这里"), images: [] },
  Accordion: { items: two(() => ({ q: tr("问题写在这里"), a: tr("内容写在这里") })) },
  KeyValue: { title: tr("标题写在这里"), items: [{ label: tr("项目写在这里"), value: tr("内容写在这里") }] },
  AxMetadata: { title: tr("标题写在这里"), items: [{ label: tr("项目写在这里"), value: tr("内容写在这里") }] },
  Sheet: { trigger: tr("按钮上的字写在这里"), title: tr("标题写在这里"), description: null, items: two(() => ({ label: tr("选项写在这里"), detail: null, icon: null })) },
  Menu: { label: tr("按钮上的字写在这里"), items: two(() => ({ label: tr("选项写在这里") })) },
  ChoiceGroup: { title: tr("标题写在这里"), mode: null, max: null, selected: [], options: ["a", "b"].map((value) => ({ label: tr("选项写在这里"), detail: null, value })) },
  TagInput: { label: tr("标题写在这里"), tags: [], suggestions: [], max: null },
  Quantity: { label: tr("标题写在这里"), value: 1, min: 1, max: null, unit: null },
  Upload: { title: tr("上传文件"), accept: null, maxSizeMB: null, hint: null },
  Hero: { title: tr("这里写你最想说的一件事"), lead: null, actions: [] },
  Section: { title: tr("标题写在这里") }, Band: { title: tr("标题写在这里") },
  Footer: { product: tr("名字写在这里") },
  Button: { label: tr("按钮上的字写在这里") }, MagneticButton: { label: tr("按钮上的字写在这里") },
  Alert: { title: tr("标题写在这里"), message: tr("内容写在这里") },
  Select: { options: [tr("选项写在这里")] },
  GradientHeadline: { text: tr("标题写在这里"), sub: null },
  GlowCard: { title: tr("标题写在这里"), body: tr("内容写在这里"), action: null },
  CursorArea: { title: tr("标题写在这里"), text: tr("内容写在这里"), label: null },
  RevealList: { title: null, items: two(() => ({ title: tr("标题写在这里"), body: tr("内容写在这里") })) },
  ParallaxBand: { title: tr("标题写在这里"), text: null },
  Quote: { text: tr("这里贴客人的原话"), name: tr("说这句话的人"), org: "" },
  FeatureList: { lead: { title: tr("这里写你最想说的一件事"), body: tr("说明写在这里。") }, items: [{ title: tr("第二件事写在这里"), body: tr("说明写在这里。") }, { title: tr("第三件事写在这里"), body: tr("说明写在这里。") }] },
  EvidenceStrip: { title: tr("标题写在这里"), items: [{ value: tr("数字写在这里"), label: tr("这个数字说明什么"), source: tr("出处写在这里") }, { value: tr("数字写在这里"), label: tr("这个数字说明什么"), source: tr("出处写在这里") }] },
});

/** A block added to a person's page by hand starts the same way a block their request named does: with no figures,
 *  people, prices or times nobody gave. The download warns about any marked gap left on
 *  the page (placeholderTexts). It never falls back to the demo: an empty form the schema refuses is a mistake here, and
 *  compose.test holds every block a website is offered to it. */
export function blankProps(type: string, datasets: Record<string, unknown>): Record<string, unknown> {
  return { ...defaultProps(type, datasets as never), ...NO_INVENTED_FIGURES[type], ...NO_INVENTED_FACTS()[type] };
}

export interface ComposeOptions {
  product?: string; only?: string;
  /** the person's own pictures for the first screen (at most 3). Each needs an address and a description; ones without are dropped. */
  images?: { src: string; alt: string }[];
  /** a hero layout picked by a person; wins over the one chosen from the trade or the pictures */
  hero?: string;
  /** what the person told the intake about their business; with these the page is a website made only of them */
  facts?: Facts;
  /** "tool": the person said this is a page to work in, not a public website, whatever words the request used */
  kind?: "tool";
  /** a design plan (engine/design.ts): section order, tones and layouts chosen by a model; the content still comes only from facts */
  plan?: SitePlan;
}
const picSrc = (s: unknown): s is string => typeof s === "string" && okPic(s);
/** the first screen takes the person's layout and pictures: a picture layout is only ever chosen when pictures came with the request */
function dressHero(elements: Spec["elements"], intent: string, opts: ComposeOptions): void {
  const pics = (opts.images ?? []).filter((x) => x && picSrc(x.src) && typeof x.alt === "string" && x.alt.trim()).slice(0, 3).map((x) => ({ src: x.src.trim(), alt: x.alt.trim().slice(0, 200) }));
  const layout = (HERO_LAYOUTS as readonly string[]).includes(opts.hero ?? "") ? opts.hero : heroLayoutForImages(intent, pics.length);
  if (!layout && !pics.length) return;
  for (const el of Object.values(elements)) if (el.type === "Hero") {
    const next = { ...el.props, ...(layout ? { layout } : {}), ...(pics.length ? { images: pics } : {}) } as Record<string, unknown>;
    // a layout asked for by name is only kept when the first screen has the pictures it shows: a three-picture layout
    // with one picture would draw two empty frames
    const have = Array.isArray(next.images) ? next.images.length : 0;
    if (layout && (HERO_PICS[layout as keyof typeof HERO_PICS] ?? 0) > have) next.layout = el.props.layout && (HERO_PICS[el.props.layout as keyof typeof HERO_PICS] ?? 0) <= have ? el.props.layout : have ? "photo" : "editorial";
    el.props = next; break; }
}

const BY_APPOINTMENT = new Set<string>(["clinic", "wellness", "law", "agency", "studio", "wedding"]);
/** nothing in the request named a kind of page: what was built is a guess from the data's shape, not what was heard */
export const isGuess = (r: ComposeResult): boolean => r.used.length > 0 && r.used.every((u) => u.why === tr("未识别到意图，按数据形状推断")); // i18n-skip

export function compose(intent: string, datasets: Record<string, Row[]>, opts: ComposeOptions = {}): ComposeResult {
  const profiles = profileAll(datasets);
  // English / Japanese requests are read with the same Chinese keywords (unchanged for a Chinese request)
  const words = readIntent(intent);
  const used: ComposeResult["used"] = [];
  const skipped: ComposeResult["skipped"] = [];

  // the scene the request names first wins ("量化交易看板…风险指标" is a quant page, not a task board or a metrics page);
  // the person's own words are looked at before the translated keywords
  const at = (r: Recipe): number => { const m = r.keywords.exec(intent) ?? r.keywords.exec(words); return m ? m.index + (m[0] ? 0 : 0) + (r.keywords.test(intent) ? 0 : 10000) : Infinity; };
  const heard = opts.only ? recipes.filter((r) => r.id === opts.only) : recipes.filter((r) => r.keywords.test(words) || r.keywords.test(intent)).sort((x, y) => at(x) - at(y));
  // told to be a page to work in: "官网" in the sentence no longer brings a public page (ours, at that), and a shop that
  // names no task gets what it opens every day: its bookings where people come by appointment, else its orders
  const inside = heard.filter((r) => r.kind === "tool" || r.id === "commerce");
  const asked = opts.kind !== "tool" || opts.only ? heard : inside.length ? inside : recipes.filter((r) => r.id === (tradesOf(intent).some((t) => BY_APPOINTMENT.has(t)) ? "schedule" : "commerce"));
  const candidates: Recipe[] = asked.length ? asked : recipes.filter((r) => !r.needsIntent); // no keyword → let the data decide

  const b = new SpecBuilder();
  const pages: { r: Recipe; key: string }[] = [];
  // A website for a business is built from the person's own facts and nothing else. It used to fall to the "官网"
  // scene, whose copy is this product's own, so a café asking for a site got a page about checking AI pages.
  // (asking for this product's own demo page by name still reaches the old scene)
  const business = !opts.only && opts.kind !== "tool" && !/kumi|组\s?ui/i.test(intent) && (opts.facts != null || wantsSite(intent) || (wantsSite(words) && tradesOf(intent).length > 0));
  let missing: FactKey[] | undefined;
  if (business) {
    const site = businessSite(b, intent, { ...opts.facts, images: opts.facts?.images ?? opts.images }, opts.hero, opts.plan);
    missing = site.missing;
    pages.push({ r: { id: "business", label: tr("网站"), icon: "globe" } as Recipe, key: site.key });
    used.push({ recipe: "business", why: tr("对外的网站：只用你给的内容，没给的不放") });
  }
  for (const r of business ? [] : candidates) {
    const sel = r.select(profiles);
    if (!sel) {
      skipped.push({ recipe: r.id, why: asked.length ? tr("提到了这个场景，但没有匹配形状的数据") : tr("数据不匹配") });
      continue;
    }
    // the request as read (Chinese keywords) plus the person's own words, so a recipe can also see names that are not
    // keywords: a trade, a place
    pages.push({ r, key: r.build(b, sel, words === intent ? words : `${words} ${intent}`) });
    used.push({ recipe: r.id, why: asked.includes(r) ? tr("意图关键词 + 数据形状匹配") : tr("未识别到意图，按数据形状推断") });
  }

  // components the request names ("带分页和搜索", "with a bottom sheet") that the scene did not bring: add them, so
  // asking for a thing by name is enough to get it. At most four, each at its ideal width.
  const have = new Set(Object.values(b.elements).map((e) => (e as { type: string }).type));
  const named = opts.only ? [] : componentsFor(`${intent} ${words}`).filter((t) => defs[t] && !["Page", "Row", "Shell", "Site", ...(business ? ["Alert"] : [])].includes(t) && !have.has(t) && defs[t].meta.tier !== "showcase")
    // a plan picker shows prices: only the pricing scene, with prices the request wrote, brings one (its demo prices never come along)
    .filter((t) => t !== "PlanPicker").slice(0, 4);
  const namedRows = (): string[] => {
    const out: string[] = []; let cells: [number, string][] = [], sum = 0;
    for (const t of named) {
      const span = Math.min(12, Math.max(defs[t].meta.span?.ideal ?? 6, defs[t].meta.span?.min ?? 3));
      if (sum + span > 12 && cells.length) { cells[cells.length - 1][0] += 12 - sum; out.push(b.row(...cells)); cells = []; sum = 0; }
      cells.push([span, b.el(t, { ...defaultProps(t, datasets as never), ...NO_INVENTED_FIGURES[t], ...NO_INVENTED_FACTS()[t], ...factsFor(t, intent) })]); sum += span;
    }
    // a row always adds up to 12: the last block takes what is left
    if (cells.length) { cells[cells.length - 1][0] += 12 - sum; out.push(b.row(...cells)); }
    return out;
  };
  if (named.length && pages.length) {
    const first = b.elements[pages[0].key] as { type: string; children?: string[] };
    // a marketing site takes only sections: the named components go in one, ahead of the closing band and the footer
    if (first.type === "Site") {
      const kids = first.children ?? [];
      let at = kids.length;
      while (at > 0 && ["Footer", "Band"].includes((b.elements[kids[at - 1]] as { type: string }).type)) at--;
      first.children = [...kids.slice(0, at), b.el("Section", {}, namedRows()), ...kids.slice(at)];
    } else first.children = [...(first.children ?? []), ...namedRows()];
    used.push({ recipe: "named", why: tr("需求里点名的组件：{list}", { list: named.join(LIST_SEP) }) });
  }
  if (!pages.length && named.length) {
    const key = b.el("Page", { title: intent.trim().slice(0, 28) || tr("页面") }, namedRows());
    used.push({ recipe: "named", why: tr("需求里点名的组件：{list}", { list: named.join(LIST_SEP) }) });
    return { spec: withData({ root: key, elements: b.elements }, datasets), used, skipped };
  }

  if (!pages.length) {
    const key = b.el("Page", { title: tr("数据") }, [
      b.row([12, b.el("Alert", { title: tr("没有找到合适的页面模式"), message: tr("数据缺少日期、金额或状态字段。可以补充字段，或者改用 Agent 生成。"), type: "info" })]),
    ]);
    return { spec: withData({ root: key, elements: b.elements }, datasets), used, skipped };
  }

  stampFreshness(b.elements, datasets);
  if (!business) dressHero(b.elements, `${words} ${intent}`, opts); // a business site chose its first screen with its pictures in hand
  if (pages.length === 1) return { spec: withData({ root: pages[0].key, elements: b.elements }, datasets), used, skipped, ...(missing ? { missing } : {}) };

  // several scenarios → one product with left navigation
  pages.forEach(({ r, key }) => (b.elements[key].visible = { $state: "/ui/page", eq: r.id }));
  const shell = b.el("Shell", { product: opts.product ?? tr("工作台"), nav: pages.map(({ r }) => ({ label: r.label, value: r.id, icon: r.icon })) }, pages.map((p) => p.key));
  return { spec: withData({ root: shell, elements: b.elements }, datasets, { page: pages[0].r.id }), used, skipped };
}

/** "数据截至 YYYY-MM-DD" on each Page: the latest date in the sources its charts read (Bach et al.: update information) */
function stampFreshness(elements: Record<string, any>, datasets: Record<string, Row[]>) {
  const latest = (src: string): number | null => {
    const rows = datasets[src];
    if (!rows?.length) return null;
    let best: number | null = null;
    for (const k of Object.keys(rows[0])) {
      if (!/date|time|日期|时间|day|at$/i.test(k)) continue;
      for (const r of rows) { const t = Date.parse(String(r[k])); if (Number.isFinite(t) && (best == null || t > best)) best = t; }
      if (best != null) break;
    }
    return best;
  };
  for (const el of Object.values(elements)) {
    if (el.type !== "Page") continue;
    const srcs = new Set<string>();
    const visit = (k: string) => { const e = elements[k]; if (!e) return; if (typeof e.props?.source === "string") srcs.add(e.props.source); (e.children ?? []).forEach(visit); };
    (el.children ?? []).forEach(visit);
    const ts = [...srcs].map(latest).filter((x): x is number => x != null);
    if (!ts.length) continue;
    const sub = String(el.props.subtitle ?? "");
    if (/截至|更新|as of|updated|時点|更新/i.test(sub)) continue; // i18n-skip
    const d = new Date(Math.max(...ts)).toISOString().slice(0, 10);
    const asOf = tr("数据截至 {d}", { d });
    el.props.subtitle = sub ? sub + " · " + asOf : asOf;
  }
}
