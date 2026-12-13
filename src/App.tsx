/**
 * Playground (v0.3)
 *   生成   rules first (instant) → if the score is under YOUR threshold and a model is connected → model
 *   预览 / 编辑 / 审阅 / 设定 / 模组 / 配色 / Spec / 检查 / A2UI / 提示词
 * The taste profile (设定) is applied everywhere: palettes, density, banned components, rule levels, AI prompt.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "./registry";
import { compose } from "./engine/compose";
import { lint } from "./engine/lint";
import { score } from "./engine/score";
import { applyTaste } from "./engine/pipeline";
import { withData, walk, type Spec } from "./engine/spec";
import { buildSystemPrompt } from "./engine/prompt";
import { toA2UI, fromA2UI } from "./engine/a2ui";
import { recipes } from "./engine/recipes";
import { samples as sampleData } from "./data/samples";
import { ImportView } from "./views/ImportView";
import type { Row } from "./engine/infer";
import { checkPalette, choosePalette, paletteById, palettes, paletteVars, type Palette } from "./theme/palettes";
import { surfaceVars, type Material, type MotionLevel, type Surface } from "./theme/surface";
import { judgeLocal } from "./engine/judge";
import { MotionRoot } from "./components/motion";
import { Editor } from "./editor/Editor";
import { Review } from "./views/Review";
import { TasteView } from "./views/TasteView";
import { GateView } from "./views/GateView";
import { Landing } from "./views/Landing";
import { PricingView } from "./views/PricingView";
import { UsageView } from "./views/UsageView";
import { PacksView } from "./views/PacksView";
import { Gallery } from "./views/Gallery";
import { Projects } from "./views/Projects";
import { Home } from "./views/Home";
import { Studio } from "./views/Studio";
import { decodeShare } from "./lib/share";
import { Icon } from "./components/icons";
import { ZH } from "./views/galleryCopy";
import { insert } from "./editor/ops";
import { defaultProps } from "./editor/defaults";
import { isDemo } from "./lib/api";
import { api, lean } from "./lib/api";
import { brandPalette, effective, loadTaste, saveTaste, tasteForPrompt, type Feedback, type Taste } from "./taste/taste";
import { learn } from "./taste/learn";
import aiIsh from "../examples/ai-ish.spec.json";

const EXAMPLES = ["AI 助手应用", "排班日程", "团队工作台（交互动效）", "我想看看自己的钱花到哪里去了", "管客户和销售管道", "量化策略回测面板", "做一个产品官网，带价格和常见问题", "导入数据的分步页面", "记账 + 客户 + 量化，做成一个工作台", "看销售转化漏斗", "电商订单后台", "SaaS 订阅指标", "客服工单", "项目任务看板", "库存和补货"];
type View = "gate" | "home" | "make" | "pricing" | "usage" | "import" | "page" | "studio" | "gallery" | "edit" | "projects" | "review" | "taste" | "packs" | "palette" | "spec" | "lint" | "a2ui" | "prompt";
// the shell follows the browser language like the check page; the tools behind "more" are still Chinese-only inside
const SHELL_LANG = (() => { const l = (typeof navigator === "undefined" ? "zh" : navigator.language || "zh").toLowerCase(); return l.startsWith("zh") ? "zh" : l.startsWith("ja") ? "ja" : "en"; })();
const LABELS: Record<"zh" | "en" | "ja", Record<View, string>> = {
  zh: { gate: "检查页面", home: "首页", make: "生成页面", pricing: "价格", usage: "用法", import: "数据", page: "预览", studio: "定制", gallery: "组件", edit: "编辑", projects: "项目", review: "审阅", taste: "设定", packs: "模组", palette: "配色", spec: "Spec", lint: "检查", a2ui: "A2UI", prompt: "提示词" },
  en: { gate: "Check a page", home: "Home", make: "Make a page", pricing: "Pricing", usage: "How to use", import: "Data", page: "Preview", studio: "Customise", gallery: "Components", edit: "Edit", projects: "Projects", review: "Review", taste: "Settings", packs: "Packs", palette: "Colours", spec: "Spec", lint: "Lint", a2ui: "A2UI", prompt: "Prompt" },
  ja: { gate: "ページをチェック", home: "ホーム", make: "ページを作る", pricing: "料金", usage: "使い方", import: "データ", page: "プレビュー", studio: "カスタマイズ", gallery: "コンポーネント", edit: "編集", projects: "プロジェクト", review: "レビュー", taste: "設定", packs: "パック", palette: "配色", spec: "Spec", lint: "チェック", a2ui: "A2UI", prompt: "プロンプト" },
};
const SHELL = { zh: { skip: "跳到正文", home: "组UI 首页", nav: "主要视图", more: "更多", brand: "组UI" }, en: { skip: "Skip to content", home: "KumiUI home", nav: "Main views", more: "More", brand: "KumiUI" }, ja: { skip: "本文へ移動", home: "組UI ホーム", nav: "メインの表示", more: "その他", brand: "組UI" } }[SHELL_LANG];
const VIEW_LABEL = LABELS[SHELL_LANG];
const SHELL_CODE = { zh: "zh-CN", en: "en", ja: "ja" }[SHELL_LANG];

function kindOf(spec: Spec): Palette["fits"][number] {
  return [...walk(spec)].some(([, e]) => e.type === "Site") ? "marketing" : "tool";
}

function useHistory(initial: Spec) {
  const [stack, setStack] = useState<{ list: Spec[]; i: number }>({ list: [initial], i: 0 });
  const push = useCallback((s: Spec) => setStack((h) => ({ list: [...h.list.slice(0, h.i + 1), s].slice(-60), i: Math.min(h.i + 1, 59) })), []);
  const reset = useCallback((s: Spec) => setStack({ list: [s], i: 0 }), []);
  return {
    spec: stack.list[stack.i],
    push,
    reset,
    undo: () => setStack((h) => ({ ...h, i: Math.max(0, h.i - 1) })),
    redo: () => setStack((h) => ({ ...h, i: Math.min(h.list.length - 1, h.i + 1) })),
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
  const [project, setProject] = useState<{ id: string; name: string } | null>(null);
  const [intent, setIntent] = useState(EXAMPLES[0]);
  // ?view=gate etc. opens a view directly (links in emails: confirmation, password reset)
  const [view, setView] = useState<View>(() => {
    const v = new URLSearchParams(location.search).get("view");
    return v === "reset" ? "gate" : v && v in VIEW_LABEL ? (v as View) : SHELL_LANG === "zh" ? "home" : "gate";  // the home page is Chinese; other readers start on the check page
  });
  const [paletteId, setPaletteId] = useState<string | null>(null);
  const [densityOverride, setDensity] = useState<"compact" | "comfortable" | null>(null);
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
  const [path, setPath] = useState<string>("规则组装");
  const [samples, setSamples] = useState<Record<string, Row[]>>(sampleData);
  const [dataName, setDataName] = useState<string | null>(null);
  const initial = useMemo(() => applyTaste(compose(EXAMPLES[0], sampleData, { product: "我的工作台" }).spec, loadTaste()), []);
  const h = useHistory(initial);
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
      setTimeout(() => toast("这是别人分享的页面。点“定制”或“编辑”就是在你自己的副本上改。"), 400);
    });
  }, []);

  useEffect(() => {
    api("/api/status")
      .then(async (j) => {
        setModel(j.ready ? j.model : null);
        if (j.storage) {
          setStorage(true);
          const remote = await api<Taste | null>("/api/taste", undefined, "GET");
          if (remote && remote.feedback) setTasteRaw({ ...loadTaste(), ...remote });
        }
      })
      .catch(() => setModel(null));
  }, []);

  const run = async (text: string, aiDemo = false) => {
    setIntent(text);
    setNonce((n) => n + 1);
    if (aiDemo) {
      h.reset(withData(aiIsh as Spec, samples));
      setUsed([]);
      setPath("对照样例");
      return;
    }
    const r = compose(text, samples, { product: "我的工作台" });
    const log: string[] = [];
    const s = applyTaste(r.spec, taste, log);
    h.reset(s);
    setUsed(r.used.map((u) => recipes.find((x) => x.id === u.recipe)?.label ?? u.recipe));
    const sc = score(s, text, lint(s, undefined, taste));
    setPath(`规则组装${log.length ? `（${log.join("；")}）` : ""}`);
    if (sc.total < taste.threshold && model) {
      setPath(`规则 ${sc.total} 分，低于你设的 ${taste.threshold}，正在交给 ${model}…`);
      try {
        const j = await api("/api/generate", { intent: text, taste });
        h.reset({ ...j.spec, state: { ...s.state, ...(j.spec.state ?? {}), data: samples } });
        setPath(`${j.path === "llm" ? "模型" : "规则"}（${j.log.join("；")}）`);
      } catch (e) {
        setPath(`模型失败，保留规则结果：${(e as Error).message}`);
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
    if (fresh.length) toast(`学到了新偏好：${fresh.map((l) => l.text).join("；")}（可在「设定」里删除）`);
  };

  const spec = h.spec;
  const issues = useMemo(() => lint(spec, undefined, taste), [spec, taste]);
  const sc = useMemo(() => score(spec, intent, issues), [spec, intent, issues]);
  const errors = issues.filter((i) => i.severity === "error").length;
  const eff = effective(taste);
  const brand = brandPalette(taste);
  const allPalettes = brand ? [brand, ...palettes] : palettes;
  const palette =
    (paletteId && allPalettes.find((p) => p.id === paletteId)) ||
    brand ||
    choosePalette(kindOf(spec), intent, (p) => (!taste.palettes.length || taste.palettes.includes(p.id)) && !eff.avoidPalettes.includes(p.id));
  const density = densityOverride ?? eff.density;
  const themeStyle = useMemo(() => ({ ...paletteVars(palette), ...surfaceVars(material, motionLevel, surface) }) as React.CSSProperties, [palette, material, motionLevel, surface]);
  useEffect(() => { document.documentElement.lang = view === "gate" ? SHELL_CODE : "zh-CN"; }, [view]);
  const prompt = useMemo(() => (view === "prompt" ? buildSystemPrompt(samples) + tasteForPrompt(taste) : ""), [view, taste]);
  const specText = useMemo(() => JSON.stringify(lean(spec), null, 2), [spec]);
  const a2ui = useMemo(() => (view === "a2ui" ? toA2UI(spec).map((m) => JSON.stringify(m)).join("\n") : ""), [view, spec]);
  const { registry } = getRegistries();

  return (
    <div>
      <a className="skip-link" href="#main" lang={SHELL_CODE}>{SHELL.skip}</a>
      <header className="tb" lang={SHELL_CODE}>
        <button className="tb-brand" onClick={() => setView("home")} aria-label={SHELL.home}>
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <rect x="1" y="1" width="9" height="9" rx="2" fill="currentColor" />
            <rect x="12" y="1" width="9" height="9" rx="2" fill="currentColor" opacity=".35" />
            <rect x="1" y="12" width="9" height="9" rx="2" fill="currentColor" opacity=".35" />
            <rect x="12" y="12" width="9" height="9" rx="4.5" fill="#d97706" />
          </svg>
          <b>{SHELL.brand}</b>
          {project ? <span className="tb-proj">/ {project.name}</span> : null}
        </button>
        <nav className="tb-nav" aria-label={SHELL.nav}>
          {(["home", "gate", "pricing", "usage", "make", "gallery"] as View[]).map((v) => (
            <button key={v} aria-current={view === v || undefined} onClick={() => setView(v)}>
              {VIEW_LABEL[v]}
            </button>
          ))}
          <details className="tb-more">
            <summary aria-current={!["home", "gate", "pricing", "usage", "make", "gallery"].includes(view) || undefined}>{["home", "gate", "pricing", "usage", "make", "gallery"].includes(view) ? SHELL.more : VIEW_LABEL[view]}</summary>
            <div className="tb-pop">
              {(["page", "studio", "edit", "import", "projects", "review", "taste", "packs", "palette", "lint", "spec", "a2ui", "prompt"] as View[]).map((v) => (
                <button
                  key={v}
                  onClick={(e) => {
                    setView(v);
                    (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
                  }}
                >
                  {v === "lint" ? `检查${errors ? ` · ${errors} 个错误` : " · 通过"}` : VIEW_LABEL[v]}
                </button>
              ))}
            </div>
          </details>
        </nav>
        {/* the page check is its own product: no page generator, palette or score around it */}
        {view !== "gate" ? (<>
        <form
          className="tb-cmd"
          onSubmit={(e) => {
            e.preventDefault();
            run(intent);
            if (view === "home" || view === "make") setView("page");
          }}
        >
          <Icon name="search" size={15} />
          <input value={intent} onChange={(e) => setIntent(e.target.value)} placeholder="描述你要的页面，例如：电商订单后台" aria-label="页面描述" />
          <details className="tb-ex">
            <summary>示例</summary>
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
                  run("对照", true);
                  if (view === "home" || view === "make") setView("page");
                  (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
                }}
              >
                对照：典型 AI 味页面
              </button>
            </div>
          </details>
          <button className="tb-go">生成</button>
        </form>
        <div className="tb-right">
          <select className="tb-pal" value={paletteId ?? ""} onChange={(e) => setPaletteId(e.target.value || null)} aria-label="配色">
            <option value="">配色：自动（{palette.name}）</option>
            {allPalettes.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="tb-score" data-good={sc.total >= taste.threshold || undefined} title={`${path}${used.length ? `（${used.join(" + ")}）` : ""}${sc.missing.length ? ` · 缺少：${sc.missing.join("、")}` : ""}`}>
            <i />
            <b className="num">{sc.total}</b> 分
          </span>
          <span className="tb-model" title={model ? `模型：${model}` : "未连接模型（在 .env 里放 ANTHROPIC_API_KEY）"}>
            <i data-on={model && !isDemo() ? true : undefined} />
            {model ? (isDemo() ? "演示模型" : model.replace(/^.*?\//, "").slice(0, 18)) : "未连接模型"}
          </span>
        </div>
        </>) : null}
      </header>
      {view === "page" ? (
        <div className="tb-sub">
          <span>
            {path}
            {used.length ? `（${used.join(" + ")}）` : ""}
            {sc.missing.length ? ` · 缺少：${sc.missing.join("、")}` : ""} · 分数线 {taste.threshold}
          </span>
          <label>
            <input type="checkbox" checked={density === "compact"} onChange={(e) => setDensity(e.target.checked ? "compact" : "comfortable")} /> 紧凑
          </label>
        </div>
      ) : null}

      <main id="main">
      {view === "home" && <Landing onGo={(v) => { setView(v); window.scrollTo({ top: 0 }); }} />}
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
          }}
          onReset={() => {
            setSamples(sampleData);
            setDataName(null);
          }}
          onBuild={(recipeId, label, ds) => {
            const r = compose(label, ds, { product: "我的工作台", only: recipeId });
            const s2 = applyTaste(r.spec, taste);
            h.reset(s2);
            setIntent(label);
            setUsed(r.used.map((u) => recipes.find((x) => x.id === u.recipe)?.label ?? u.recipe));
            setPath("规则组装（你的数据）");
            setNonce((n) => n + 1);
            setView("studio");
          }}
        />
      )}
      {view === "studio" && (
        <Studio
          spec={spec}
          onChange={h.push}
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
          onEdit={() => setView("edit")}
          setTaste={setTaste}
        />
      )}
      {view === "page" && (
        <div className="k-theme pg-preview" style={themeStyle} data-astryx-theme="stone" data-density={density}>
          <MotionRoot>
            <JSONUIProvider key={nonce + spec.root + Object.keys(spec.elements).length} registry={registry} initialState={spec.state}>
              <Renderer spec={spec as any} registry={registry} />
            </JSONUIProvider>
          </MotionRoot>
        </div>
      )}
      {view === "gallery" && (
        <Gallery
          datasets={samples}
          themeStyle={themeStyle}
          density={density}
          onUse={(type) => {
            const data = ["LineChart", "BarList", "MonthGrid", "DataTable", "Kanban", "Timeline", "StatGroup", "Funnel", "Heatmap", "ProgressList"].includes(type);
            const r = insert(spec, type, { ...defaultProps(type, samples), ...(data ? {} : ZH[type]?.demo ?? {}) }, null);
            h.push(r.spec);
            setEditSel(r.key);
            setView("edit");
            toast(`已把 ${ZH[type]?.title ?? type} 放到页面末尾，可以拖到想要的位置`);
          }}
        />
      )}
      {view === "projects" && (
        <Projects
          spec={spec}
          intent={intent}
          paletteId={palette.id}
          current={project?.id ?? null}
          toast={toast}
          onSaved={(id, name) => setProject({ id, name })}
          onOpen={(id, name, s, it, pal) => {
            setProject({ id, name });
            setIntent(it);
            if (pal) setPaletteId(pal);
            h.reset(withData(s, samples, (s.state?.ui as Record<string, unknown>) ?? {}));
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
          onChange={h.push}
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
          modelName={model}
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
          modelReady={!!model}
          onFeedback={onFeedback}
          onAdopt={(s, pid, d) => {
            h.push(s);
            setPaletteId(pid);
            setDensity(d);
          }}
        />
      )}
      {view === "taste" && <TasteView taste={taste} onChange={setTaste} />}
      {view === "packs" && <PacksView />}
      {view === "gate" && <GateView />}
      {view === "palette" && <PaletteBoard current={palette.id} onPick={(id) => setPaletteId(id)} extra={brand ? [brand] : []} />}
      {view === "spec" && <pre className="pg-pre">{specText}</pre>}
      {view === "prompt" && <pre className="pg-pre">{prompt}</pre>}
      </main>
      {view === "a2ui" && (
        <div className="pg-lint">
          <p className="pg-note">当前页面导出为 Google A2UI v1.0 消息（每行一条）。别的 Agent 可以直接发这些消息让任何 A2UI 客户端渲染；也可以把别人发来的消息贴到下面导入。</p>
          <pre className="pg-pre pg-box">{a2ui}</pre>
          <textarea className="ed-json num" rows={6} placeholder="粘贴 A2UI 消息（JSONL 或 JSON 数组）" value={a2uiText} onChange={(e) => setA2uiText(e.target.value)} />
          <button
            className="k-btn"
            style={{ marginTop: 8 }}
            onClick={() => {
              try {
                const t = a2uiText.trim();
                const msgs = t.startsWith("[") ? JSON.parse(t) : t.split("\n").filter(Boolean).map((l) => JSON.parse(l));
                const { spec: imported, dropped } = fromA2UI(msgs);
                h.push(withData(imported, samples, (imported.state?.ui as Record<string, unknown>) ?? {}));
                toast(dropped.length ? `已导入；不在组件目录里、被丢弃：${dropped.join(", ")}` : "已导入");
                setView("edit");
              } catch (e) {
                toast(`导入失败：${(e as Error).message}`);
              }
            }}
          >
            导入并编辑
          </button>
        </div>
      )}
      {view === "lint" && (
        <div className="pg-lint">
          {issues.length === 0 ? <p>没有发现问题。</p> : null}
          <table className="k-table">
            <tbody>
              {issues.map((i, n) => (
                <tr key={n}>
                  <td style={{ width: 70 }}>
                    <span className={`k-dot ${i.severity === "error" ? "neg" : ""}`} />
                    {i.severity === "error" ? "错误" : "提醒"}
                  </td>
                  <td className="num" style={{ width: 60 }}>{i.rule}</td>
                  <td className="num" style={{ width: 150, color: "var(--n-500)" }}>{i.at}</td>
                  <td style={{ whiteSpace: "normal" }}>{i.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div id="pg-toast" className="pg-toast" />
    </div>
  );
}

function toast(msg: string) {
  const el = document.getElementById("pg-toast");
  if (!el) return;
  el.textContent = msg;
  el.dataset.on = "1";
  setTimeout(() => delete el.dataset.on, 4200);
}

function PaletteBoard({ current, onPick, extra }: { current: string; onPick: (id: string) => void; extra: Palette[] }) {
  return (
    <div className="pg-palettes">
      <p className="pg-note">每套配色只有三种角色色：60% 主色（底和面板）、30% 结构色（侧栏、顶栏、表头、色带）、10% 强调色（主按钮、选中、第一条数据线）。正文颜色算在 60% 里。下面的比例条按这个分量画。</p>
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
                <div style={{ background: p.secondary.bg, color: p.secondary.ink }} className="pg-mini-side">导航</div>
                <div className="pg-mini-main">
                  <div style={{ background: p.dominant.surface }} className="pg-mini-panel">
                    <span style={{ fontFamily: p.fonts.display, fontWeight: 600 }}>标题 Aa</span>
                    <span style={{ background: p.accent.bg, color: p.accent.ink }} className="pg-mini-btn">主操作</span>
                  </div>
                </div>
              </div>
              <b>{p.name}</b>
              <span className="pg-pal-meta">
                {p.mode === "mixed" ? "混合" : p.mode === "dark" ? "深色" : "浅色"} · 适合 {p.fits.map((f) => ({ tool: "工具", marketing: "官网", content: "内容", commerce: "电商" })[f]).join("、")}
              </span>
              <span className="pg-pal-note">{p.note}</span>
              <span className={warn.length ? "k-neg pg-pal-meta" : "pg-pal-meta"}>{warn.length ? warn.join("；") : "对比度检查通过（WCAG AA）"}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
