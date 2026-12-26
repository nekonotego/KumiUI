/**
 * 定制 (studio): the guided path from a generated page to a published one.
 *   0 方向   three whole directions far apart (arrangement + palette + surface + density), pick one or mix two
 *   1 模板   3–4 rule-made arrangements, each scored, with what changes vs the current one
 *   2 配色   4 palettes rendered on this page, with contrast/fit problems stated
 *   3 功能   components you can add or remove; each shows its consequence before and after you click
 *   4 质检   the design coach as a publish gate (like Lovable's scan-on-publish), then a share link
 * Feedback appears only when a choice changes something, and it states costs as well as gains.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { paletteName } from "../theme/paletteNames";
import { motion, AnimatePresence } from "motion/react";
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
import { FitThumb } from "./Thumb";
import { coloursFor } from "./LookSwitch";
import { farPacks, restyle, styleById, stylePalette, styleVars, type StylePack } from "../theme/styles";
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

export function Studio(p: {
  spec: Spec;
  onChange: (s: Spec) => void;
  intent: string;
  taste: Taste;
  datasets: Record<string, Row[]>;
  palette: Palette;
  setPaletteId: (id: string) => void;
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
  const style = (pal: Palette) => paletteVars(pal) as CSSProperties;

  // 0 方向
  const dirs = useMemo(() => directionsFor(p.spec, p.intent, p.kind, p.taste, p.palette), [p.spec, p.intent, p.kind, p.taste, p.palette]);
  const apart = useMemo(() => new Set(dirs.map((d) => JSON.stringify(d.layout.spec.elements))).size > 1, [dirs]); // with one arrangement for all three there is nothing to mix
  const [mixA, setMixA] = useState<Direction["id"]>("steady");
  const [mixB, setMixB] = useState<Direction["id"]>("distinct");
  const dirLook = (d: Direction) => ({ ...paletteVars(d.palette), ...surfaceVars(d.preset.material, d.preset.motion, d.preset.surface) }) as CSSProperties;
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
    setStep(1);
  };

  // 0 方向 of a website: the look it wears and two packs far from it, each drawn as this very page
  const packs = useMemo(() => {
    if (!p.site) return [];
    // a page that wears no named pack (an example, one kept from before the packs) starts from how it looks now
    const own = styleById(p.site.style) ?? { id: "", name: tr("现在的样子"), signature: [] as string[], palette: p.site.own, type: (p.palette as { type?: string }).type ?? "", material: p.material, surface: p.surface, motion: p.motionLevel, density: p.density } as unknown as StylePack;
    return [own, ...farPacks(own, tradesOf(p.intent))].map((pack) => ({ pack, spec: pack === own ? p.spec : restyle(p.spec, pack) }));
  }, [p.site?.style, p.site?.own.id, p.intent, p.spec, p.palette, p.material, p.surface, p.motionLevel, p.density]);
  useEffect(() => { packs.forEach((x) => { if (x.pack.type) ensureFonts(x.pack.type); }); }, [packs]);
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
    const next = k ? remove(p.spec, k) : { ...insert(p.spec, type, starts(type), null).spec, state: p.spec.state };
    const fx = consequences(p.spec, next, p.intent, p.taste);
    setLastFx({ title: k ? tr("去掉「{name}」", { name: ZH[type]?.title ?? type }) : tr("加上「{name}」", { name: ZH[type]?.title ?? type }), items: fx, made: next });
    p.onChange(next);
  };
  const preview = (type: string) => {
    const k = present.get(type);
    const next = k ? remove(p.spec, k) : { ...insert(p.spec, type, starts(type), null).spec, state: p.spec.state };
    return consequences(p.spec, next, p.intent, p.taste);
  };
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
                <article className="st-card st-brand">
                  <div className="st-brand-drop">
                    <b>
                      {tr("从 logo 导入品牌色")}{" "}<small className="st-pro">{tr("实验")}</small>
                    </b>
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
                  </div>
                </article>
  );

  return (
    <div className="st">
      <ol className="st-steps">
        {steps.map((s, i) => (
          <li key={s}>
            <button aria-current={i === step || undefined} data-done={i < step || undefined} onClick={() => { setStep(i); setLastFx(null); }}>
              <span className="num">{i + 1}</span>
              {STEP_NAME[s]}
            </button>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait">
        <motion.section key={at} className="st-body" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          {at === "dirs" && !p.site ? (
            <>
              <header className="st-h">
                <h2>{tr("先挑一个方向")}</h2>
                <p>{apart ? tr("同一页、同一份数据，按三种思路整体排好。挑一个再细调；也可以把一个的排法和另一个的外观拼起来。在别的工具里做页面时，下载设计说明给它照着做。") : tr("同一页、同一份数据，三种外观。挑一个再细调。在别的工具里做页面时，下载设计说明给它照着做。")}</p>
              </header>
              <div className="st-grid st-dirs">
                {dirs.map((d) => (
                  <article key={d.id} className="st-card">
                    <div className="st-thumb">
                      <div inert aria-hidden>
                        <FitThumb spec={d.layout.spec} style={dirLook(d)} density={d.density} height={200} pageWidth={1100} />
                      </div>
                      <button className="st-thumb-hit" aria-label={tr("用「{name}」这个方向", { name: d.name })} onClick={() => useDirection(d)} />
                    </div>
                    <div className="st-card-h"><b>{d.name}</b><span className="st-why">{tr("适合：{who}", { who: d.forWhom })}</span></div>
                    <p className="st-why">{d.pitch}</p>
                    <Effects items={d.costs.map((t) => ({ tone: "bad" as const, text: t }))} empty={tr("没有明显的代价。")} />
                    <div className="st-dir-acts">
                      <button className="k-btn" onClick={() => useDirection(d)}>{tr("用这个方向")}</button>
                      <button className="k-btn" onClick={() => briefOf(d)} aria-label={tr("下载设计说明：{name}（DESIGN.md）", { name: d.name })}>{tr("下载设计说明")}</button>
                    </div>
                  </article>
                ))}
              </div>
              {apart ? <div className="st-mix">
                <label>{tr("排法取自")}
                  <select value={mixA} onChange={(e) => setMixA(e.target.value as Direction["id"])}>{dirs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                </label>
                <label>{tr("外观取自")}
                  <select value={mixB} onChange={(e) => setMixB(e.target.value as Direction["id"])}>{dirs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                </label>
                <button className="k-btn" onClick={() => useDirection(mix(dirs.find((d) => d.id === mixA)!, dirs.find((d) => d.id === mixB)!))}>{tr("拼起来用")}</button>
              </div> : null}
            </>
          ) : null}

          {at === "dirs" && p.site ? (
            <>
              <header className="st-h">
                <h2>{tr("先挑一个方向")}</h2>
                <p>{tr("还是你这一页的内容，换三种差别很大的样子。字体、颜色和排法一起换；挑好再改颜色。")}</p>
              </header>
              <div className="st-grid st-dirs">
                {packs.map(({ pack, spec }) => { const on = pack.id === (p.site!.style ?? ""); return (
                  <article key={pack.id} className="st-card" data-on={on || undefined}>
                    <div className="st-thumb">
                      <div inert aria-hidden><FitThumb spec={spec} style={on ? { ...style(p.palette), ...surfaceVars(p.material, p.motionLevel, p.surface) } as CSSProperties : styleVars(pack) as CSSProperties} density={pack.density} height={200} pageWidth={1100} /></div>
                      <button className="st-thumb-hit" aria-label={tr("用「{name}」这个方向", { name: pack.name })} onClick={() => { if (!on) p.site!.onStyle(pack.id); }} />
                    </div>
                    <div className="st-card-h"><b>{pack.name}</b>{on ? <span className="st-why">{tr("当前使用")}</span> : null}</div>
                    <p className="st-why">{pack.signature.join(" · ")}</p>
                    <div className="st-dir-acts">
                      {on ? null : <button className="k-btn" onClick={() => p.site!.onStyle(pack.id)}>{tr("用这个方向")}</button>}
                      <button className="k-btn" onClick={() => briefOfPack(pack)} aria-label={tr("下载设计说明：{name}（DESIGN.md）", { name: pack.name })}>{tr("下载设计说明")}</button>
                    </div>
                  </article>); })}
              </div>
            </>
          ) : null}

          {at === "pal" && p.site ? (
            <>
              <header className="st-h">
                <h2>{tr("选一套配色")}</h2>
                <p>{tr("只换颜色，字体和排版不变。换风格会带回它自己的颜色。")}</p>
              </header>
              <div className="st-grid st-dirs">
                <article className="st-card" data-on="">
                  <div className="st-thumb"><div inert aria-hidden><FitThumb spec={p.spec} style={{ ...style(p.palette), ...surfaceVars(p.material, p.motionLevel, p.surface) } as CSSProperties} density={p.density} height={200} pageWidth={1100} /></div></div>
                  <div className="st-card-h"><b>{paletteName(p.palette)}</b><span className="st-why">{tr("当前使用")}</span></div>
                </article>
                {brandCard}
              </div>
              {[{ label: styleById(p.site.style) ? tr("风格自带") : tr("这一页原来的"), list: [{ id: "", name: styleById(p.site.style)?.name ?? paletteName(p.site.own), palette: p.site.own }] }, ...coloursFor(p.site.style)].map((g) => (
                <section key={g.label} aria-label={g.label}>
                  <h3 className="st-colours-h">{g.label}</h3>
                  <ul className="st-lib">
                    {g.list.map((x) => (
                      <li key={x.id}>
                        <button className="st-lib-b" data-colours={x.id || "own"} aria-pressed={x.id ? x.id === p.site!.colours : !p.site!.colours && p.palette.id === x.palette.id} onClick={() => p.site!.onColours(x.id || undefined)}>
                          <span className="st-sw wide"><i style={{ background: x.palette.dominant.bg, flex: 6 }} /><i style={{ background: x.palette.secondary.bg, flex: 3 }} /><i style={{ background: x.palette.accent.bg, flex: 1 }} /></span>
                          <b>{x.name}</b>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          ) : null}

          {at === "tpl" ? (
            <>
              <header className="st-h">
                <h2>{tr("选一个布局")}</h2>
                <p>{tr("都是同一份数据按规则排出来的。分数是检查器打的，下面写的是换过去会发生什么。")}</p>
              </header>
              <div className="st-grid">
                {templates.map((v) => (
                  <article key={v.id} className="st-card" data-on={v.id === "current" || undefined}>
                    <div className="st-thumb">
                      <div inert aria-hidden>
                        <FitThumb spec={v.spec} style={style(p.palette)} density={v.density ?? p.density} height={200} pageWidth={1100} />
                      </div>
                      <button className="st-thumb-hit"
                      aria-label={tr("使用「{name}」", { name: v.name })}
                      onClick={() => {
                        if (v.id === "current") return;
                        p.onChange(v.spec);
                        if (v.density) p.setDensity(v.density);
                        setLastFx({ title: tr("换成「{name}」", { name: v.name }), items: v.fx });
                      }}
                     />
                    </div>
                    <div className="st-card-h">
                      <b>{v.name}</b>
                      <span className="num st-score" data-low={v.score < p.taste.threshold || undefined}>
                        {v.score}
                      </span>
                    </div>
                    <p className="st-why">{v.why}</p>
                    {v.id === "current" ? <p className="st-fx-empty">{tr("当前使用")}</p> : <Effects items={v.fx.slice(0, 3)} empty={v.density && JSON.stringify(v.spec.elements) === JSON.stringify(p.spec.elements) ? tr("内容和排法都不变，只是间距更紧。") : tr("和当前相比没有实质差别，只是排列不同。")} />}
                  </article>
                ))}
              </div>
            </>
          ) : null}

          {at === "pal" && !p.site ? (
            <>
              <header className="st-h">
                <h2>{tr("选一套配色")}</h2>
                <p>{tr("60% 主色、30% 结构色、10% 强调色。对比度不够或者和页面类型不搭，会直接写出来。")}</p>
              </header>
              <div className="st-grid">
                {brandCard}
                {pals.map(({ pal, fx }) => (
                  <article key={pal.id} className="st-card" data-on={pal.id === p.palette.id || undefined}>
                    <div className="st-thumb">
                      <div inert aria-hidden>
                        <FitThumb spec={p.spec} style={style(pal)} density={p.density} height={200} pageWidth={1100} />
                      </div>
                      <button className="st-thumb-hit"
                      aria-label={tr("使用「{name}」", { name: paletteName(pal) })}
                      onClick={() => {
                        p.setPaletteId(pal.id);
                        setLastFx(fx.length ? { title: tr("换成「{name}」", { name: paletteName(pal) }), items: fx } : null);
                      }}
                     />
                    </div>
                    <div className="st-card-h">
                      <b>{paletteName(pal)}</b>
                      <span className="st-sw">
                        <i style={{ background: pal.dominant.bg, flex: 6 }} />
                        <i style={{ background: pal.secondary.bg, flex: 3 }} />
                        <i style={{ background: pal.accent.bg, flex: 1 }} />
                      </span>
                    </div>
                    <p className="st-why">{pal.note}</p>
                    <Effects items={fx} empty={pal.id === p.palette.id ? tr("当前使用") : undefined} />
                  </article>
                ))}
              </div>
              <header className="st-h st-h2">
                <h2>{tr("按行业的更多配色")}</h2>
                <p>{tr("{n} 套配色，每套带一组字体，都过了和上面一样的对比度检查。饱和的整页底色只适合官网首屏，不适合天天用的后台。", { n: LIBRARY.length })}</p>
              </header>
              <label className="st-trade">
                <span>{tr("行业")}</span>
                <select value={trade} onChange={(e) => setTrade(e.target.value as Trade | "auto" | "all")}>
                  <option value="auto">{guessed.length ? tr("按需求猜的：{list}", { list: guessed.map((t) => TRADE_NAME[t]).join(LIST_SEP) }) : tr("没猜出行业，先给通用的")}</option>
                  <option value="all">{tr("全部行业")}</option>
                  {TRADES.map((t) => <option key={t} value={t}>{TRADE_NAME[t]}</option>)}
                </select>
              </label>
              <ul className="st-lib">
                {more.map((pal) => (
                  <li key={pal.id}>
                    <button className="st-lib-b" aria-pressed={pal.id === p.palette.id}
                      onClick={() => { ensureFonts(pal.type); p.setPaletteId(pal.id); const fx = paletteEffects(pal, p.kind, p.palette); setLastFx(fx.length ? { title: tr("换成「{name}」", { name: paletteName(pal) }), items: fx } : null); }}>
                      <span className="st-sw wide"><i style={{ background: pal.dominant.bg, flex: 6 }} /><i style={{ background: pal.secondary.bg, flex: 3 }} /><i style={{ background: pal.accent.bg, flex: 1 }} /></span>
                      <b>{paletteName(pal)}</b>
                      <span className="st-lib-t">{typeById(pal.type).name}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <header className="st-h st-h2">
                <h2>{tr("质感和动效")}</h2>
                <p>{tr("按页面类型和你以前的选择推荐三种组合，点一下整套换上。想细调可以展开“自己逐项选”。")}</p>
              </header>
              <div className="st-recs">
                {recommendStyles(p.kind, p.intent, p.taste.feedback.filter((f) => f.reasons.includes("太像AI") /* i18n-skip */).length).slice(0, 3).map((r) => {
                  const on = p.material === r.material && p.surface === r.surface && p.motionLevel === r.motion;
                  return (
                    <article key={r.id} className="st-card st-rec" data-on={on || undefined}>
                      <div className="st-thumb">
                        <div inert aria-hidden>
                          <FitThumb spec={p.spec} style={{ ...style(p.palette), ...surfaceVars(r.material, "quiet", r.surface) } as CSSProperties} density={p.density} height={200} pageWidth={1100} />
                        </div>
                        <button className="st-thumb-hit"
                        aria-label={tr("使用「{name}」", { name: r.name })}
                        onClick={() => {
                          p.setMaterial(r.material);
                          p.setSurface(r.surface);
                          p.setMotionLevel(r.motion);
                          setLastFx({ title: tr("质感：{name}", { name: r.name }), items: [{ tone: "good", text: r.why }, ...SURFACES.find((x) => x.id === r.surface)!.effects.slice(1).map((text) => ({ tone: "note" as const, text }))] });
                        }}
                       />
                      </div>
                      <div className="st-card-h">
                        <b>{r.name}</b>
                        {r.recommended ? <small className="st-recbadge">{tr("推荐")}</small> : null}
                      </div>
                      <p className="st-why">{r.why}</p>
                      <p className="st-why st-rec-parts">{MATERIALS.find((m) => m.id === r.material)!.name} · {SURFACES.find((m) => m.id === r.surface)!.name} · {MOTIONS.find((m) => m.id === r.motion)!.name}</p>
                    </article>
                  );
                })}
              </div>
              <details className="st-more">
                <summary>{tr("自己逐项选")}</summary>
              <div className="st-surf st-surf3">
                <fieldset>
                  <legend>{tr("表面（内容卡片）")}</legend>
                  {SURFACES.map((m) => (
                    <label key={m.id} className="st-opt" data-on={p.surface === m.id || undefined}>
                      <input type="radio" name="surface" checked={p.surface === m.id} onChange={() => { p.setSurface(m.id); setLastFx({ title: tr("表面：{name}", { name: m.name }), items: m.effects.map((text, i) => ({ tone: i === 0 ? "good" : "note", text })) }); }} />
                      <span className={`st-srf st-srf-${m.id}`} aria-hidden><i /><i /></span>
                      <b>{m.name}</b>
                      <small>{m.effects[0]}</small>
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>{tr("材质（浮层）")}</legend>
                  {MATERIALS.map((m) => (
                    <label key={m.id} className="st-opt" data-on={p.material === m.id || undefined}>
                      <input type="radio" name="material" checked={p.material === m.id} onChange={() => { p.setMaterial(m.id); setLastFx({ title: tr("材质：{name}", { name: m.name }), items: m.effects.map((text, i) => ({ tone: i === 0 ? "good" : "note", text })) }); }} />
                      <span className={`st-mat st-mat-${m.id}`} aria-hidden><i /><b /></span>
                      <b>{m.name}</b>
                      <small>{m.effects[0]}</small>
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>{tr("动效")}</legend>
                  {MOTIONS.map((m) => (
                    <label key={m.id} className="st-opt" data-on={p.motionLevel === m.id || undefined}>
                      <input type="radio" name="motion" checked={p.motionLevel === m.id} onChange={() => { p.setMotionLevel(m.id); setLastFx({ title: tr("动效：{name}", { name: m.name }), items: m.effects.map((text, i) => ({ tone: i === 0 ? "good" : "note", text })) }); }} />
                      <span className={`st-mot st-mot-${m.id}`} aria-hidden><i /><i /><i /></span>
                      <b>{m.name}</b>
                      <small>{m.effects[0]}</small>
                    </label>
                  ))}
                </fieldset>
              </div>
              </details>
            </>
          ) : null}

          {at === "feat" ? (
            <div className="st-feat">
              <div>
                <header className="st-h">
                  <h2>{tr("加减功能")}</h2>
                  <p>{tr("鼠标停在一项上，右边会先告诉你加上（或去掉）之后会怎样；点了才真的改。")}</p>
                </header>
                <div className="st-chips">
                  {candidates.map((t) => {
                    const on = present.has(t);
                    return (
                      <button key={t} className="st-chip" data-on={on || undefined} data-pro={defs[t]?.pack === "pro" || undefined} onMouseEnter={() => setHover(t)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(t)} onClick={() => toggle(t)}>
                        <Icon name={on ? "check" : "add"} size={13} />
                        {ZH[t]?.title ?? t}
                        {defs[t]?.pack === "pro" ? <small>Pro</small> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
              <aside className="st-side">
                {hover ? (
                  <>
                    <b>
                      {present.has(hover) ? tr("去掉「{name}」会怎样", { name: ZH[hover]?.title ?? hover }) : tr("加上「{name}」会怎样", { name: ZH[hover]?.title ?? hover })}
                    </b>
                    <p className="st-why">{ZH[hover]?.use}</p>
                    <Effects items={hoverFx} empty={tr("对检查结果和版面没有明显影响。")} />
                  </>
                ) : (
                  <p className="st-fx-empty">{tr("把鼠标移到左边任意一项上。")}</p>
                )}
              </aside>
            </div>
          ) : null}

          {at === "gate" ? (
            <div className="st-pub">
              <div>
                <header className="st-h">
                  <h2>{tr("发布前质检")}</h2>
                  <p>{tr("发布前扫一遍设计问题。可以直接发布，但没过的项会写在这里。")}</p>
                </header>
                <ul className="st-gate">
                  {gate.map((g, i) => (
                    <li key={i} data-ok={g.ok || undefined}>
                      <Icon name={g.ok ? "done" : "warning"} size={16} />
                      {g.text}
                    </li>
                  ))}
                </ul>
                <div className="st-actions">
                  {ch.suggestions.some((s) => s.kind === "fix" && (s.delta ?? 0) > 0) ? (
                    <button
                      className="k-btn"
                      onClick={() => {
                        const r = fixAll(p.spec, p.intent, p.taste, p.datasets);
                        p.onChange(r.spec);
                        setLastFx({ title: tr("全部修复"), items: [{ tone: "good", text: tr("改了 {n} 处：{list}", { n: r.applied.length, list: r.applied.join(tr("、")) }) }] });
                      }}
                    >
                      {tr("全部修复")}
                    </button>
                  ) : null}
                  <button className="k-btn" onClick={p.onEdit}>
                    {tr("在编辑器里逐块改")}
                  </button>
                  <button className="k-btn primary" onClick={publish}>
                    {gate.every((g) => g.ok) ? tr("发布并复制链接") : tr("仍然发布")}
                  </button>
                </div>
                {link ? (
                  <div className="st-link">
                    <input readOnly aria-label={tr("分享链接")} value={link} onFocus={(e) => e.currentTarget.select()} />
                    <a className="k-btn" href={link} target="_blank" rel="noreferrer">
                      {tr("打开")}
                    </a>
                    <p className="st-why">{p.ownData ? tr("链接里只有页面结构，不含你导入的数据：对方打开看不到这些数字。") : tr("链接里存的是页面结构，不含数据；打开的人看到的是同一个页面，可以“复制一份”接着改。")}</p>
                  </div>
                ) : null}
              </div>
              <aside className="st-side">
                <b>{tr("还能改的地方")}</b>
                <Effects items={ch.suggestions.slice(0, 6).map((s) => ({ tone: s.kind === "ai" ? "note" : "bad", text: tr("{title}：{detail}", { title: s.title, detail: s.detail }) + (s.delta ? tr("（+{n}）", { n: s.delta }) : "") }))} empty={tr("没有发现问题。")} />
              </aside>
            </div>
          ) : null}
        </motion.section>
      </AnimatePresence>

      <AnimatePresence>
        {lastFx && (lastFx.items.length || lastFx.made) ? (
          <motion.div className="st-toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
            <div className="st-toast-h">
              <b>{lastFx.title}</b>
              <button className="k-iconbtn" aria-label={tr("关闭")} onClick={() => setLastFx(null)}>
                <Icon name="close" size={14} />
              </button>
            </div>
            <Effects items={lastFx.items} />
            {lastFx.made && lastFx.made === p.spec ? <button className="k-btn" onClick={() => { p.undo(); setLastFx(null); }}>{tr("撤销")}</button> : null}
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="st-nav">
        <button className="k-btn" disabled={step === 0} onClick={() => { setStep(step - 1); setLastFx(null); }}>
          {tr("上一步")}
        </button>
        <span className="st-nav-score">
          {tr("当前")}{" "}<b className="num">{ch.score}</b>{" "}{tr("分")}
        </span>
        {step < steps.length - 1 ? (
          <button className="k-btn primary" onClick={() => { setStep(step + 1); setLastFx(null); }}>
            {tr("下一步：{step}", { step: STEP_NAME[steps[step + 1]] })}
          </button>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}
