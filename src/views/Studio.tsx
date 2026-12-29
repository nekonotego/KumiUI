/**
 * 定制 (studio): the choices in a column, the page itself beside them, as large as the window allows. Pointing at a
 * choice draws the page with it; pressing keeps it.
 *   方向   the whole look: every style pack for a website; three directions (or a mix of two) for a page to work in
 *   模板   3–4 rule-made arrangements, each scored
 *   配色   palettes, or a logo's colours, with contrast/fit problems stated
 *   功能   components to add or remove; each says its consequence before and after the press
 *   质检   the design coach as a publish gate, then a share link
 * Feedback appears only when a choice changes something, and it states costs as well as gains.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { paletteName } from "../theme/paletteNames";
import { variantsOf } from "../editor/variants";
import { directionsFor, mix, type Direction } from "../engine/directions";
import { designBrief } from "../engine/brief";
import { coach, fixAll } from "../editor/coach";
import { fitsSite, insert, remove } from "../editor/ops";
import { blankProps } from "../engine/compose";
import { defaultProps } from "../editor/defaults";
import { consequences, paletteEffects, type Effect } from "../engine/consequence";
import { profileAll, suggestComponents, type Row } from "../engine/infer";
import { walk, type Spec } from "../engine/spec";
import { choosePalette, palettes, paletteVars, type Palette } from "../theme/palettes";
import { libraryFor, LIBRARY, TRADES, tradesOf, type Trade } from "../theme/library";
import { ensureFonts, typeById } from "../theme/type";
import { componentsFor } from "../engine/vocab";
import { MATERIALS, MOTIONS, SURFACES, recommendStyles, surfaceVars, type Material, type MotionLevel, type Surface } from "../theme/surface";
import { defs } from "../catalog/defs";
import { ZH } from "./galleryCopy";
import { useBarGround } from "../lib/barGround";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { coloursFor } from "./LookSwitch";
import { STYLES, farPacks, restyle, styleById, stylePalette, styleVars, type StylePack } from "../theme/styles";
import { Icon } from "../components/icons";
import { brandPalette, type Taste } from "../taste/taste";
import { colorsFromImage, parseHexList, rolesFromColors } from "../theme/brandImport";
import { encodeShare, withoutEmbeddedPictures, shareUrl } from "../lib/share";
import { lean } from "../lib/api";
import { isLatin, UI_LANG as LANG_FOR_LIST, trIn } from "../i18n/ui";
/** a list in running text: "a, b" in Latin languages, "a、b" in Chinese and Japanese */
const LIST_SEP = isLatin(LANG_FOR_LIST) ? ", " : "、";
const tr = trIn("views");
const TRADE_NAME: Record<Trade, string> = {
  saas: tr("SaaS 和后台"), devtool: tr("开发者工具"), ai: tr("AI 产品"), fintech: tr("金融和支付"), hardware: tr("硬件"), game: tr("游戏"),
  retail: tr("零售门店"), "consumer-product": tr("消费品牌"), cafe: tr("咖啡馆"), bakery: tr("面包甜品"), restaurant: tr("餐厅"), hotel: tr("酒店民宿"),
  clinic: tr("诊所"), wellness: tr("美容健身"), law: tr("律所和事务所"), agency: tr("代理公司"), studio: tr("工作室"), workshop: tr("手作工坊"), wedding: tr("婚礼"),
};

type Step = "dirs" | "tpl" | "pal" | "feat" | "gate";
const STEP_NAME: Record<Step, string> = { dirs: tr("方向"), tpl: tr("模板"), pal: tr("配色"), feat: tr("功能"), gate: tr("质检与发布") };
const TOOL_STEPS: Step[] = ["dirs", "tpl", "pal", "feat", "gate"];
/** a website's arrangement comes with its style, so there is no separate step for it */
const SITE_STEPS: Step[] = ["dirs", "pal", "feat", "gate"];
/** what a shop's site is most often given, after whatever the request names */
const SITE_EXTRA = ["PriceMenu", "PictureList", "OpeningHours", "StoreLocation", "PeopleList", "Gallery", "Accordion", "PostList", "BookingSlots", "Form", "Quote", "Band", "ProductCard", "FilterGallery", "CouponCode", "SizePicker", "DeliveryCutoff"];
const EXTRA = ["ChatThread", "AgentRun", "PromptBox", "Checklist", "NotificationCenter", "SlideOver", "WeekCalendar", "FeatureTabs", "Heatmap", "ProgressList", "GoalRing", "LiveFeed", "Ticker", "SortableList", "Inbox", "TabBar", "CommandMenu", "Upload", "ExpandGrid", "PeriodCompare", "Forecast", "Pivot", "Anomalies", "Waterfall", "SlaBoard"];

function Effects({ items, empty }: { items: Effect[]; empty?: string }) {
  if (!items.length) return empty ? <p className="st-fx-empty">{empty}</p> : null;
  return (
    <ul className="st-fx">
      {items.map((e, i) => (
        <li key={i} data-tone={e.tone}>
          <i />
          {e.text}
        </li>
      ))}
    </ul>
  );
}

/** what the large page shows: the page with one choice made */
type Shown = { name: string; spec: Spec; style: CSSProperties; density: string; /** the block this is about: brought into sight */ at?: string };

/** The page at the width of a computer's window, fitted to its box, and scrolled inside it. A picture of the page: nothing on it can be pressed. */
const WIDE = 1280;
function BigPage({ spec, style, density, at }: Shown) {
  const box = useRef<HTMLDivElement>(null), [zoom, setZoom] = useState(0.7), { registry } = getRegistries();
  useEffect(() => { const el = box.current!; const ro = new ResizeObserver(() => setZoom(Math.max(0.25, el.clientWidth / WIDE))); ro.observe(el); return () => ro.disconnect(); }, []);
  const el = at ? spec.elements[at] : undefined;
  const marked = useMemo(() => (at && el ? { ...spec, elements: { ...spec.elements, [at]: { ...el, props: { ...el.props, __k: at, __at: true } } } } : spec), [spec, at, el]);
  useEffect(() => { if (!at) return; const id = setTimeout(() => { const page = box.current, b = page?.querySelector(`[data-island="${CSS.escape(at)}"] > *`)?.getBoundingClientRect(); if (page && b) page.scrollTo({ top: page.scrollTop + b.top - page.getBoundingClientRect().top - 48, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, 60); return () => clearTimeout(id); }, [at, marked]);
  return (
    <div className="st-page" ref={box} tabIndex={0} role="region" aria-label={tr("这一页现在的样子")}>
      <div className="thumb k-theme" style={style} data-astryx-theme="stone" data-density={density} inert aria-hidden>
        <div style={{ zoom }}><MotionRoot><JSONUIProvider registry={registry} initialState={spec.state}><Renderer spec={marked as any} registry={registry} /></JSONUIProvider></MotionRoot></div>
      </div>
    </div>
  );
}

/** one choice that is a set of colours: the tile is made of them, in the weights they have on a page */
function Tile({ pal, name, note, badge, on, onPick, see, colours }: { pal: Palette; name: string; note?: string; badge?: string; on: boolean; onPick: () => void; see: ReturnType<Point>; colours?: string }) {
  return (
    <button type="button" className="st-tile" aria-pressed={on} data-colours={colours} onClick={onPick} {...see} style={{ background: pal.dominant.bg, color: pal.dominant.ink }}>
      <span className="st-tile-w"><b>{name}</b>{note ? <small>{note}</small> : null}</span>
      <i style={{ background: pal.secondary.bg }} /><i style={{ background: pal.accent.bg }} />
      {on ? <em style={{ background: pal.dominant.ink, color: pal.dominant.bg }}><Icon name="check" size={12} />{tr("当前使用")}</em> : badge ? <em style={{ background: pal.accent.bg, color: pal.accent.ink }}>{badge}</em> : null}
    </button>
  );
}
type Point = (s: () => Shown) => { onPointerEnter: (e: React.PointerEvent) => void; onPointerLeave: () => void; onFocus: (e: React.FocusEvent) => void; onBlur: () => void };

export function Studio(p: {
  spec: Spec;
  onChange: (s: Spec) => void;
  intent: string;
  taste: Taste;
  datasets: Record<string, Row[]>;
  palette: Palette;
  setPaletteId: (id: string) => void;
  /** colours in the typeface the page keeps when only its colours change */
  faced: (p: Palette) => Palette;
  kind: string;
  density: string;
  material: Material;
  setMaterial: (m: Material) => void;
  motionLevel: MotionLevel;
  setMotionLevel: (m: MotionLevel) => void;
  surface: Surface;
  setSurface: (m: Surface) => void;
  setDensity: (d: "compact" | "comfortable") => void;
  toast: (m: string) => void;
  undo: () => void;
  onEdit: () => void;
  setTaste: (t: Taste) => void;
  /** the page is a website: it is dressed by style packs and their colours, and its blocks bring nothing of ours */
  site?: { /** the colours the page has when none are chosen for it: its pack's, or the ones it was made with */ own: Palette; style?: string; colours?: string; onStyle: (id: string) => void; onColours: (id: string | undefined) => void;
    /** a logo's palette in place of whatever colours were chosen before, as one step */
    onBrand: (id: string, brand: Taste["brand"]) => void };
  /** the figures come from the person's own file, which a link does not carry */
  ownData: boolean;
}) {
  const [brandColors, setBrandColors] = useState<string[]>([]);
  const [hexText, setHexText] = useState("");
  const applyBrand = (cols: string[], name: string) => {
    const roles = rolesFromColors(cols);
    if (!roles) return p.toast(tr("没有找到可用的颜色"));
    setBrandColors(cols);
    const t = { ...p.taste, brand: { ...p.taste.brand, ...roles, enabled: true, name } };
    p.setTaste(t);
    const pal = brandPalette(t)!;
    if (p.site) p.site.onBrand(pal.id, t.brand); else p.setPaletteId(pal.id);
    const fx = paletteEffects(pal, p.kind, p.palette);
    const fixed = pal.accent.bg.toLowerCase() !== roles.accent.toLowerCase();
    setLastFx({ title: tr("用「{name}」的品牌色", { name }), items: [...(fixed ? [{ tone: "note" as const, text: tr("logo 的主色 {from} 在浅底上对比度不够，强调色自动加深到 {to}，按钮文字才读得清。", { from: roles.accent, to: pal.accent.bg }) }] : []), ...fx] });
  };
  const page = useRef<Spec | null>(p.spec); page.current = p.spec; // what is on screen, for a picture that takes a moment to read
  useEffect(() => () => { page.current = null; }, []);
  const steps = p.site ? SITE_STEPS : TOOL_STEPS;
  const [step, setStep] = useState(0);
  const at = steps[Math.min(step, steps.length - 1)];
  // `made`: the page this change led to; while it is still the one on screen the notice can take the change back
  const [lastFx, setLastFx] = useState<{ title: string; items: Effect[]; made?: Spec } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  // the page as it is, and with the choice being pointed at (after a moment: passing over a list draws nothing)
  const wear = (pal: Palette, s: { material: Material; motion: MotionLevel; surface: Surface } = { material: p.material, motion: p.motionLevel, surface: p.surface }) => ({ ...paletteVars(pal), ...surfaceVars(s.material, s.motion, s.surface) }) as CSSProperties;
  const now: Shown = { name: tr("现在的样子"), spec: p.spec, style: wear(p.palette), density: p.density };
  const [shown, setShown] = useState<Shown | null>(null), wait = useRef(0);
  const [added, setAdded] = useState<string>();
  const leave = () => { clearTimeout(wait.current); setShown(null); };
  const point = (s: () => Shown) => { clearTimeout(wait.current); wait.current = window.setTimeout(() => setShown(s()), 90); };
  const see: Point = (s) => ({ onPointerEnter: (e) => { if (e.pointerType === "mouse") point(s); }, onPointerLeave: leave, onFocus: (e) => { if (e.target.matches(":focus-visible")) point(s); }, onBlur: leave });
  useEffect(() => () => clearTimeout(wait.current), []);
  useEffect(() => { leave(); }, [p.spec, p.palette, p.material, p.surface, p.motionLevel, p.density, step]); // a choice was kept: the page itself is what there is to see
  const room = useRef<HTMLDivElement>(null); useBarGround(room, "var(--room-night)", "var(--n-0)");

  // 0 方向
  const dirs = useMemo(() => directionsFor(p.spec, p.intent, p.kind, p.taste, p.palette), [p.spec, p.intent, p.kind, p.taste, p.palette]);
  const apart = useMemo(() => new Set(dirs.map((d) => JSON.stringify(d.layout.spec.elements))).size > 1, [dirs]); // with one arrangement for all three there is nothing to mix
  const [mixA, setMixA] = useState<Direction["id"]>("steady");
  const [mixB, setMixB] = useState<Direction["id"]>("distinct");
  const dirShown = (d: Direction): Shown => ({ name: d.name, spec: d.layout.spec, style: wear(d.palette, d.preset), density: d.density });
  const saveBrief = (text: string, name: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "DESIGN.md"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setLastFx({ title: tr("「{name}」的设计说明已下载", { name: name }), items: [{ tone: "note", text: tr("放进 Lovable、v0 的项目说明，或放到代码仓库根目录给 Cursor、Claude Code 读。它们以后做的页面会用这套颜色、字号和间距。") }] });
  };
  const briefOf = (d: Direction) => {
    const kind = (["tool", "marketing", "content", "commerce"].includes(p.kind) ? p.kind : "tool") as "tool";
    // the first screen the page really has, so the brief describes this page and not the default
    const hero = Object.values((d.layout.id !== "current" ? d.layout.spec : p.spec).elements).find((e) => e.type === "Hero")?.props as { layout?: string } | undefined;
    const text = designBrief({ intent: p.intent, kind, palette: d.palette, preset: d.preset, density: d.density, direction: d.name, hero: hero?.layout ?? (hero ? "split" : undefined) });
    saveBrief(text, d.name);
  };
  const useDirection = (d: Direction) => {
    if (d.layout.id !== "current") p.onChange(d.layout.spec);
    p.setPaletteId(d.palette.id);
    p.setMaterial(d.preset.material); p.setSurface(d.preset.surface); p.setMotionLevel(d.preset.motion);
    p.setDensity(d.density);
    setLastFx({ title: tr("用「{name}」", { name: d.name }), items: [{ tone: "note", text: d.pitch }, ...d.costs.map((t) => ({ tone: "bad" as const, text: t }))] });
  };

  // 0 方向 of a website: the look it wears, two packs far from it, then every other one
  const packs = useMemo(() => {
    if (!p.site) return [];
    // a page that wears no named pack (an example, one kept from before the packs) starts from how it looks now
    const own = styleById(p.site.style) ?? { id: "", name: tr("现在的样子"), signature: [] as string[], palette: p.site.own, type: (p.palette as { type?: string }).type ?? "", material: p.material, surface: p.surface, motion: p.motionLevel, density: p.density } as unknown as StylePack;
    const far = farPacks(own, tradesOf(p.intent));
    return [{ pack: own }, ...far.map((pack) => ({ pack, far: true })), ...STYLES.filter((x) => x.id !== own.id && !far.includes(x)).map((pack) => ({ pack }))] as { pack: StylePack; far?: boolean }[];
  }, [p.site?.style, p.site?.own.id, p.intent, p.palette, p.material, p.surface, p.motionLevel, p.density]);
  const packShown = (pack: StylePack): Shown => { if (pack.type) ensureFonts(pack.type); return { name: pack.name, spec: restyle(p.spec, pack), style: styleVars(pack) as CSSProperties, density: pack.density }; };
  const briefOfPack = (x: StylePack) => {
    const hero = Object.values(p.spec.elements).find((e) => e.type === "Hero")?.props as { layout?: string } | undefined;
    saveBrief(designBrief({ intent: p.intent, kind: "marketing", palette: stylePalette(x), preset: { id: x.id, name: x.name, material: x.material, surface: x.surface, motion: x.motion } as never, density: x.density, direction: x.name, hero: hero?.layout ?? (hero ? "split" : undefined) }), x.name);
  };

  // 1 模板
  const templates = useMemo(() => {
    const same = new Set<string>(); // an arrangement that changes nothing on this page is no choice
    const vs = variantsOf(p.spec, p.intent, p.taste).filter((v) => { const k = JSON.stringify(v.spec.elements) + (v.density && v.density !== p.density ? v.density : ""); return !same.has(k) && !!same.add(k); }).slice(0, 4);
    return vs.map((v) => ({ ...v, fx: v.id === "current" ? [] : consequences(p.spec, v.spec, p.intent, p.taste) }));
  }, [p.spec, p.intent, p.taste, p.density]);

  // 2 配色: the automatic pick + three that fit this kind of page, then anything else
  const pals = useMemo(() => {
    const auto = choosePalette(p.kind as never, p.intent);
    const rest = palettes.filter((x) => x.id !== auto.id).sort((a, b) => Number(b.fits.includes(p.kind as never)) - Number(a.fits.includes(p.kind as never)));
    const list = [p.palette, auto, ...rest].filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i).slice(0, 4);
    return list.map((x) => ({ pal: x, fx: paletteEffects(x, p.kind, p.palette) }));
  }, [p.kind, p.intent, p.palette]);

  // 2b 按行业的更多配色: the library (theme/library.ts), narrowed to the trade the request sounds like
  const guessed = useMemo(() => tradesOf(p.intent), [p.intent]);
  const [trade, setTrade] = useState<Trade | "auto" | "all">("auto");
  const more = useMemo(() => {
    const ts = trade === "auto" ? guessed : trade === "all" ? [] : [trade];
    const list = libraryFor(ts, p.kind as never, 8, p.intent);
    return list.length ? list : libraryFor([], "marketing", 8, p.intent);
  }, [trade, guessed, p.kind, p.intent]);

  // 3 功能
  const present = useMemo(() => new Map([...walk(p.spec)].map(([k, e]) => [e.type, k])), [p.spec]);
  const candidates = useMemo(() => {
    if (p.site) return [...new Set([...componentsFor(p.intent), ...SITE_EXTRA, ...present.keys()])].filter((t) => defs[t] && fitsSite(t) && !["Section", "Hero", "Footer"].includes(t)).slice(0, 26);
    const fromData = profileAll(p.datasets).flatMap((d) => suggestComponents(d).map((s) => s.component));
    // a request that names a pattern ("bottom sheet", "撤销", "分页") puts the component that does it first
    return [...new Set([...componentsFor(p.intent), ...fromData, ...EXTRA])].filter((t) => defs[t] && !["Page", "Row", "Shell"].includes(t)).slice(0, 26);
  }, [p.datasets, p.intent, p.site, present]);
  // on a person's website a new block brings no names, prices or figures of ours, as in the editor
  const starts = (type: string) => (p.site ? blankProps(type, p.datasets) : defaultProps(type, p.datasets));
  const toggle = (type: string) => {
    const k = present.get(type);
    const next = withIt(type);
    const fx = consequences(p.spec, next, p.intent, p.taste);
    setAdded(k ? undefined : [...walk(next)].find(([, e]) => e.type === type)?.[0]);
    setLastFx({ title: k ? tr("去掉「{name}」", { name: ZH[type]?.title ?? type }) : tr("加上「{name}」", { name: ZH[type]?.title ?? type }), items: fx, made: next });
    p.onChange(next);
  };
  const withIt = (type: string): Spec => { const k = present.get(type); return k ? remove(p.spec, k) : { ...insert(p.spec, type, starts(type), null).spec, state: p.spec.state }; };
  const preview = (type: string) => consequences(p.spec, withIt(type), p.intent, p.taste);
  const [hover, setHover] = useState<string | null>(null);
  const hoverFx = useMemo(() => (hover ? preview(hover) : []), [hover, p.spec]);

  // 4 质检
  const ch = useMemo(() => coach(p.spec, p.intent, p.taste, p.datasets), [p.spec, p.intent, p.taste, p.datasets]);
  const errors = ch.issues.filter((i) => i.severity === "error");
  const gate = [
    { ok: errors.length === 0, text: errors.length ? tr("{n} 个错误（结构或数据绑定出错，页面可能显示不对）", { n: errors.length }) : tr("没有结构和数据错误") },
    { ok: ch.score >= p.taste.threshold, text: tr("得分 {score}，你设的分数线是 {threshold}", { score: ch.score, threshold: p.taste.threshold }) },
    { ok: !paletteEffects(p.palette, p.kind).some((e) => e.tone === "bad"), text: paletteEffects(p.palette, p.kind).find((e) => e.tone === "bad")?.text ?? tr("配色对比度和页面类型都没问题") },
    { ok: ch.issues.filter((i) => i.severity === "warn").length <= 2, text: tr("{n} 条提醒（风格层面的 AI 味）", { n: ch.issues.filter((i) => i.severity === "warn").length }) },
  ];
  const publish = async () => {
    const slim = withoutEmbeddedPictures(lean(p.spec));
    const code = await encodeShare({ spec: slim.spec, intent: p.intent, palette: p.palette.id });
    const url = shareUrl(code);
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      p.toast(slim.dropped ? tr("分享链接已复制。链接带不了你自己的照片（{n} 张没有带上）；要带照片，请下载网页文件。", { n: slim.dropped }) : tr("分享链接已复制"));
    } catch {
      p.toast(tr("分享链接已生成"));
    }
  };

  const brandCard = (
                <section className="st-brand" aria-label={tr("从 logo 导入品牌色")}>
                    <b>{tr("从 logo 导入品牌色")}</b>
                    <p className="st-why">{tr("上传 logo（PNG/JPG/SVG），提取主色，生成一套 60/30/10 配色，并自动修正对比度。")}</p>
                    <label className="k-btn">
                      {tr("选择 logo")}
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          e.target.value = ""; // the same file can be chosen again
                          if (!f) return;
                          const was = p.spec, cols = await colorsFromImage(f).catch(() => null);
                          if (page.current !== was) return p.toast(tr("读图片的时候页面已经变了，这次没有套用。再选一次 logo 就行。"));
                          if (cols) applyBrand(cols, f.name.replace(/\.[^.]+$/, "")); else p.toast(tr("这张图片打不开。换一张 PNG、JPG 或 SVG 试试。"));
                        }}
                      />
                    </label>
                    <div className="st-hex">
                      <input placeholder={tr("或者粘贴颜色：#0f766e #111827 …")} value={hexText} onChange={(e) => setHexText(e.target.value)} />
                      <button className="k-btn" disabled={!parseHexList(hexText).length} onClick={() => applyBrand(parseHexList(hexText), tr("我的品牌"))}>
                        {tr("生成")}
                      </button>
                    </div>
                    {brandColors.length ? (
                      <div className="st-found">
                        {brandColors.map((c) => (
                          <i key={c} style={{ background: c }} title={c} />
                        ))}
                        <span className="num">{brandColors.join(" ")}</span>
                      </div>
                    ) : null}
                </section>
  );

  const palettesList = (list: (Palette & { type?: string })[]) => list.map((pal) => {
    const pick = () => { if (pal.type) ensureFonts(pal.type); p.setPaletteId(pal.id); const fx = paletteEffects(pal, p.kind, p.palette); setLastFx(fx.length ? { title: tr("换成「{name}」", { name: paletteName(pal) }), items: fx } : null); };
    return <Tile key={pal.id} pal={pal} name={paletteName(pal)} colours={pal.id} on={pal.id === p.palette.id} onPick={pick} see={see(() => { if (pal.type) ensureFonts(pal.type); return pal.id === p.palette.id ? now : { ...now, name: paletteName(pal), style: wear(p.faced(pal)) }; })} />;
  });
  const options = <T extends string>(legend: string, name: string, list: { id: T; name: string; effects: string[] }[], value: T, set: (v: T) => void, look: (v: T) => CSSProperties, title: (n: string) => string) => (
    <fieldset className="st-opts"><legend>{legend}</legend>
      {list.map((m) => <label key={m.id} className="st-chip" data-on={value === m.id || undefined} title={m.effects[0]} {...see(() => ({ ...now, name: m.name, style: look(m.id) }))}>
        <input type="radio" name={name} checked={value === m.id} onChange={() => { set(m.id); setLastFx({ title: title(m.name), items: m.effects.map((text, i) => ({ tone: i === 0 ? "good" as const : "note" as const, text })) }); }} />{m.name}</label>)}
    </fieldset>
  );
  const view = shown ?? { ...now, at: added };

  return (
    <section className="st" aria-label={tr("定制")}>
      <div className="st-panel" ref={room}>
        <ol className="st-steps">
          {steps.map((s, i) => (
            <li key={s}><button aria-current={i === step ? "step" : undefined} onClick={() => { setStep(i); setLastFx(null); setAdded(undefined); }}>{STEP_NAME[s]}</button></li>
          ))}
        </ol>

        <div className="st-body" key={at} tabIndex={0} role="region" aria-label={STEP_NAME[at]}>
          {at === "dirs" && !p.site ? (<>
            <div className="st-tiles st-dirs">
              {dirs.map((d) => <Tile key={d.id} pal={d.palette} name={d.name} note={d.pitch} on={false} onPick={() => useDirection(d)} see={see(() => dirShown(d))} />)}
            </div>
            {apart ? <div className="st-mix">
              <label>{tr("排法取自")}
                <select value={mixA} onChange={(e) => setMixA(e.target.value as Direction["id"])}>{dirs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              </label>
              <label>{tr("外观取自")}
                <select value={mixB} onChange={(e) => setMixB(e.target.value as Direction["id"])}>{dirs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
              </label>
              {(() => { const both = () => mix(dirs.find((d) => d.id === mixA)!, dirs.find((d) => d.id === mixB)!); return <button className="k-btn" onClick={() => useDirection(both())} {...see(() => dirShown(both()))}>{tr("拼起来用")}</button>; })()}
            </div> : null}
            <div className="st-brief"><b>{tr("下载设计说明")}</b><p>{tr("给别的工具照着做的 DESIGN.md。")}</p>
              {dirs.map((d) => <button key={d.id} className="k-btn" onClick={() => briefOf(d)} aria-label={tr("下载设计说明：{name}（DESIGN.md）", { name: d.name })}>{d.name}</button>)}</div>
          </>) : null}

          {at === "dirs" && p.site ? (<>
            <div className="st-tiles st-dirs">
              {packs.map(({ pack, far }, i) => <Tile key={pack.id} pal={i ? pack.palette : p.palette} name={pack.name} note={pack.signature.join(" · ")} badge={far ? tr("差别很大") : undefined} on={!i} onPick={() => { if (i) p.site!.onStyle(pack.id); }} see={see(() => (i ? packShown(pack) : now))} />)}
            </div>
            <div className="st-brief"><b>{tr("下载设计说明")}</b><p>{tr("给别的工具照着做的 DESIGN.md。")}</p>
              <button className="k-btn" onClick={() => briefOfPack(packs[0].pack)} aria-label={tr("下载设计说明：{name}（DESIGN.md）", { name: packs[0].pack.name })}>{packs[0].pack.name}</button></div>
          </>) : null}

          {at === "pal" && p.site ? (<>
            {[{ label: styleById(p.site.style) ? tr("风格自带") : tr("这一页原来的"), list: [{ id: "", name: styleById(p.site.style)?.name ?? paletteName(p.site.own), palette: p.site.own }] }, ...coloursFor(p.site.style)].map((g) => (
              <section key={g.label} aria-label={g.label}>
                <h2 className="st-h">{g.label}</h2>
                <div className="st-tiles st-two">
                  {g.list.map((x) => <Tile key={x.id} pal={x.palette} name={x.name} colours={x.id || "own"} on={x.id ? x.id === p.site!.colours : !p.site!.colours && p.palette.id === x.palette.id} onPick={() => p.site!.onColours(x.id || undefined)} see={see(() => (x.palette.id === p.palette.id ? now : { ...now, name: x.name, style: wear(p.faced(x.palette)) }))} />)}
                </div>
              </section>
            ))}
            {brandCard}
          </>) : null}

          {at === "tpl" ? (
            <div className="st-rows">
              {templates.map((v) => (
                <button key={v.id} type="button" className="st-row" aria-pressed={v.id === "current"} {...see(() => (v.id === "current" ? now : { ...now, name: v.name, spec: v.spec, density: v.density ?? p.density }))}
                  onClick={() => { if (v.id === "current") return; p.onChange(v.spec); if (v.density) p.setDensity(v.density); setLastFx({ title: tr("换成「{name}」", { name: v.name }), items: v.fx }); }}>
                  <b>{v.name}</b><span className="num">{v.score}</span><small>{v.why}</small>
                </button>
              ))}
            </div>
          ) : null}

          {at === "pal" && !p.site ? (<>
            <div className="st-tiles st-two">{palettesList(pals.map((x) => x.pal))}</div>
            <h2 className="st-h">{tr("按行业的更多配色")}</h2>
            <label className="st-trade">
              <span>{tr("行业")}</span>
              <select value={trade} onChange={(e) => setTrade(e.target.value as Trade | "auto" | "all")}>
                <option value="auto">{guessed.length ? tr("按需求猜的：{list}", { list: guessed.map((t) => TRADE_NAME[t]).join(LIST_SEP) }) : tr("没猜出行业，先给通用的")}</option>
                <option value="all">{tr("全部行业")}</option>
                {TRADES.map((t) => <option key={t} value={t}>{TRADE_NAME[t]}</option>)}
              </select>
            </label>
            <div className="st-tiles st-two">{palettesList(more)}</div>
            {brandCard}
            <h2 className="st-h">{tr("质感和动效")}</h2>
            <div className="st-rows">
              {recommendStyles(p.kind, p.intent, p.taste.feedback.filter((f) => f.reasons.includes("太像AI") /* i18n-skip */).length).slice(0, 3).map((r) => (
                <button key={r.id} type="button" className="st-row" aria-pressed={p.material === r.material && p.surface === r.surface && p.motionLevel === r.motion} {...see(() => ({ ...now, name: r.name, style: wear(p.palette, r) }))}
                  onClick={() => {
                    p.setMaterial(r.material); p.setSurface(r.surface); p.setMotionLevel(r.motion);
                    setLastFx({ title: tr("质感：{name}", { name: r.name }), items: [{ tone: "good", text: r.why }, ...SURFACES.find((x) => x.id === r.surface)!.effects.slice(1).map((text) => ({ tone: "note" as const, text }))] });
                  }}>
                  <b>{r.name}</b>{r.recommended ? <span>{tr("推荐")}</span> : null}<small>{r.why}</small>
                </button>
              ))}
            </div>
            <details className="st-more"><summary>{tr("自己逐项选")}</summary>
              {options(tr("表面（内容卡片）"), "surface", SURFACES, p.surface, p.setSurface, (surface) => wear(p.palette, { material: p.material, motion: p.motionLevel, surface }), (name) => tr("表面：{name}", { name }))}
              {options(tr("材质（浮层）"), "material", MATERIALS, p.material, p.setMaterial, (material) => wear(p.palette, { material, motion: p.motionLevel, surface: p.surface }), (name) => tr("材质：{name}", { name }))}
              {options(tr("动效"), "motion", MOTIONS, p.motionLevel, p.setMotionLevel, (motion) => wear(p.palette, { material: p.material, motion, surface: p.surface }), (name) => tr("动效：{name}", { name }))}
            </details>
          </>) : null}

          {at === "feat" ? (
            <div className="st-chips">
              {candidates.map((t) => {
                const on = present.has(t), s = see(() => { const spec = withIt(t); return { ...now, name: on ? tr("去掉「{name}」", { name: ZH[t]?.title ?? t }) : tr("加上「{name}」", { name: ZH[t]?.title ?? t }), spec, at: on ? undefined : [...walk(spec)].find(([, e]) => e.type === t)?.[0] }; });
                return (
                  <button key={t} className="st-chip" data-on={on || undefined} aria-pressed={on} onClick={() => { toggle(t); setHover(null); /* what it did, and the way back, in place of what it would do */ }}
                    onPointerEnter={(e) => { setHover(t); s.onPointerEnter(e); }} onPointerLeave={() => { setHover(null); s.onPointerLeave(); }} onFocus={(e) => { setHover(t); s.onFocus(e); }} onBlur={() => { setHover(null); s.onBlur(); }}>
                    <Icon name={on ? "check" : "add"} size={13} />{ZH[t]?.title ?? t}{defs[t]?.pack === "pro" ? <small>Pro</small> : null}
                  </button>
                );
              })}
            </div>
          ) : null}

          {at === "gate" ? (<>
            <ul className="st-gate">
              {gate.map((g, i) => <li key={i} data-ok={g.ok || undefined}><Icon name={g.ok ? "done" : "warning"} size={16} />{g.text}</li>)}
            </ul>
            {ch.suggestions.length ? <Effects items={ch.suggestions.slice(0, 6).map((s) => ({ tone: s.kind === "ai" ? "note" : "bad", text: tr("{title}：{detail}", { title: s.title, detail: s.detail }) + (s.delta ? tr("（+{n}）", { n: s.delta }) : "") }))} /> : null}
            <div className="st-actions">
              <button className="k-btn primary" onClick={publish}>{gate.every((g) => g.ok) ? tr("发布并复制链接") : tr("仍然发布")}</button>
              {ch.suggestions.some((s) => s.kind === "fix" && (s.delta ?? 0) > 0) ? (
                <button className="k-btn" onClick={() => {
                  const r = fixAll(p.spec, p.intent, p.taste, p.datasets);
                  p.onChange(r.spec);
                  setLastFx({ title: tr("全部修复"), items: [{ tone: "good", text: tr("改了 {n} 处：{list}", { n: r.applied.length, list: r.applied.join(tr("、")) }) }] });
                }}>{tr("全部修复")}</button>
              ) : null}
              <button className="k-btn" onClick={p.onEdit}>{tr("在编辑器里逐块改")}</button>
            </div>
            {link ? (
              <div className="st-link">
                <input readOnly aria-label={tr("分享链接")} value={link} onFocus={(e) => e.currentTarget.select()} />
                <a className="k-btn" href={link} target="_blank" rel="noreferrer">{tr("打开")}</a>
                <p>{p.ownData ? tr("链接里只有页面结构，不含你导入的数据：对方打开看不到这些数字。") : tr("链接里存的是页面结构，不含数据；打开的人看到的是同一个页面，可以“复制一份”接着改。")}</p>
              </div>
            ) : null}
          </>) : null}
        </div>

        {at === "feat" && hover ? (
          <div className="st-said"><b>{ZH[hover]?.title ?? hover}</b><p>{ZH[hover]?.use}</p><Effects items={hoverFx.slice(0, 3)} /></div>
        ) : lastFx && (lastFx.items.length || lastFx.made) ? (
          <div className="st-said st-toast" role="region" tabIndex={0} aria-live="polite" aria-label={lastFx.title}>
            <b>{lastFx.title}</b>
            <button className="k-iconbtn" aria-label={tr("关闭")} onClick={() => setLastFx(null)}><Icon name="close" size={14} /></button>
            <Effects items={lastFx.items} />
            {lastFx.made && lastFx.made === p.spec ? <button className="k-btn" onClick={() => { p.undo(); setLastFx(null); }}>{tr("撤销")}</button> : null}
          </div>
        ) : null}
        {step < steps.length - 1 ? (
          <div className="st-nav"><button className="k-btn primary" onClick={() => { setStep(step + 1); setLastFx(null); setAdded(undefined); }}>{tr("下一步：{step}", { step: STEP_NAME[steps[step + 1]] })}</button></div>
        ) : null}
      </div>

      <div className="st-view" data-trying={(shown && shown.name !== now.name) || undefined}>
        <p className="st-cap"><b>{view.name}</b>{shown && shown.name !== now.name ? <span>{tr("点一下才会改")}</span> : null}</p>
        <BigPage {...view} />
      </div>
    </section>
  );
}
