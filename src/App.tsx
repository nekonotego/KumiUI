import { flushSync } from "react-dom";
/**
 * Playground (v0.3)
 *   生成   rules first (instant) → if the score is under YOUR threshold and a model is connected → model
 *   预览 / 编辑 / 审阅 / 设定 / 模组 / 配色 / Spec / 检查 / A2UI / 提示词
 * The taste profile (设定) is applied everywhere: palettes, density, banned components, rule levels, AI prompt.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useReducer } from "react";
import { schemaHours, schemaType, tradesOf } from "./theme/trades";
import { findComplaints } from "./engine/vocab";
import { isUndo, restyle, type Look } from "./engine/restyle";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "./registry";
import { fillGap } from "./engine/fill";
import { GapSlots } from "./views/GapSlots";
import { NameSlot, SiteSlot } from "./components/marketing";
import { NameIn } from "./views/NameIn";
import { blankProps, compose, isGuess } from "./engine/compose";
import { lint } from "./engine/lint";
import { score } from "./engine/score";
import { applyTaste } from "./engine/pipeline";
import { unsignedMoney, withData, walk, type Spec } from "./engine/spec";
import { buildSystemPrompt } from "./engine/prompt";
import { toA2UI, fromA2UI } from "./engine/a2ui";
import { recipes } from "./engine/recipes";
import { samples as sampleData } from "./data/samples";
import { ImportView } from "./views/ImportView";
import type { Row } from "./engine/infer";
import { checkPalette, choosePalette, paletteById, palettes, paletteVars, type Palette } from "./theme/palettes";
import { LIBRARY } from "./theme/library";
import { STYLES, autoPack, coloursOf, restyle as restyleTo, siteLook, styleById, styleOf, withColours, withSiteLook, withStyle, type SiteLook, type StylePack } from "./theme/styles";
import { paletteName } from "./theme/paletteNames";
import { answerFor, tellAnswer } from "./views/siteComplaint";
import { LookSwitch, darkGround } from "./views/LookSwitch";
import { TYPE_PAIRS, ensureFonts, facesFor, typeById } from "./theme/type";
import "./theme/fonts";
import { surfaceVars, type Material, type MotionLevel, type Surface } from "./theme/surface";
import { judgeLocal } from "./engine/judge";
import { MotionRoot } from "./components/motion";
import { Editor } from "./editor/Editor";
import { Review } from "./views/Review";
import { TasteView } from "./views/TasteView";
import { Forge } from "./views/Forge";
import { GateView } from "./views/GateView";
import { Start } from "./views/Start";
import { useAccount } from "./views/AccountPanel";
import { forAccount, isOperator, MOVED, noAnswer } from "./lib/api";
import type { Facts } from "./engine/intake";
import { asksChange, missingLabel, placeholderTexts, stillMissing, wantsSite, type FactKey } from "./engine/intake";
import { PricingView } from "./views/PricingView";
import { UsageView } from "./views/UsageView";
import { OperatorView } from "./views/OperatorView";
import { PacksView } from "./views/PacksView";
import { Gallery } from "./views/Gallery";
import { Projects } from "./views/Projects";
import { Home } from "./views/Home";
import { Studio } from "./views/Studio";
import { decodeShare } from "./lib/share";
import { Icon } from "./components/icons";
import { ZH } from "./views/galleryCopy";
import { insert, tagKeys } from "./editor/ops";
import { defaultProps } from "./editor/defaults";
import { isDemo } from "./lib/api";
import { api, lean } from "./lib/api";
import { brandPalette, effective, loadTaste, saveTaste, tasteForPrompt, type Feedback, type Taste } from "./taste/taste";
import { learn } from "./taste/learn";
import aiIsh from "../examples/ai-ish.spec.json";
import { UI_CODE, UI_LANG, isLatin, tr as trAny, trIn, type UiGroup } from "./i18n/ui";
const tr = trIn("app");

// translated examples are still read by the recipes (their keywords cover English and Japanese words)
const EXAMPLES = [tr("AI 助手应用"), tr("排班日程"), tr("团队工作台（交互动效）"), tr("我想看看自己的钱花到哪里去了"), tr("管客户和销售管道"), tr("量化策略回测面板"), tr("做一个产品官网，带价格和常见问题"), tr("导入数据的分步页面"), tr("记账 + 客户 + 量化，做成一个工作台"), tr("看销售转化漏斗"), tr("电商订单后台"), tr("SaaS 订阅指标"), tr("客服工单"), tr("项目任务看板"), tr("库存和补货")];
const PRODUCT = tr("我的工作台");
type View = "gate" | "home" | "make" | "pricing" | "usage" | "import" | "page" | "studio" | "gallery" | "edit" | "projects" | "review" | "taste" | "packs" | "palette" | "spec" | "lint" | "a2ui" | "prompt" | "ops" | "forge";
// every view follows the reader's language (src/i18n/ui.ts: ?lang=, then the browser)
const VIEW_LABEL: Record<View, string> = { gate: tr("检查网页"), home: tr("开始"), make: tr("生成页面"), pricing: tr("价格"), usage: tr("用法"), import: tr("数据"), page: tr("预览"), studio: tr("定制"), gallery: tr("组件"), edit: tr("编辑"), projects: tr("我的页面"), review: tr("审阅"), taste: tr("设定"), packs: tr("模组"), palette: tr("配色"), spec: "Spec", lint: tr("检查"), a2ui: "A2UI", prompt: tr("提示词"), ops: tr("运营后台"), forge: tr("组件工坊") };
// the brand is the same word in every language (site, report, panel, title bar)
const BRAND = "KumiUI";
const HOME_TITLE = tr("说需求，出页面");
const HOME_ABOUT = tr("写一句你要的页面，KumiUI 只用你给的内容把它做出来，不替你编。做好以后自己改，再把网站下载成一个文件带走。");
const SHELL = { skip: tr("跳到正文"), nav: tr("主要视图"), more: tr("工作台"), brand: BRAND };
/** views whose component has no h1 of its own: the shell gives them one (visible, or for screen readers where the
 *  view is a full-bleed canvas) */
const SHELL_H1: Partial<Record<View, "visible" | "sr">> = { page: "sr", studio: "sr", edit: "sr", import: "sr", projects: "sr", taste: "visible", packs: "visible", palette: "visible", lint: "visible", spec: "visible", a2ui: "visible", prompt: "visible", ops: "visible" };
/** the product views: a page check and its site, with no generator controls (description box, palette, score, model) */
// (the catalog and the saved pages are for browsing: no generator box or score above them either)
const PRODUCT_VIEWS: View[] = ["gate", "home", "pricing", "usage", "gallery", "projects"];
/**
 * Who each view is for.
 * Front (前台): the person making a site or a page — ask, see the page, keep it, check it, see what it costs.
 * Back (工作台): the workshop behind it — fine-tuning a page, the rules and the review that decide pages, and what a
 * developer takes away. The back views carry the generator's own instruments (palette picker, score, model);
 * the front views never show them.
 */
const NAV: View[] = ["home", "page", "edit", "projects", "gate", "gallery", "pricing"];
const FRONT: View[] = NAV;
const BACK: { label: string; views: View[] }[] = [
  { label: tr("细调这一页"), views: ["studio", "palette", "import"] },
  { label: tr("规则和评审"), views: ["review", "taste", "forge", "packs", "lint"] },
  { label: tr("给开发者"), views: ["usage", "spec", "a2ui", "prompt"] },
  { label: tr("运营（只给运行这个服务的人）"), views: ["ops"] },
];
const MORE: View[] = BACK.flatMap((g) => g.views);
/** rooms that read and write the operator's own store (verdicts, taste, plans): a public site's visitors are not offered
 *  them; the operator opens ?view=ops and enters the token */
const OPERATOR_GROUPS = [BACK[1], BACK[3]];
const viewFromUrl = (): View => {
  const v = new URLSearchParams(location.search).get("view");
  return v === "reset" ? "gate" : v === "make" ? "home" : v && v in VIEW_LABEL ? (v as View) : "home"; // the old second front page now is the front page
};
// joiners between items: Chinese and Japanese punctuation, or English
/** the name of the website a page definition is, or null when it is a page to work in */
const siteOf = (s: Spec): string | null => { const e = Object.values(s.elements).find((x) => x.type === "Site"); return e ? String((e.props as { product?: string }).product ?? "") || "page" : null; };
const hasForm = (s: Spec): boolean => Object.values(s.elements).some((x) => x.type === "Form");
const SEP = isLatin(UI_LANG) ? "; " : UI_LANG === "ja" ? "、" : "；";
const LIST = isLatin(UI_LANG) ? ", " : "、";
const paren = (s: string) => (isLatin(UI_LANG) ? ` (${s})` : `（${s}）`);

/** the page being made in this tab, kept across a reload (sessionStorage: this tab only, gone when it closes).
 *  A reload used to put the example page back and lose the person's own. */
const SESSION = "kumi.session";
type Session = { spec: Spec; asked: string; palette: string | null; voice: string | null; gaps: FactKey[]; density?: "compact" | "comfortable" | null; edited?: boolean;
  /** the saved page it comes from, and whether it is just as it was saved */
  from?: SavedAs; kept?: boolean };
/** where a page on screen is saved. `owner`: the account it belongs to ("" where there are no accounts): signed out, or signed in
 *  as somebody else, it is not there to be saved into */
type SavedAs = { id: string; name: string; owner: string;
  /** the version it was opened from or last saved as: saving over a newer one, made elsewhere, is not done unsaid */
  version?: number };
const readSession = (): Session | null => {
  try { const j = JSON.parse(sessionStorage.getItem(SESSION) ?? "null"); return j && j.spec?.root && j.spec?.elements ? j as Session : null; } catch { return null; }
};
const saved = typeof window !== "undefined" ? readSession() : null;
/** tables imported from a file: kept for this tab only (never sent), apart from the page so an edit does not write them again.
 *  `ds: null`: they were too large to keep, and the page must say so instead of showing the sample's figures */
const DATA = "kumi.data";
type Imported = { name: string; ds: Record<string, Row[]> | null };
const readImported = (): Imported | null => { try { const j = JSON.parse(sessionStorage.getItem(DATA) ?? "null"); return j && typeof j.name === "string" ? j as Imported : null; } catch { return null; } };
const keepImported = (x: Imported | null) => {
  try { if (!x) { sessionStorage.removeItem(DATA); return; } sessionStorage.setItem(DATA, JSON.stringify(x)); }
  catch { try { sessionStorage.setItem(DATA, JSON.stringify({ name: x!.name, ds: null })); } catch { /* storage blocked */ } }
};
const imported = typeof window !== "undefined" ? readImported() : null;

function kindOf(spec: Spec): Palette["fits"][number] {
  return [...walk(spec)].some(([, e]) => e.type === "Site") ? "marketing" : "tool";
}

/** every version of the page, each knowing whether a person changed it by hand: making another page must not throw that work
 *  away, and a page brought back by undo is still theirs */
type Version = { spec: Spec; edited: boolean;
  /** which page this is a version of: changes keep it, another page gets its own. What a page is saved as goes by it, so a
   *  new page is never saved over the last one, and undo back to that one finds it again */
  page: number;
  /** the palette worn with it, noted only where a step changed one that is not written on the page (a logo's colours,
   *  kept whole: every logo's palette has the same id) */
  worn?: Worn };
/** `look`: the rest of a look no style pack names (an example's, a page kept from before the packs), noted when a pack takes its place */
type Worn = { palette: string | null; brand: Taste["brand"]; look?: Look };
let pages = 0;
function useHistory(initial: Spec, byHand: boolean) {
  /** `typing`: the box the step on top is being typed in, and when last: letters typed there right after belong to it. Only
   *  `push` sets it, so undo, redo or another page ends it, and a step that was brought back is not typed over */
  const [stack, setStack] = useState<{ list: Version[]; i: number; typing?: { box: number; at: number } }>({ list: [{ spec: initial, edited: byHand, page: 0 }], i: 0 });
  /** the next version; unless told otherwise (a change of style or colours) it is as hand-made as the one before */
  const push = useCallback((spec: Spec, edited?: boolean, box?: number) => { const at = Date.now(); setStack((h) => {
    const now = h.list[h.i], next: Version = { spec, edited: edited ?? now.edited, page: now.page }, typing = box ? { box, at } : undefined;
    // typed on in the same box, without a pause: one step (a step a letter would also push the page before out of the 60 kept)
    if (box && h.typing?.box === box && at - h.typing.at < 2000) return { list: [...h.list.slice(0, h.i), next], i: h.i, typing };
    return { list: [...h.list.slice(0, h.i + 1), next].slice(-60), i: Math.min(h.i + 1, 59), typing };
  }); }, []);
  /** a step that also takes one palette off and puts another on: undo and redo bring the right one back */
  const pushPalette = useCallback((spec: Spec, from: Worn, to: Worn, edited?: boolean) => setStack((h) => ({ list: [...h.list.slice(0, h.i), { ...h.list[h.i], worn: from }, { spec, edited: edited ?? h.list[h.i].edited, page: h.list[h.i].page, worn: to }].slice(-60), i: Math.min(h.i + 1, 59) })), []);
  /** another page, with the ones before it still there to step back to */
  const turn = useCallback((spec: Spec, edited: boolean, from?: Worn, to?: Worn) => { const page = ++pages; setStack((h) => ({ list: [...h.list.slice(0, h.i), from ? { ...h.list[h.i], worn: from } : h.list[h.i], { spec, edited, page, ...(to ? { worn: to } : {}) }].slice(-60), i: Math.min(h.i + 1, 59) })); return page; }, []);
  const reset = useCallback((spec: Spec, edited = false) => { const page = ++pages; setStack({ list: [{ spec, edited, page }], i: 0 }); return page; }, []);
  /** another version of the page now on screen (the model's design of it): what came before stays reachable */
  const swap = useCallback((spec: Spec, edited = false) => setStack((h) => ({ list: [...h.list.slice(0, h.i), { spec, edited, page: h.list[h.i].page }], i: h.i })), []);
  return {
    spec: stack.list[stack.i].spec,
    edited: stack.list[stack.i].edited,
    version: stack.list[stack.i],
    /** a page a person worked on is somewhere behind this one: starting over would lose it */
    holdsWork: stack.list.slice(0, stack.i + 1).some((v) => v.edited),
    push,
    turn,
    pushPalette,
    reset,
    swap,
    undo: () => setStack((h) => ({ list: h.list, i: Math.max(0, h.i - 1) })),
    redo: () => setStack((h) => ({ list: h.list, i: Math.min(h.list.length - 1, h.i + 1) })),
    canUndo: stack.i > 0,
    canRedo: stack.i < stack.list.length - 1,
  };
}

export function App() {
  const [taste, setTasteRaw] = useState<Taste>(() => loadTaste());
  const [storage, setStorage] = useState(false);
  const setTaste = useCallback(
    (t: Taste) => {
      const next = { ...t, learned: learn(t) };
      saveTaste(next);
      setTasteRaw(next);
      if (storage) api("/api/taste", next, "PUT").catch(() => {}); // server copy, so the CLI / other devices get it
    },
    [storage],
  );
  const [savedAs, setSavedAs] = useState<Record<number, SavedAs>>(saved?.from ? { 0: saved.from } : {}); // by page (Version.page)
  const [intent, setIntent] = useState(saved?.asked || EXAMPLES[0]);
  const [made, setMade] = useState(!!saved); // a page was made in this visit: "this page" joins the front menu
  const [gaps, setGaps] = useState<FactKey[]>(saved?.gaps ?? []); // what the person has not given yet, in their words
  // ?view=gate etc. opens a view directly (links in emails: confirmation, password reset)
  const [view, setViewState] = useState<View>(viewFromUrl);
  // the address bar follows the view (?view=…, keeping ?lang= and the rest), so Back, reload and shared links work;
  // after a change, focus goes to the new view's heading so keyboard and screen-reader users land at its top
  const moved = useRef(false);
  const setView = useCallback((v: View) => {
    setViewState((cur) => {
      if (cur !== v) {
        const u = new URL(location.href);
        if (v === "home") u.searchParams.delete("view"); else u.searchParams.set("view", v);
        history.pushState({ view: v }, "", u.pathname + u.search + u.hash);
        moved.current = true;
      }
      return v;
    });
  }, []);
  useEffect(() => {
    const onPop = () => { moved.current = true; setViewState(viewFromUrl()); };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);
  const [paletteId, setPaletteId] = useState<string | null>(saved?.palette ?? null);
  const [voice, setVoice] = useState<string | null>(saved?.voice ?? null);
  const fromExample = useRef(false);
  const [densityOverride, setDensity] = useState<"compact" | "comfortable" | null>(saved?.density ?? null);
  const stored = <T extends string>(k: string, d: T): T => {
    try {
      return (localStorage.getItem(k) as T) || d;
    } catch {
      return d;
    }
  };
  const [material, setMaterialS] = useState<Material>(() => stored("kumi.material", "solid"));
  const [motionLevel, setMotionS] = useState<MotionLevel>(() => stored("kumi.motion", "standard"));
  const setMaterial = (m: Material) => {
    setMaterialS(m);
    try { localStorage.setItem("kumi.material", m); } catch { /* storage may be blocked */ }
  };
  const [surface, setSurfaceS] = useState<Surface>(() => stored("kumi.surface", "flat"));
  const setSurface = (m: Surface) => {
    setSurfaceS(m);
    try { localStorage.setItem("kumi.surface", m); } catch { /* storage may be blocked */ }
  };
  const setMotionLevel = (m: MotionLevel) => {
    setMotionS(m);
    try { localStorage.setItem("kumi.motion", m); } catch { /* storage may be blocked */ }
  };
  const [a2uiText, setA2uiText] = useState("");
  const [model, setModel] = useState<string | null>(null);
  // the in-browser stand-in answers like a model but designs nothing: a page made with it is dressed as with no model
  const [demoModel, setDemoModel] = useState(false);
  const acct = useAccount();
  // Who may use the model. The operator (a local or team copy, or the public site with the operator's token): every
  // model route. A signed-in account on the public site: having a business site designed, counted by its plan.
  // A visitor who has not signed in: the rules' page in a style pack, made in the browser.
  const [, seeAgain] = useReducer((n: number) => n + 1, 0); // the operator's token was just entered: the menu and the model follow
  const opModel = isOperator() ? model : null;
  const siteModel = opModel ?? (acct.me?.designs ? model : null);
  // a made-up shop from the home page is on screen (its facts are ours, not the person's)
  const [showingExample, setShowingExample] = useState(false);
  const [saveNow, setSaveNow] = useState(false);
  const [path, setPath] = useState<string>(tr("规则组装"));
  const [samples, setSamples] = useState<Record<string, Row[]>>(imported ? imported.ds ?? {} : sampleData);
  const [dataName, setDataName] = useState<string | null>(imported?.name ?? null);
  useEffect(() => { if (imported && !imported.ds) setTimeout(() => toast(tr("“{name}”太大，刷新后没有留下。重新导入一次，页面就有数字了。", { name: imported.name })), 400); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const initial = useMemo(() => (saved ? withData(saved.spec, samples) : applyTaste(compose(EXAMPLES[0], sampleData, { product: PRODUCT }).spec, loadTaste())), []);
  const h = useHistory(initial, !!saved?.edited);
  const owner = acct.on && acct.me ? acct.me.user.id : "";
  const from = savedAs[h.version.page] as SavedAs | undefined;
  const project = from && from.owner === owner ? from : null;
  const [keptSpec, setKeptSpec] = useState<Spec | null>(saved?.kept ? initial : null); // the page exactly as it was last saved or opened
  // The page on screen right now, for work that comes back seconds later (the model's design): what it comes back to
  // may no longer be the page it left. `pageRuns` counts the times a request put a new page on screen.
  const onScreen = useRef(h.spec); onScreen.current = h.spec;
  const pageRuns = useRef(0);
  // the request a page was made from belongs to that page: undo back to it brings its own request, not the last one's
  const asks = useRef<Record<number, { intent: string; asked: string; gaps: FactKey[] }>>({}), pageWas = useRef(h.version.page);
  useEffect(() => {
    const at = h.version.page, had = asks.current[at];
    if (at !== pageWas.current && had) { asked.current = had.asked; setIntent(had.intent); setGaps(had.gaps); }
    else asks.current[at] = { intent, asked: asked.current, gaps };
    pageWas.current = at;
  }, [h.version.page, intent, gaps]);
  // keep the page being made, so a reload or a slip of the back button does not lose it
  useEffect(() => {
    if (!made) return;
    const keep = (spec: Spec) => sessionStorage.setItem(SESSION, JSON.stringify({ spec: lean(spec), asked: asked.current || intent, palette: paletteId, voice, gaps, density: densityOverride, edited: h.edited, from, kept: keptSpec === h.spec }));
    try { keep(h.spec); } catch {
      // the person's photos can be larger than the tab may keep: keep the page without them rather than nothing
      try { keep(JSON.parse(JSON.stringify(lean(h.spec), (k, v) => (k === "src" && typeof v === "string" && v.startsWith("data:") ? "" : v)))); } catch { /* storage blocked */ }
    }
  }, [h.spec, made, paletteId, voice, gaps, densityOverride, h.edited, from, keptSpec]); // eslint-disable-line react-hooks/exhaustive-deps
  const [used, setUsed] = useState<string[]>([]);
  const [nonce, setNonce] = useState(0);
  const [editSel, setEditSel] = useState<string | null>(null);

  // open a shared page (#s=…): render it on the sample data; editing it makes your own copy (remix)
  useEffect(() => {
    decodeShare(location.hash).then((sh) => {
      if (!sh) return;
      setIntent(sh.intent);
      if (sh.palette) setPaletteId(sh.palette);
      h.reset(withData(sh.spec, samples, (sh.spec.state?.ui as Record<string, unknown>) ?? {}));
      setNonce((n) => n + 1);
      setView("page");
      setTimeout(() => toast(tr("这是别人分享的页面。点“定制”或“编辑”就是在你自己的副本上改。")), 400);
    });
  }, []);

  // on a phone the bar is wider than the screen: where the person is stays in sight
  useEffect(() => { const n = document.querySelector<HTMLElement>(".tb-nav"), c = n?.querySelector<HTMLElement>("[aria-current]"); if (n && c) n.scrollLeft = c.offsetLeft - (n.clientWidth - c.offsetWidth) / 2; }, [view]);
  useEffect(() => { if (acct.unread && view === "projects") void acct.reload(); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps -- going there is asking
  useEffect(() => { const f = (e: Event) => toast((e as CustomEvent<string>).detail); window.addEventListener(MOVED, f); return () => window.removeEventListener(MOVED, f); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // asked when the app opens, and again once a server that could not be reached then has answered
  const statusAsked = useRef(false);
  useEffect(() => {
    if (statusAsked.current) return;
    statusAsked.current = true;
    api("/api/status")
      .then(async (j) => {
        setModel(j.ready ? j.model : null); setDemoModel(!!j.demo);
        if (j.storage && isOperator()) {
          setStorage(true);
          const remote = await api<Taste | null>("/api/taste", undefined, "GET");
          if (remote && remote.feedback) setTasteRaw({ ...loadTaste(), ...remote });
        }
      })
      .catch(() => { setModel(null); statusAsked.current = false; });
  }, [acct.loaded]);

  // an example opened from the home page keeps the look it was shown in (palette, type voice, first screen);
  // the next request the person writes goes back to the automatic choice
  // the request behind the page on screen (the ask box also takes complaints about it, which are not requests)
  const asked = useRef(saved?.asked ?? "");
  type Before = Look & { style?: string; site: SiteLook; /** the page before and after that change: still as it was left, it goes back whole */ from?: Spec; to?: Spec };
  const prevLook = useRef<Before[]>([]); // each change made on the person's word, newest last: "改回去" steps back one at a time
  // the pack whose settings (palette, type, material, motion) are on screen: when the page's style changes by any other
  // way (undo, redo, an edit in the workshop), those settings follow it
  const texture = (x: Pick<Look, "material" | "surface" | "motion" | "density">) => { setMaterial(x.material); setSurface(x.surface); setMotionLevel(x.motion); setDensity(x.density); };
  /** everything a style pack sets outside the page itself: the only place that does */
  const wear = (pack: StylePack) => { setPaletteId(pack.palette.id); setVoice(pack.type); texture(pack); };
  const appliedStyle = useRef<string | undefined>(styleOf(h.spec));
  useEffect(() => {
    const id = styleOf(h.spec); if (id === appliedStyle.current) return;
    appliedStyle.current = id; const p = styleById(id);
    if (p) wear(p);
  }, [h.spec]);
  useEffect(() => { const w = h.version.worn; if (!w) return; if (w.look) applyLook(w.look); setPaletteId(w.palette); if (w.brand !== taste.brand) setTaste({ ...taste, brand: w.brand }); }, [h.version]); // eslint-disable-line react-hooks/exhaustive-deps
  // another style for the page on screen: the page morphs into it (View Transitions) unless the person asked for less motion
  const switchStyle = (id: string, byHand?: boolean, look: SiteLook = {}) => {
    const pack = styleById(id); if (!pack) return;
    const next = withSiteLook(restyleTo(h.spec, pack), look);
    prevLook.current.push({ ...lookNow(), from: h.spec, to: next }); // "改回去" steps back to the look before the switch
    const go = () => flushSync(() => { appliedStyle.current = pack.id; wear(pack);
      if (packOnPage) h.push(next, byHand); else h.pushPalette(next, { palette: paletteId, brand: taste.brand, look: lookNow() }, { palette: pack.palette.id, brand: taste.brand }, byHand); });
    const vt = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition;
    if (vt && motionLevel !== "quiet" && !matchMedia("(prefers-reduced-motion: reduce)").matches) vt.call(document, go); else go();
  };
  const run = async (text: string, aiDemo = false, facts?: Facts, look?: { palette: string; hero?: string; type?: string; style?: string }, tool?: boolean) => {
    asked.current = text; prevLook.current = []; setGaps([]); setDrafts({}); setGapAt(null); setShowingExample(!!look); // only the home page's examples come with a look already chosen
    if (look) { setPaletteId(look.palette); setVoice(look.type ?? null); fromExample.current = true;
      const pack = styleById(look.style); appliedStyle.current = look.style; if (pack) texture(pack); }
    else if (fromExample.current) { setPaletteId(null); setVoice(null); fromExample.current = false; }
    setIntent(text.replace(/\s*\n\s*/g, " "));
    setNonce((n) => n + 1);
    if (aiDemo) {
      h.reset(withData(aiIsh as Spec, samples));
      setMade(true);
      setUsed([]);
      setPath(tr("对照样例"));
      return;
    }
    // a complaint about how a page looks, with no page yet and nothing else asked for, is not a request for a page
    if (!facts && !look && findComplaints(text).length && text.trim().length <= 40 && !wantsSite(text) && !tradesOf(text).length && !recipes.some((x) => x.id !== "ai-app" && x.keywords.test(text))) {
      toast(tr("这句是对页面样子的意见，要先有一页才能按它改。先说要做什么页面，比如“咖啡店的网站”或“客户管理”。"));
      return;
    }
    // a website with no model to design it still gets a whole look: a style pack that fits its trade, the same one for the
    // same words (the model, when there is one, picks its own below)
    // (an account's site is dressed the same way first: the model's design replaces it when it comes, and stays if it does not)
    const given = !!look; // an example opened in the look it was shown in stays as shown
    if (!look && (!opModel || demoModel) && !tool && (facts || wantsSite(text))) {
      const pack = autoPack(text, facts?.trade ?? tradesOf(text)[0]);
      look = { palette: pack.palette.id, type: pack.type, style: pack.id };
      appliedStyle.current = pack.id; wear(pack);
      fromExample.current = true;
    }
    const r = compose(text, samples, { product: PRODUCT, ...(facts ? { facts } : {}), ...(look?.hero ? { hero: look.hero } : {}), ...(tool ? { kind: "tool" as const } : {}), ...(styleById(look?.style) ? { plan: styleById(look?.style)!.plan } : {}) });
    setMade(true);
    setGaps((r.missing ?? []).filter((k) => k !== "trade" && k !== "goal")); // the kind of place and the main action are choices, not gaps on the page
    // nothing in the request named a kind of page: say the page on screen is a guess from the sample data, not what was heard
    if (!facts && isGuess(r) && samples === sampleData)
      setTimeout(() => toast(tr("没听出要哪一种页面，先按示例数据放了一页。说清楚是什么页面（比如“咖啡店的网站”“客户管理”“库存”）会更准。")), 300);
    const log: string[] = [];
    const s = applyTaste(r.spec, taste, log);
    const mine = look?.style ? withStyle(s, look.style) : s;
    const my = ++pageRuns.current;
    dropHeldToast(); // an earlier request's "AI is designing" is about a page that this one replaces
    if (h.holdsWork) h.turn(mine, false); else h.reset(mine);
    if (h.edited) { setTimeout(() => toast(tr("做好了新的一页。你改过的上一页还在：点“编辑这一页”，再点“撤销”就能拿回来。")), 300); }
    onScreen.current = mine;
    setUsed(r.used.map((u) => recipes.find((x) => x.id === u.recipe)?.label ?? u.recipe));
    const sc = score(s, text, lint(s, undefined, taste));
    setPath(log.length ? tr("规则组装（{log}）", { log: log.join(SEP) }) : tr("规则组装"));
    // a business site and a model: the model designs it (look, structure, rhythm) from the person's facts, the rules only
    // check it; an example opened in the look it was shown in stays as shown
    if (facts && siteModel && !given) {
      setPath(tr("{model} 正在设计这个页面…", { model: siteModel }));
      // said for as long as the model is at it (it takes several seconds), and followed by how it ended on every way out
      if (!opModel) toast(tr("AI 正在设计这一页，好了会换上。"), true);
      const looks = prevLook.current.length;
      try {
        const j = await api(opModel ? "/api/design" : "/api/me/design", { intent: text, facts });
        if (!opModel) void acct.reload(); // today's count of designs
        // another request has put its own page on screen since: this answer is for a page that is gone, and the newer
        // request holds the notice
        if (my !== pageRuns.current) return;
        if (j.path === "design" && j.spec) {
          const pl = j.plan ?? {};
          const pack = styleById(pl.style);
          // The design was made from what the person first gave. If they have changed the page while the model worked
          // (a word in the editor, another style, another page opened), putting it on would throw their change away:
          // their page stays, and they are told what the model picked and where to choose it themselves, and that the
          // design counted against the day all the same (the owner's rule: what the model made is counted).
          if (onScreen.current !== mine || prevLook.current.length !== looks) {
            setPath(tr("{model} 设计好了，但页面在这期间已经改过，没有换上", { model: siteModel }));
            if (!opModel) toast(pack ? tr("AI 设计好了，但你在这期间已经改了页面，所以没有换上。它选的风格是“{name}”，想用可以在上面的“风格”里选。今天的 AI 设计次数用了一次。", { name: pack.name }) : tr("AI 设计好了，但你在这期间已经改了页面，所以没有换上。今天的 AI 设计次数用了一次。"));
            return;
          }
          h.swap({ ...j.spec, state: { ...s.state, ...(j.spec.state ?? {}) } });
          // a style pack brings its palette, type voice, material, surface and motion; the plan may still name others
          appliedStyle.current = pl.style;
          if (pack) wear(pack);
          if (pl.palette && (!pack || pl.palette !== pack.palette.id)) setPaletteId(pl.palette);
          if (pl.type) setVoice(pl.type);
          if (pl.motion) setMotionLevel(pl.motion);
          if (pl.density) setDensity(pl.density);
          setPath(tr("{model} 设计，规则检查通过", { model: siteModel }) + (pl.why ? tr("：{why}", { why: pl.why }) : ""));
          if (!opModel) toast(tr("AI 设计好了，这一页已经换上。"));
        } else {
          if (j.path !== "no-model") setPath(tr("模型的设计没通过检查，用的是规则拼的页面（{log}）", { log: (j.log ?? []).join(SEP) }));
          if (!opModel) toast(tr("AI 这次没有设计出来。现在这一页是按你的行业配的。"));
        }
      } catch (e) {
        if (my !== pageRuns.current) return; // as above: the newer request holds the notice
        setPath(tr("模型失败，保留规则结果：{msg}", { msg: (e as Error).message }));
        if (!opModel) toast(tr("AI 设计没有用上：{msg}。现在这一页是按你的行业配的。", { msg: (e as Error).message }));
      }
      return;
    }
    // with a model, the model designs every page; the rules' page is only the draft it starts from and the fallback.
    // A business site goes only through /api/design above, which carries the person's facts: the general generator
    // does not have them and would put placeholders where the owner's name and pictures were
    if (opModel && !facts) {
      setPath(tr("{model} 正在设计这个页面…", { model: opModel }));
      try {
        const j = await api("/api/generate", { intent: text, taste, forceLLM: true, designFirst: true });
        h.swap({ ...j.spec, state: { ...s.state, ...(j.spec.state ?? {}), data: samples } });
        setPath(j.path === "llm" ? tr("模型（{log}）", { log: j.log.join(SEP) }) : tr("规则（{log}）", { log: j.log.join(SEP) }));
      } catch (e) {
        setPath(tr("模型失败，保留规则结果：{msg}", { msg: (e as Error).message }));
      }
    }
  };

  const onFeedback = (f: Omit<Feedback, "at" | "intent">, judged?: Spec) => {
    // the dataset: verdict + the exact page it was about (fire-and-forget; demo mode has no store)
    const page = judged ?? spec;
    // the AI's own verdict on the same page, recorded next to the human one (never shown before the human decides)
    const ai = judgeLocal(page, intent, f.palette ? paletteById(f.palette) : palette);
    api("/api/judgments", { ...f, intent, source: view, spec: { ...page, state: { ...page.state, data: undefined } }, scores: { ...(judged ? {} : { score: sc.total, errors }), ai } }).catch(() => {});
    const before = new Set(taste.learned.map((l) => l.id));
    const next = { ...taste, feedback: [...taste.feedback, { ...f, at: new Date().toISOString(), intent }] };
    const learned = learn(next);
    setTaste(next);
    const fresh = learned.filter((l) => !before.has(l.id));
    if (fresh.length) toast(tr("学到了新偏好：{list}（可在「设定」里删除）", { list: fresh.map((l) => l.text).join(SEP) }));
  };

  const spec = h.spec;
  const issues = useMemo(() => lint(spec, undefined, taste), [spec, taste]);
  const sc = useMemo(() => score(spec, intent, issues), [spec, intent, issues]);
  const errors = issues.filter((i) => i.severity === "error").length;
  const eff = effective(taste);
  const brand = brandPalette(taste);
  const allPalettes = brand ? [brand, ...palettes] : palettes;
  // a palette from the wider library (picked in Studio, or carried by a shared page) is found by id as well
  const fromLibrary = paletteId ? LIBRARY.find((p) => p.id === paletteId) ?? (paletteId.startsWith("style-") ? paletteById(paletteId) : undefined) : undefined;
  const basePalette =
    (paletteId && allPalettes.find((p) => p.id === paletteId)) ||
    fromLibrary ||
    brand ||
    choosePalette(kindOf(spec), intent, (p) => (!taste.palettes.length || taste.palettes.includes(p.id)) && !eff.avoidPalettes.includes(p.id));
  // a style pack's own colours (glass whites, gold rules, soft-UI shadows) are drawn for its palette: a palette of the
  // other darkness (from a plan, a complaint or the picker) would leave its words unreadable, so the pack's own is kept
  const packOnPage = styleById(styleOf(spec));
  const picked = coloursOf(spec); // chosen by hand for this page: it stands before every other choice
  const wanted = (picked && LIBRARY.find((p) => p.id === picked)) || basePalette;
  const keptPalette = packOnPage && darkGround(wanted) !== darkGround(packOnPage.palette) ? packOnPage.palette : wanted;
  const face = siteLook(spec).face ?? voice; // chosen for this page on the person's word, or the pack's
  const palette = useMemo(() => (face && TYPE_PAIRS.some((t) => t.id === face) ? { ...keptPalette, type: face, fonts: typeById(face).fonts } : keptPalette), [keptPalette, face]);
  const lookNow = (): Before => ({ material, surface, motion: motionLevel, density, type: (palette as { type?: string }).type ?? "", palette: paletteId, style: styleOf(spec), site: siteLook(spec) });
  const pickColours = (id: string | undefined, byHand?: boolean) => { if (id === picked && (id || !packOnPage || palette.id === packOnPage?.palette.id)) return; prevLook.current.push(lookNow()); const next = withColours(h.spec, id); if (!id && packOnPage) h.pushPalette(next, { palette: paletteId, brand: taste.brand }, { palette: packOnPage.palette.id, brand: taste.brand }, byHand); else h.push(next, byHand); };
  const applyLook = (l: Look) => { texture(l); setVoice(l.type || null); setPaletteId(l.palette); };
  /** a complaint about the page on screen, or "改回去": true when it was handled here (the ask box then keeps the request) */
  const answerComplaint = (text: string): boolean => {
    if (isUndo(text)) {
      const last = prevLook.current.pop();
      if (!last) { toast(tr("没有可以改回去的：还没按你的意见改过这一页。")); setIntent(asked.current); return true; }
      // the style and the colours are on the page itself: put back there, with every word changed since left alone
      const pack = styleById(last.style);
      const back = last.from && last.to === h.spec ? last.from : withSiteLook(last.style === styleOf(h.spec) ? h.spec : pack ? restyleTo(h.spec, pack) : withStyle(h.spec, null), { colours: undefined, face: undefined, roomy: undefined, larger: undefined, ...last.site });
      if (JSON.stringify(back) !== JSON.stringify(h.spec)) { appliedStyle.current = last.style; h.push(back); }
      applyLook(last); setIntent(asked.current);
      toast(tr("改回去了。")); return true;
    }
    let said = findComplaints(text);
    if (!said.length) return false;
    const heard = said.map((c) => tr(c.zh)).join(SEP), PRESS = tr("按钮按下去有回应了");
    if (siteOf(h.spec)) {
      const a = answerFor(said, h.spec, lookNow().type, tradesOf(asked.current)[0], prevLook.current.map((b) => ({ ...b.site, style: b.style, type: b.type })));
      if (a.done.length || a.left.length || !a.rest.length) {
        const press = motionLevel === "quiet" && a.rest.some((c) => c.id === "dead-press");
        if (a.pack) switchStyle(a.pack, undefined, a.look);
        else if (a.done.length || press) { const next = withSiteLook(h.spec, a.look); prevLook.current.push({ ...lookNow(), from: h.spec, to: next }); h.push(next); }
        if (press) setMotionLevel("standard");
        toast(tellAnswer(a, said, press));
        setIntent(asked.current); return true;
      }
      said = a.rest;
    }
    const before = { ...lookNow(), palette: picked ?? paletteId };
    const fs = facesFor(tradesOf(asked.current)[0]);
    const r = restyle(said, before, fs.map((t) => t.id), fs.filter((t) => t.kind === "wide" || t.kind === "slab").map((t) => t.id));
    const DONE = { material: tr("去掉了玻璃和透明效果"), surface: tr("卡片改成平的，不加阴影和描边"), motion: r.next.motion === "quiet" ? tr("动效调到最安静") : PRESS, density: tr("放宽了间距"), type: tr("换了一套适合这个行业的字体（{name}）", { name: typeById(r.next.type).name }), palette: tr("配色换回这个行业的默认配色") };
    const LEFT = { messy: tr("哪些内容可以删，得由你来定：在“编辑”里删掉不需要的区块。"), wordy: tr("哪些字可以删，得由你来定：先删重复的和解释一眼就能看懂的话。"), directions: tr("想整个换个样子，可以到“工作台 → 定制”的“方向”里看三种差别很大的方案。"), palette: tr("想换配色，在右上角的配色菜单里挑一套。") };
    if (r.done.length) { prevLook.current.push(lookNow()); applyLook(r.next);
      if (picked && r.done.includes("palette")) { setPaletteId(paletteId); h.push(withColours(h.spec)); } } // colours that clash and were chosen by hand go back to the page's own
    const what = r.done.length ? tr("按“{heard}”改了：{list}。", { heard, list: r.done.map((k) => DONE[k]).join(SEP) }) : tr("“{heard}”对应的设置已经是这样了。", { heard });
    toast(what + r.left.map((k) => LEFT[k]).join("") + (r.done.length ? tr("说“改回去”可以撤销。") : ""));
    setIntent(asked.current);
    return true;
  };
  useEffect(() => { const t = (palette as { type?: string }).type; if (t) ensureFonts(t); }, [palette]);
  const density = densityOverride ?? eff.density;
  // the finished website as one file (src/lib/exportHtml.ts)
  const previewRef = useRef<HTMLDivElement>(null);
  const [formEmail, setFormEmail] = useState("");
  const [askMail, setAskMail] = useState(false); // the page has a form and nowhere to send it: asked before the file is made, never told afterwards
  const mailBox = useRef<HTMLInputElement>(null);
  useEffect(() => { if (askMail) mailBox.current?.focus(); }, [askMail]); // the box may only be drawn now: an account whose inboxes are used up is asked too
  const [exporting, setExporting] = useState(false);
  const [barPart, setBarPart] = useState<"look" | "get" | null>(null); // on a phone the page comes first: its look and its download open on request
  const [online, setOnline] = useState(false); // "how to put it online" opens by itself once a file has been downloaded
  const exportSite = async (withoutForm = false) => {
    const root = previewRef.current, site = siteOf(spec); if (!root || !site || exporting) return;
    setExporting(true);
    try {
      const { exportHtml, mailOf } = await import("./lib/exportHtml");
      const lead = Object.values(spec.elements).find((e) => e.type === "Hero")?.props as { lead?: string } | undefined;
      // a signed-in account on a server with the form inbox on: the form posts to that account's inbox for this site
      let formAction: string | undefined;
      if (!withoutForm && hasForm(spec) && acct.inbox && acct.me && /^https?:$/.test(location.protocol)) {
        const k = await forAccount("/api/me/inbox", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ label: site }) }).then(async (x) => {
          if (noAnswer(x.status)) throw new Error(noAnswer(x.status)); // a file whose form goes nowhere, when the person was told it goes to their account, is worse than no file yet
          const said = await x.json().catch(() => null);
          if (said?.need === "account") throw new Error(said.error); // somebody else is signed in by now: the form must not go to them
          if (x.ok) return said;
          if (!withoutForm && !mailOf(formEmail) && said?.error) toast(said.error); // no inbox to be had (every one in use): say why, and an address is asked for below
          return null;
        });
        if (k?.key) formAction = `${location.origin}/api/inbox/${k.key}`;
      }
      if (hasForm(spec) && !formAction && !withoutForm && !mailOf(formEmail)) { setAskMail(true); setExporting(false); mailBox.current?.focus(); return; }
      // the shop's own name, address and phone become the file's structured data, so search and maps can read them
      // (the when-and-where band, or the facts on a "place" first screen when there is no band)
      const loc = Object.values(spec.elements).find((e) => e.type === "StoreLocation")?.props as { address?: string; phone?: string; hours?: string } | undefined;
      const heroFacts = (Object.values(spec.elements).find((e) => e.type === "Hero")?.props as { facts?: { label: string; value: string }[] } | undefined)?.facts ?? [];
      const fact = (label: string) => heroFacts.find((x) => x.label === label)?.value;
      const said = trIn("engine"); // the labels were written by the intake, in the engine's words (the app's own may differ: 电话 is "Call" on a button)
      const where = { address: loc?.address ?? fact(said("地址")), phone: loc?.phone ?? fact(said("电话")), hours: loc?.hours ?? fact(said("营业时间")) }; // i18n-skip
      const place = where.address || where.phone ? { type: schemaType(intent), name: site, address: where.address, phone: where.phone, hours: where.hours ? schemaHours(where.hours) : undefined } : undefined;
      const r = await exportHtml(root, { title: site, lang: UI_CODE[UI_LANG], description: lead?.lead, formEmail: withoutForm ? "" : formEmail, formAction, place,
        live: { elements: spec.elements as never, state: { ui: (spec.state as { ui?: unknown } | undefined)?.ui ?? {} }, lang: UI_LANG, say: (group, zh) => (group ? trIn(group as UiGroup) : trAny)(zh) } });
      const url = URL.createObjectURL(new Blob([r.html], { type: "text/html" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: (site.replace(/[\\/:*?"<>|\s]+/g, "-").slice(0, 40) || "page") + ".html" });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      setOnline(true); setAskMail(false);
      const kb = Math.round(r.bytes / 1024);
      // a page still holding a marked gap is not ready to go online: say so before anything else
      const gaps = placeholderTexts().filter((t) => root.textContent?.includes(t)).length;
      toast((gaps ? tr("注意：页面里还有待填的空位（写着“写在这里”的地方），填好再放到网上。") : "") + (r.notes.includes("form-inbox") ? tr("已下载（{kb} KB）。访客提交的内容会存到你的账号里，在“我的页面”的“表单收件”查看。", { kb })
        : r.notes.includes("form-left-out") ? tr("已下载（{kb} KB）。表单没有放进去：填一个收件邮箱再下载，表单才会在里面。", { kb })
        : r.notes.includes("form-mail") ? tr("已下载（{kb} KB）。访客提交表单时，会用他自己的邮件程序发到你填的邮箱。", { kb })
        : tr("已下载（{kb} KB）。这一个文件就是整个网页，放到任何网站空间都能打开。", { kb }))
        + (r.notes.includes("live") ? tr("页面里有要靠脚本才能用的部分（比如复制、加减数量）：文件里带了让它们能用的脚本，只在访客的浏览器里运行，不联网。") : "")
        + (r.notes.includes("script-parts") ? tr("复制按钮、访客打分这类要靠脚本才能用的部分没有放进去。") : "")
        + (r.notes.includes("no-target") ? tr("有按钮在单独一个网页里没有去处（比如选好套餐后的“继续”），没有放进去。") : "")
        + (r.notes.includes("buttons") ? tr("页面里还有要靠脚本才能用的按钮（比如标签页、加减数量、购物车）：在下载的网页里按了没反应，放到网上前先换掉或删掉。") : ""));
    } catch (e) { toast(tr("没有导出成功：{msg}", { msg: (e as Error).message })); }
    setExporting(false);
  };
  // the same page as React code a developer owns (src/lib/exportReact.ts): one file, styles inside
  const exportCode = async () => {
    const root = previewRef.current, site = siteOf(spec); if (!root || !site) return;
    try {
      const { exportReact } = await import("./lib/exportReact");
      const ascii = site.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").trim();
      const r = await exportReact(root, { name: ascii || "page", title: site });
      const url = URL.createObjectURL(new Blob([r.single], { type: "text/plain" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: r.slug + ".tsx" });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast(tr("已下载 {file}：一个 React 组件，样式在里面，运行时不依赖 KumiUI。", { file: r.slug + ".tsx" }) + (r.fonts.length ? tr("字体要另外安装：{pkgs}。", { pkgs: r.fonts.join(" ") }) : "") + (r.notes.includes("form") ? tr("表单还没有去处，要你自己接。") : ""));
    } catch (e) { toast(tr("没有导出成功：{msg}", { msg: (e as Error).message })); }
  };
  // the page as drawn, checked in this browser a moment after it changes (src/lib/pageCheck.ts)
  const [rendered, setRendered] = useState<{ issues: { text: string; count: number; serious: boolean }[]; width: number } | "failed" | null>(null);
  useEffect(() => {
    if (view !== "page") return;
    setRendered(null);
    let live = true;
    const t = setTimeout(async () => {
      const root = previewRef.current; if (!root) return;
      try { const { checkRendered } = await import("./lib/pageCheck"); const r = await checkRendered(root, !!siteOf(spec)); if (live) setRendered(r); } catch { if (live) setRendered("failed"); }
    }, 900);
    return () => { live = false; clearTimeout(t); };
  }, [view, spec, palette, density]);
  const themeStyle = useMemo(() => ({ ...paletteVars(palette), ...surfaceVars(material, motionLevel, surface) }) as React.CSSProperties, [palette, material, motionLevel, surface]);
  useEffect(() => {
    document.title = view === "home" ? BRAND + " · " + HOME_TITLE : `${VIEW_LABEL[view]} · ${BRAND}`;
    // the page's one-line description in the reader's language (index.html carries the English one for readers without script)
    document.querySelector('meta[name="description"]')?.setAttribute("content", HOME_ABOUT);
    if (!moved.current) return;
    moved.current = false;
    // wait for the view to render, then move focus to its h1
    requestAnimationFrame(() => {
      const h = document.querySelector<HTMLElement>("#main h1");
      if (!h) return;
      if (!h.hasAttribute("tabindex")) h.setAttribute("tabindex", "-1");
      h.focus({ preventScroll: true });
      window.scrollTo({ top: 0 });
    });
  }, [view]);
  const more = useRef<HTMLDetailsElement>(null);
  // the More menu closes with Escape (focus back on its button) and when you click or tab outside it
  useEffect(() => {
    const away = (e: Event) => { const d = more.current; if (d?.open && !d.contains(e.target as Node)) d.open = false; };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); };
  }, []);
  const onPopKey = (e: React.KeyboardEvent<HTMLDetailsElement>) => {
    if (e.key !== "Escape" || !e.currentTarget.open) return;
    e.preventDefault();
    e.currentTarget.open = false;
    e.currentTarget.querySelector("summary")?.focus();
  };
  // the front door can hand the check page an address and what the person said was wrong with it
  const [gateInit, setGateInit] = useState<{ url: string; said: string; n: number } | null>(null);
  const product = PRODUCT_VIEWS.includes(view) || view === "ops" || view === "forge"; // the operator view is about the service, not a page: no generator around it
  const usedText = used.length ? paren(used.join(" + ")) : "";
  const ownData = !!dataName && Object.values(spec.elements).some((e) => typeof e.props.source === "string" && Object.hasOwn(samples, e.props.source));
  const lacking = stillMissing(gaps, spec.elements);
  // the places on the page that wait for its owner: filled on the spot, or crossed off
  const [drafts, setDrafts] = useState<Partial<Record<FactKey, string>>>({}), [gapAt, setGapAt] = useState<FactKey | null>(null);
  const nextGap = (k: FactKey) => { const i = lacking.indexOf(k); return lacking[i + 1] ?? lacking[i - 1] ?? null; };
  const giveFact = (k: FactKey, stay = false) => {
    const next = fillGap(h.spec, asked.current, k, drafts[k] ?? "", styleById(styleOf(h.spec))?.plan);
    if (!next || stillMissing([k], next.elements).length) { toast(tr("这样写用不了：{what}", { what: k === "phone" ? tr("电话里要有数字") : k === "link" ? tr("链接要以 https:// 开头") : missingLabel(k) })); return; }
    setDrafts((d) => ({ ...d, [k]: undefined })); setGapAt(stay ? null : nextGap(k)); h.push(next, true);
    toast(tr("“{what}”放上去了。不对的话，到编辑里改或撤销。", { what: missingLabel(k) }));
  };
  const filling = view === "page" && made && !!siteOf(spec) && !showingExample;
  // the name is written in the big line itself when that line is still a gap; everything else in the box below
  const nameGap = filling && lacking.includes("name") ? Object.values(spec.elements).find((e) => e.type === "Hero" && placeholderTexts().includes(String(e.props.title)))?.props.title as string | undefined : undefined;
  const nameIn = nameGap ? { typed: drafts.name ?? "", field: <NameIn gap={nameGap} value={drafts.name ?? ""} onChange={(v) => setDrafts((d) => ({ ...d, name: v }))} onDone={() => giveFact("name", true)} /> } : null;
  const boxed = nameGap ? lacking.filter((k) => k !== "name") : lacking;
  const slots = filling && boxed.length ? (
    <GapSlots gaps={boxed} drafts={drafts} focus={gapAt} onDraft={(k, v) => setDrafts((d) => ({ ...d, [k]: v }))} onFill={giveFact} onDrop={(k) => { setGapAt(nextGap(k)); setGaps((g) => g.filter((x) => x !== k)); }} />
  ) : null;
  const missingText = sc.missing.length ? " · " + tr("缺少：{list}", { list: sc.missing.join(LIST) }) : "";
  const prompt = useMemo(() => (view === "prompt" ? buildSystemPrompt(samples) + tasteForPrompt(taste) : ""), [view, taste]);
  const specText = useMemo(() => JSON.stringify(lean(spec), null, 2), [spec]);
  const a2ui = useMemo(() => (view === "a2ui" ? toA2UI(spec).map((m) => JSON.stringify(m)).join("\n") : ""), [view, spec]);
  const { registry } = getRegistries();
  // the page view renders with element keys so a download knows which drawn part is which element (src/live/)
  const keyed = useMemo(() => tagKeys(spec), [spec]);

  return (
    <div>
      <a className="skip-link" href="#main">{SHELL.skip}</a>
      <header className="tb">
        <button className="tb-brand" onClick={() => setView("home")} aria-label={`${BRAND} · ${VIEW_LABEL.home}`}>
          <svg className="tb-mark" width="24" height="24" viewBox="0 0 24 24" aria-hidden>{/* one kumiko cell: the pieces of a lattice fitted together without nails */}
            <rect x="1.5" y="1.5" width="21" height="21" rx="2" />
            <path d="M12 1.5 1.5 12 12 22.5 22.5 12Z M1.5 1.5 22.5 22.5 M22.5 1.5 1.5 22.5" />
            <rect className="tb-mark-key" x="9" y="9" width="6" height="6" transform="rotate(45 12 12)" />
          </svg>
          <b>{SHELL.brand}</b>
          {project ? <span className="tb-proj">/ {project.name}</span> : null}
        </button>
        <nav className="tb-nav" aria-label={SHELL.nav}>
          {/* the name is the way home; the rest in the order a person reaches for them */}
          {(["page", "edit", "projects", "gallery", "gate", "pricing"] as View[]).filter((v) => (v !== "page" && v !== "edit") || made || view === v).map((v) => (
            <button key={v} aria-current={view === v || undefined} onClick={() => setView(v)}>
              {v === "page" ? tr("这一页") : VIEW_LABEL[v]}
            </button>
          ))}
          {acct.loaded && acct.on && !acct.me && !isOperator() ? <button className="tb-signin" onClick={() => setView("projects")}>{tr("登录")}</button> : null}
          <details className="tb-more" ref={more} onKeyDown={onPopKey}>
            <summary aria-current={!NAV.includes(view) || undefined}>{NAV.includes(view) ? SHELL.more : tr("工作台 · {view}", { view: VIEW_LABEL[view] })}</summary>
            <div className="tb-pop tb-pop-back">
              <p className="tb-pop-note">{isOperator() ? tr("工作台：配色和数据的细调、规则和评审、给开发者的输出。改页面用“编辑”。") : tr("工作台：配色和数据的细调、给开发者的输出。改页面用“编辑”。")}</p>
              {/* an account marked as the operator gets the back office (and only that room) with its own sign-in */}
              {BACK.filter((g) => isOperator() || !OPERATOR_GROUPS.includes(g) || (g === BACK[3] && !!acct.me?.operator)).map((g) => (
                <div key={g.label} role="group" aria-label={g.label} className="tb-pop-group">
                  <span className="tb-pop-h" aria-hidden>{g.label}</span>
                  {g.views.map((v) => (
                    <button
                      key={v}
                      aria-current={view === v || undefined}
                      onClick={(e) => {
                        setView(v);
                        (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
                      }}
                    >
                      {v === "lint" ? (errors ? tr("检查 · {n} 个错误", { n: errors }) : tr("检查 · 通过")) : VIEW_LABEL[v]}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </details>
        </nav>
        {/* the page check and its site are their own product: no page generator, palette or score around them */}
        {!product ? (<>
        <form
          className="tb-cmd"
          onSubmit={(e) => {
            e.preventDefault();
            // with a page on screen, "太土" or "改回去" is about that page: change its look, keep its content
            if ((view === "page" || view === "edit") && Object.keys(spec.elements).length && answerComplaint(intent)) return;
            // a page is only replaced by a request for a page: words about this one, or words not understood, leave it as it is
            if (made && siteOf(spec) && asksChange(intent)) { toast(tr("加一块、删一块、改文字和价格，都在编辑里做：点“编辑这一页”。页面现在没有动。")); setIntent(asked.current); return; }
            if (made && intent.trim() && (samples === sampleData && isGuess(compose(intent, samples)))) {
              toast(tr("没听懂这句，页面没有动。想换样子，可以说“太土了”“颜色不协调”“太挤了”；想加东西或改内容，点“编辑这一页”；想做另一页，说清楚是什么，比如“咖啡店的网站”。"));
              setIntent(asked.current); return;
            }
            run(intent);
            if (view === "home" || view === "make") setView("page");
          }}
        >
          <Icon name="search" size={15} />
          <input value={intent} onChange={(e) => setIntent(e.target.value)} placeholder={view === "page" ? tr("想怎么改？例如：太土了、高级一点、改回去；或写一个新页面") : tr("描述你要的页面，例如：电商订单后台")} aria-label={view === "page" ? tr("改这一页，或描述新页面") : tr("页面描述")} />
          <details className="tb-ex" onKeyDown={onPopKey}>
            <summary>{tr("示例")}</summary>
            <div className="tb-pop tb-pop-ex">
              {EXAMPLES.map((x) => (
                <button
                  key={x}
                  type="button"
                  onClick={(e) => {
                    run(x);
                    if (view === "home" || view === "make") setView("page");
                    (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
                  }}
                >
                  {x}
                </button>
              ))}
              <button
                type="button"
                className="tb-ex-ai"
                onClick={(e) => {
                  run(tr("对照"), true);
                  if (view === "home" || view === "make") setView("page");
                  (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
                }}
              >
                {tr("对照：典型 AI 味页面")}
              </button>
            </div>
          </details>
          <button className="tb-go">{tr("生成")}</button>
        </form>
        {!FRONT.includes(view) ? <div className="tb-right">
          <select className="tb-pal" value={paletteId ?? ""} onChange={(e) => setPaletteId(e.target.value || null)} aria-label={tr("配色")}>
            <option value="">{tr("配色：自动（{name}）", { name: paletteName(palette) })}</option>
            {(fromLibrary ? [fromLibrary, ...allPalettes] : allPalettes).map((p) => (
              <option key={p.id} value={p.id}>
                {paletteName(p)}
              </option>
            ))}
          </select>
          <span className="tb-score" data-good={sc.total >= taste.threshold || undefined} title={path + usedText + missingText}>
            <i />
            <b className="num">{sc.total}</b> {tr("分")}
          </span>
          <span className="tb-model" title={model ? tr("模型：{model}", { model }) : tr("未连接模型（在 .env 里放 ANTHROPIC_API_KEY）")}>
            <i data-on={model && !isDemo() ? true : undefined} />
            {model ? (isDemo() ? tr("演示模型") : model.replace(/^.*?\//, "").slice(0, 18)) : tr("未连接模型")}
          </span>
        </div> : null}
        </>) : null}
      </header>
      <main id="main">
      {SHELL_H1[view] ? <h1 className={SHELL_H1[view] === "sr" ? "k-sr" : "pg-h1"}>{VIEW_LABEL[view]}</h1> : null}
      {view === "page" ? (
        <div className="tb-sub tb-page" data-open={barPart ?? undefined}>
          <span>
            {showingExample && siteOf(spec) ? tr("这是示例：店和内容是编出来的，用来展示样子。点“编辑这一页”换成你自己的。") : lacking.length ? (nameGap ? (v: { list: string }) => tr("还差：{list}。大标题点一下就能写，其余在虚线框里填。", v) : (v: { list: string }) => tr("还差：{list}。在页面的虚线框里直接填。", v))({ list: lacking.map(missingLabel).join(LIST) }) : siteOf(spec) ? tr("页面只用了你给的内容。") : dataName && !Object.keys(samples).length ? tr("“{name}”太大，刷新后没有留下。重新导入一次，页面就有数字了。", { name: dataName }) : ownData ? tr("页面里的数字来自你导入的“{name}”，只留在这个标签页里。", { name: dataName! }) : tr("页面里的数字是示例数据，连上你的数据后换成真的。")}
            {siteOf(spec) && !h.edited ? <button type="button" className="k-btn sm" onClick={() => { setView("home"); window.scrollTo({ top: 0 }); }}>{tr("回去补内容")}</button> : null}
            <button type="button" className="k-btn sm primary" onClick={() => setView("edit")}>{tr("编辑这一页")}</button>
            <button type="button" className="k-btn sm" onClick={() => { setSaveNow(true); setView("projects"); }}>{tr("存到我的页面")}</button>
            {siteOf(spec) ? (<>
              <button type="button" className="k-btn sm tb-fold" aria-expanded={barPart === "look"} onClick={() => setBarPart(barPart === "look" ? null : "look")}>{tr("风格和颜色")}</button>
              <button type="button" className="k-btn sm tb-fold" aria-expanded={barPart === "get"} onClick={() => setBarPart(barPart === "get" ? null : "get")}>{tr("下载网页")}</button>
              <span className="tb-look"><LookSwitch style={styleOf(spec)} colours={picked} palette={palette} onStyle={(id) => switchStyle(id)} onColours={(id) => pickColours(id)} /></span>
            </>) : null}
          </span>
          {siteOf(spec) ? (
            <span className="tb-export">
              {hasForm(spec) && acct.inbox && acct.me && !askMail ? <small className="tb-export-note">{tr("表单提交会存到你的账号")}</small> : hasForm(spec) ? (
                <label className="tb-export-mail">{tr("表单发到这个邮箱")}
                  <input ref={mailBox} type="email" autoComplete="email" value={formEmail} placeholder="name@example.com" aria-invalid={askMail || undefined} aria-describedby={askMail ? "tb-ask-mail" : undefined} onChange={(e) => setFormEmail(e.target.value)} />
                </label>
              ) : null}
              {askMail && hasForm(spec) ? (
                <span className="tb-export-ask">
                  <span id="tb-ask-mail">{tr("还没有下载：页面上的表单要发到哪个邮箱？填好再按下载。不填的话，文件里不会有表单，也不会有通向它的按钮。")}</span>
                  <button type="button" className="k-btn" onClick={() => exportSite(true)}>{tr("不要表单，直接下载")}</button>
                </span>
              ) : null}
              <button type="button" className="k-btn primary" aria-busy={exporting || undefined} onClick={() => exportSite()}>{exporting ? tr("正在打包…") : tr("下载网页文件（HTML）")}</button>
              {/* KumiUI does not host sites: these are places that take the downloaded file as it is, named, not wired in.
                  What each line says was checked against the host's own documentation on 2026-12-25 (Vercel Drop: any file name, a countdown of about an hour without an account, and tried for real on 2026-12-26: some addresses are refused without one; Netlify Drop, tried for real on 2026-12-26: takes the single file, offers to rename it, an hour without an account, and visitors need the password its page shows until it is claimed); check again when touching it. */}
              <details className="tb-online" open={online} onToggle={(e) => setOnline((e.currentTarget as HTMLDetailsElement).open)}>
                <summary>{tr("怎么放到网上")}</summary>
                <ol>
                  <li>{tr("最快：打开")} <a href="https://vercel.com/drop" target="_blank" rel="noopener noreferrer">vercel.com/drop</a>{tr("，把下载的文件拖进去，马上得到一个网址（它问首页用哪个文件时，选这个文件）。不注册的话，这个网址大约一小时后失效，页面上有倒计时；要一直留着，在倒计时结束前点“Claim Project”，注册一个免费账号。有些网络不注册传不上去（页面会说 IP address is blocked），那就先注册，或者用下面的 Netlify Drop。")}</li>
                  <li>{tr("或者")} <a href="https://app.netlify.com/drop" target="_blank" rel="noopener noreferrer">Netlify Drop</a>{tr("：把下载的文件拖进去，它问要不要改名为 index.html 时，点“Rename and deploy”。不注册也有网址，但只留一小时，别人打开要输入那个页面上写着的访问密码；要一直留着、去掉密码，在一小时内点“Claim this site”，注册一个免费账号。")}</li>
                  <li>{tr("已经有网站空间：把这个文件上传上去就行，不需要别的文件。")}</li>
                </ol>
              </details>
              <details className="tb-online">
                <summary>{tr("给开发者")}</summary>
                <p><button type="button" className="k-btn" onClick={exportCode}>{tr("下载 React 代码")}</button></p>
              </details>
            </span>
          ) : null}
        </div>
      ) : null}
      {view === "edit" && made ? (
        <div className="tb-sub">
          <span>{tr("点页面上的任一块改它；在组件库里点一下加一块；改错了用“撤销”。")}</span>
          {siteOf(spec) ? (
            <LookSwitch style={styleOf(spec)} colours={picked} palette={palette} onStyle={(id) => switchStyle(id)} onColours={(id) => pickColours(id)} />
          ) : null}
          <button type="button" className="k-btn sm" onClick={() => setView("page")}>{tr("看完成的样子")}</button>
          <button type="button" className="k-btn sm primary" onClick={() => { setSaveNow(true); setView("projects"); }}>{tr("存到我的页面")}</button>
        </div>
      ) : null}

      {view === "home" && (
        <Start
          datasets={samples}
          ai={!!siteModel && !demoModel}
          themeStyle={themeStyle}
          density={density}
          ownData={samples !== sampleData}
          onGo={(v) => { setView(v); window.scrollTo({ top: 0 }); }}
          onRun={(x, f, look, tool) => { run(x, false, f, look, tool); setView("page"); window.scrollTo({ top: 0 }); }}
          onCheck={(url, said) => { setGateInit({ url, said, n: Date.now() }); setView("gate"); window.scrollTo({ top: 0 }); }}
          onEditMade={(intent, made, look) => {
            // the page from the home page's second panel, exactly as the person left it there (blocks added, look chosen)
            void run(intent, false, undefined, look).then(() => { h.swap(withStyle(made, look.style!), true); setNonce((n) => n + 1); setView("edit"); window.scrollTo({ top: 0 }); });
          }}
        />
      )}
      {view === "pricing" && <PricingView onGo={(v) => { setView(v); window.scrollTo({ top: 0 }); }} />}
      {view === "usage" && <UsageView onGo={(v) => { setView(v); window.scrollTo({ top: 0 }); }} />}
      {view === "make" && (
        <Home
          datasets={samples}
          themeStyle={themeStyle}
          density={density}
          onGo={(v) => setView(v)}
          onRun={(x) => {
            run(x);
            setView("page");
            window.scrollTo({ top: 0 });
          }}
        />
      )}
      {view === "import" && (
        <ImportView
          current={dataName}
          datasets={samples}
          onLoad={(ds, name) => {
            setSamples(ds);
            setDataName(name);
            keepImported({ name, ds });
          }}
          onReset={() => {
            setSamples(sampleData);
            setDataName(null);
            keepImported(null);
          }}
          onBuild={(recipeId, label, ds) => {
            const r = compose(label, ds, { product: PRODUCT, only: recipeId });
            const s2 = withData(applyTaste(dataName ? unsignedMoney(r.spec) : r.spec, taste), samples); // every table stays at hand for the editor
            if (h.holdsWork) h.turn(s2, false); else h.reset(s2);
            setMade(true); setGaps([]); setShowingExample(false); asked.current = label;
            setIntent(label);
            setUsed(r.used.map((u) => recipes.find((x) => x.id === u.recipe)?.label ?? u.recipe));
            setPath(tr("规则组装（你的数据）"));
            setNonce((n) => n + 1);
            setView("page");
          }}
        />
      )}
      {view === "studio" && (
        <Studio
          spec={spec}
          onChange={(x) => h.push(x, true)}
          site={siteOf(spec) ? { style: styleOf(spec), own: packOnPage?.palette ?? basePalette, colours: picked, onStyle: (id) => switchStyle(id, true), onColours: (id) => pickColours(id, true), onBrand: (id, brand) => h.pushPalette(withColours(h.spec), { palette: paletteId, brand: taste.brand }, { palette: id, brand }, true) } : undefined}
          ownData={ownData}
          intent={intent}
          taste={taste}
          datasets={samples}
          palette={palette}
          setPaletteId={setPaletteId}
          kind={kindOf(spec)}
          density={density}
          material={material}
          setMaterial={setMaterial}
          motionLevel={motionLevel}
          setMotionLevel={setMotionLevel}
          surface={surface}
          setSurface={setSurface}
          setDensity={setDensity}
          toast={toast}
          undo={h.undo}
          onEdit={() => setView("edit")}
          setTaste={setTaste}
        />
      )}
      {view === "page" && (<>
        <div className="pg-rendered" role="status" data-export-skip="">
          {rendered === null ? <span>{tr("正在这个浏览器里检查画出来的页面…")}</span>
            : rendered === "failed" ? <span>{tr("这一次没能在浏览器里完成检查。页面本身不受影响；可以到“检查网页”再查。")}</span>
            : rendered.issues.length === 0 ? <span className="ok">{tr("已在这个浏览器里检查画出来的页面（宽 {w} 像素）：没有发现问题。", { w: rendered.width })}<span className="pg-rendered-more">{tr("三种宽度和键盘走查的完整检查在“检查网页”。")}</span></span>
            : <details open={rendered.issues.some((i) => i.serious)}><summary>{tr("在这个浏览器里检查画出来的页面（宽 {w} 像素）：发现 {n} 类问题", { w: rendered.width, n: rendered.issues.length })}</summary>
                <ul>{rendered.issues.map((i, k) => <li key={k}>{i.text}{i.count > 1 ? ` ×${i.count}` : ""}</li>)}</ul></details>}
        </div>
        <div ref={previewRef} className="k-theme pg-preview" onClick={(e) => { const t = e.target as HTMLElement; if (nameGap && !t.closest(".name-in") && t.childElementCount === 0 && t.textContent === nameGap) previewRef.current?.querySelector<HTMLElement>(".name-in")?.focus(); }} style={themeStyle} data-astryx-theme="stone" data-density={density}>
          <NameSlot.Provider value={nameIn}><SiteSlot.Provider value={slots}><MotionRoot>
            <JSONUIProvider key={nonce + spec.root + Object.keys(spec.elements).length} registry={registry} initialState={spec.state}>
              <Renderer spec={keyed as any} registry={registry} />
            </JSONUIProvider>
          </MotionRoot></SiteSlot.Provider></NameSlot.Provider>
        </div>
      </>)}
      {view === "gallery" && (
        <Gallery
          datasets={samples}
          themeStyle={themeStyle}
          density={density}
          onUse={(type) => {
            const data = ["LineChart", "BarList", "MonthGrid", "DataTable", "Kanban", "Timeline", "StatGroup", "Funnel", "Heatmap", "ProgressList"].includes(type);
            const r = insert(spec, type, siteOf(spec) ? blankProps(type, samples) : { ...defaultProps(type, samples), ...(data ? {} : ZH[type]?.demo ?? {}) }, null);
            h.push(r.spec, true);
            setEditSel(r.key);
            setView("edit");
            // let it arrive once (the editor brings its selected block into view itself)
            setTimeout(() => {
              const el = document.querySelector<HTMLElement>(`.ed-frame[data-k="${CSS.escape(r.key)}"]`); if (!el) return;
              const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
              if (!calm) { el.dataset.arrived = ""; el.addEventListener("animationend", () => { delete el.dataset.arrived; }, { once: true }); }
            }, 150);
            toast(tr("已把 {name} 放到页面末尾，可以拖到想要的位置", { name: ZH[type]?.title ?? type }));
          }}
        />
      )}
      {view === "projects" && (
        <Projects
          unread={acct.unread}
          again={() => void acct.reload()}
          base={!acct.loaded ? null : acct.on && acct.me ? "/api/me" : "/api"}
          account={acct.on && acct.me ? { me: acct.me, reload: acct.reload } : undefined}
          signIn={acct.loaded && acct.on && !acct.me && !isOperator() ? { github: acct.github, mail: acct.mail, onDone: acct.reload } : undefined}
          onStart={() => setView("home")}
          onImport={() => setView("import")}
          saveNow={saveNow && made}
          onSavedNow={() => setSaveNow(false)}
          spec={spec}
          intent={intent}
          paletteId={palette.id}
          current={project?.id ?? null}
          toast={toast}
          key={owner} // another account: none of the last one's list, versions or half-typed password
          from={project?.version}
          onSaved={(id, name, version, as) => { setSavedAs((m) => ({ ...m, [h.version.page]: { id, name, owner, version } })); if (as !== "seen") setKeptSpec(h.spec); }}
          onGone={(id) => setSavedAs((m) => Object.fromEntries(Object.entries(m).filter(([, x]) => x.id !== id)))}
          onOpen={(id, name, s, it, pal, version, latest) => {
            const next = withData(s, samples, (s.state?.ui as Record<string, unknown>) ?? {});
            // what was on screen stays one step back; said when it is not saved anywhere else
            let at: number;
            if (made) { at = h.turn(next, true, { palette: paletteId, brand: taste.brand, ...(packOnPage ? {} : { look: lookNow() }) }, { palette: pal ?? paletteId, brand: taste.brand });
              if (h.spec !== keptSpec) setTimeout(() => toast(tr("已打开“{name}”。刚才那一页还没存：点“撤销”就能拿回来。", { name })), 50); }
            else at = h.reset(next, true);
            if (id) setSavedAs((m) => ({ ...m, [at]: { id, name, owner, version } })); // a backup file opened from disk is not one of the saved pages yet
            setKeptSpec(latest ? next : null); setMade(true);
            setIntent(it); asked.current = it; setGaps([]);
            if (pal) setPaletteId(pal);
            setNonce((n) => n + 1);
            setView("edit");
          }}
        />
      )}
      {view === "edit" && (
        <Editor
          key={editSel ?? "editor"}
          initialSelect={editSel}
          spec={spec}
          onChange={(x, typing) => h.push(x, true, typing)}
          undo={h.undo}
          redo={h.redo}
          canUndo={h.canUndo}
          canRedo={h.canRedo}
          datasets={samples}
          themeStyle={themeStyle}
          density={density}
          setDensity={setDensity}
          intent={intent}
          taste={taste}
          modelName={demoModel ? null : opModel}
          ai={isOperator()}
          paletteId={palette.id}
          onFeedback={onFeedback}
        />
      )}
      {view === "review" && (
        <Review
          spec={spec}
          intent={intent}
          taste={taste}
          palette={palette}
          density={density}
          modelReady={!!opModel}
          onFeedback={onFeedback}
          onAdopt={(s, pid, d) => {
            h.push(s);
            setPaletteId(pid);
            setDensity(d);
          }}
        />
      )}
      {view === "taste" && <TasteView taste={taste} onChange={setTaste} />}
      {view === "forge" && <Forge />}
      {view === "packs" && <PacksView />}
      {view === "ops" && <OperatorView onToken={seeAgain} />}
      {view === "gate" && <GateView init={gateInit} />}
      {view === "palette" && <PaletteBoard current={palette.id} onPick={(id) => setPaletteId(id)} extra={brand ? [brand] : []} />}
      {view === "spec" && <pre className="pg-pre">{specText}</pre>}
      {view === "prompt" && <pre className="pg-pre">{prompt}</pre>}
      {view === "a2ui" && (
        <div className="pg-lint">
          <p className="pg-note">{tr("当前页面导出为 Google A2UI v1.0 消息（每行一条）。别的 Agent 可以直接发这些消息让任何 A2UI 客户端渲染；也可以把别人发来的消息贴到下面导入。")}</p>
          <pre className="pg-pre pg-box" tabIndex={0} role="region" aria-label={tr("A2UI 消息")}>{a2ui}</pre>
          <textarea className="ed-json num" rows={6} aria-label={tr("粘贴 A2UI 消息（JSONL 或 JSON 数组）")} placeholder={tr("粘贴 A2UI 消息（JSONL 或 JSON 数组）")} value={a2uiText} onChange={(e) => setA2uiText(e.target.value)} />
          <button
            className="k-btn pg-after"
            onClick={() => {
              try {
                const t = a2uiText.trim();
                const msgs = t.startsWith("[") ? JSON.parse(t) : t.split("\n").filter(Boolean).map((l) => JSON.parse(l));
                const { spec: imported, dropped } = fromA2UI(msgs);
                h.turn(withData(imported, samples, (imported.state?.ui as Record<string, unknown>) ?? {}), true);
                toast(dropped.length ? tr("已导入；不在组件目录里、被丢弃：{list}", { list: dropped.join(", ") }) : tr("已导入"));
                setView("edit");
              } catch (e) {
                toast(tr("导入失败：{msg}", { msg: (e as Error).message }));
              }
            }}
          >
            {tr("导入并编辑")}
          </button>
        </div>
      )}
      {view === "lint" && (
        <div className="pg-lint">
          {issues.length === 0 ? <p>{tr("没有发现问题。")}</p> : null}
          <table className="k-table">
            <tbody>
              {issues.map((i, n) => (
                <tr key={n}>
                  <td style={{ width: 70 }}>
                    <span className={`k-dot ${i.severity === "error" ? "neg" : ""}`} />
                    {i.severity === "error" ? tr("错误") : tr("提醒")}
                  </td>
                  <td className="num" style={{ width: 60 }}>{i.rule}</td>
                  <td className="num pg-lint-at" style={{ width: 150 }}>{i.at}</td>
                  <td style={{ whiteSpace: "normal" }}>{i.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </main>
      <div id="pg-toast" className="pg-toast" role="status" aria-live="polite" />
    </div>
  );
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
/** A short notice at the foot of the window. It goes after a few seconds and takes its words with it: the place it
 *  stands in is read out as the current status, so words left there keep saying something that is over. `hold` keeps
 *  it up for work that is still going on, until the notice that says how the work ended takes its place: whoever
 *  holds a notice owes that second one on every way out. A newer notice always replaces an older one's timer. */
let toastHeld = false;
/** takes a held notice down without a word: for when the work it spoke of no longer concerns the page on screen */
function dropHeldToast() {
  const el = document.getElementById("pg-toast");
  if (!el || !toastHeld) return;
  toastHeld = false; clearTimeout(toastTimer); delete el.dataset.on; el.textContent = "";
}
function toast(msg: string, hold = false) {
  const el = document.getElementById("pg-toast");
  if (!el) return;
  clearTimeout(toastTimer);
  toastHeld = hold;
  el.textContent = msg;
  el.dataset.on = "1";
  // long enough to read: a longer notice stays longer (a sentence that also says what to do next needs more than a glance)
  if (!hold) toastTimer = setTimeout(() => { delete el.dataset.on; toastTimer = setTimeout(() => { el.textContent = ""; }, 400); }, Math.min(12000, Math.max(4200, msg.length * 160)));
}

const FITS: Record<Palette["fits"][number], string> = { tool: tr("工具"), marketing: tr("官网"), content: tr("内容"), commerce: tr("电商") };

function PaletteBoard({ current, onPick, extra }: { current: string; onPick: (id: string) => void; extra: Palette[] }) {
  return (
    <div className="pg-palettes">
      <p className="pg-note">{tr("每套配色只有三种角色色：60% 主色（底和面板）、30% 结构色（侧栏、顶栏、表头、色带）、10% 强调色（主按钮、选中、第一条数据线）。正文颜色算在 60% 里。下面的比例条按这个分量画。")}</p>
      <div className="pg-pal-grid">
        {[...extra, ...palettes].map((p) => {
          const warn = checkPalette(p);
          return (
            <button key={p.id} className="pg-pal-card" data-on={p.id === current || undefined} onClick={() => onPick(p.id)}>
              <div className="pg-ratio">
                <span style={{ flex: 60, background: p.dominant.bg }} />
                <span style={{ flex: 30, background: p.secondary.bg }} />
                <span style={{ flex: 10, background: p.accent.bg }} />
              </div>
              <div className="pg-mini" style={{ background: p.dominant.bg, color: p.dominant.ink, fontFamily: p.fonts.ui }}>
                <div style={{ background: p.secondary.bg, color: p.secondary.ink }} className="pg-mini-side">{tr("导航")}</div>
                <div className="pg-mini-main">
                  <div style={{ background: p.dominant.surface }} className="pg-mini-panel">
                    <span style={{ fontFamily: p.fonts.display, fontWeight: 600 }}>{tr("标题 Aa")}</span>
                    <span style={{ background: p.accent.bg, color: p.accent.ink }} className="pg-mini-btn">{tr("主操作")}</span>
                  </div>
                </div>
              </div>
              <b>{p.name}</b>
              <span className="pg-pal-meta">
                {p.mode === "mixed" ? tr("混合") : p.mode === "dark" ? tr("深色") : tr("浅色")} · {tr("适合 {list}", { list: p.fits.map((f) => FITS[f]).join(LIST) })}
              </span>
              <span className="pg-pal-note">{p.note}</span>
              <span className={warn.length ? "k-neg pg-pal-meta" : "pg-pal-meta"}>{warn.length ? warn.join(SEP) : tr("对比度检查通过（WCAG AA）")}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
