/**
 * Editor = Figma Make's "point and edit" + A2UI's "agent proposes, client renders from its catalog".
 *
 *  left    one column: the blocks to add, drawn as they look on this page (click, or drag onto the page); the settings
 *          of the chosen block, made from its Zod schema; the list of what is on the page
 *  right   the live page, laid out as on a computer and fitted to the space — click a block to choose it, drag it
 *          before another block or onto the bottom edge of one to give it its own row
 */
import { blankProps } from "../engine/compose";
import { layFramedRules } from "./framedCss";
import { placeholderTexts } from "../engine/intake";
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import { createContext, useContext, useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { walk } from "../engine/spec";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { defs } from "../catalog/defs";
import { getRegistries } from "../registry";
import { lint, type Issue } from "../engine/lint";
import type { Spec } from "../engine/spec";
import type { Row } from "../engine/infer";
import { Icon } from "../components/icons";
import { MotionRoot } from "../components/motion";
import { EditorContext } from "./EditFrame";
import { defaultProps } from "./defaults";
import { BlockMoves, MovesHere, PlusHere, SpotLine, spotAt } from "./Spots";
import { duplicate, fitsSite, FRAMES, insert, insertAt, moveAlong, nameIn, nameThroughout, place, setShown, shownProps, moveStep, parentOf, stripOf, type Place, remove, setProps, setSpan, tagKeys } from "./ops";
import { variantsOf, type Variant } from "./variants";
import { isLocked, toggleLock } from "../engine/locks";
import { applyFixes, type CritiqueIssue } from "../engine/ai";
import { api, lean } from "../lib/api";
import type { Feedback, Taste } from "../taste/taste";
import { toPng } from "html-to-image";
import { ZH } from "../views/galleryCopy";
import { demoSpec } from "../views/Gallery";
import { showOf } from "../views/galleryStage";
import { FitThumb } from "../views/Thumb";
import { WIDE } from "../views/BigPage";
import { coach, fixAll, type Suggestion } from "./coach";
import { runA11y, type A11yIssue } from "../lib/a11y";
import { metaOf } from "../catalog/defs";
import { FIELD, TECH, addressOf, choiceName } from "./words";

const GROUP_LABEL: Record<string, string> = {
  custom: tr("你的组件"), ai: tr("AI 应用"), layout: tr("布局"), metric: tr("指标"), chart: tr("图表"), table: tr("表格"), workflow: tr("流程"), detail: tr("详情"), control: tr("控件"), feedback: tr("反馈"), motion: tr("交互动效"), site: tr("站点区块"), astryx: tr("基础件"), list: tr("列表"), input: tr("输入"),
};

/** a block as it looks in this page's own colours and type; drawn when it comes near the window */
function BlockPicture({ type, datasets, style, density }: { type: string; datasets: Record<string, Row[]>; style: CSSProperties; density: string }) {
  const box = useRef<HTMLSpanElement>(null), [near, setNear] = useState(false), show = showOf(type);
  useEffect(() => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "300px 0px" }); io.observe(box.current!); return () => io.disconnect(); }, []);
  const spec = useMemo(() => (near ? demoSpec(type, datasets) : null), [near, type, datasets]);
  return <span className="ed-pic" data-pad={show.page && !show.pad ? undefined : ""} ref={box} inert aria-hidden>{spec ? <FitThumb spec={spec} style={style} density={density} height={96} pageWidth={show.page ?? (show.wide ? 760 : show.small ? 320 : 440)} /> : null}</span>;
}

export function Editor(p: {
  /** what else can be done with the page: its look, seeing it finished, keeping it */
  bar?: ReactNode;
  spec: Spec;
  /** `typing`: the box the change is being typed in (typingIn), so a sentence is one step to undo, not one a letter */
  onChange: (s: Spec, typing?: number) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  datasets: Record<string, Row[]>;
  themeStyle: CSSProperties;
  density: string;
  setDensity: (d: "compact" | "comfortable") => void;
  intent: string;
  taste: Taste;
  modelName: string | null;
  /** false where the person has no model to ask (a public site's visitors and accounts): the "ask AI" controls and
   *  the suggestions that would hand a block to it are left out, instead of being answered by a stand-in */
  ai?: boolean;
  paletteId: string;
  onFeedback: (f: Omit<Feedback, "at" | "intent">, judged?: Spec) => void;
  initialSelect?: string | null;
}) {
  const [tab, setTab] = useState<"lib" | "block" | "layers">(p.initialSelect ? "block" : "lib");
  const [device, setDevice] = useState<"desktop" | "tablet" | "phone">("desktop");
  const { editRegistry } = getRegistries();
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [review, setReview] = useState<{ summary: string; issues: CritiqueIssue[] } | null>(null);
  const [sel, setSel] = useState<string | null>(p.initialSelect ?? null);
  const canvas = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  // where the next block goes: `want` was pointed at with a "+", `over` is under a dragged block, `near` is where a "+" is offered
  const [want, setWant] = useState<Place | null>(null), [over, setOver] = useState<Place | null>(null), [near, setNear] = useState<Place | null>(null);
  const [moved, setMoved] = useState(0); // a block that was moved is followed to where it went
  const move = (to: Spec) => { p.onChange(to); setMoved((n) => n + 1); };
  const dragged = useRef<{ k?: string; type?: string } | null>(null);
  useEffect(() => { const end = () => { dragged.current = null; setOver(null); }; window.addEventListener("dragend", end); return () => window.removeEventListener("dragend", end); }, []);
  useEffect(() => { const el = stage.current!, ro = new ResizeObserver(() => setZoom(innerWidth <= 760 ? 1 : Math.min(1, el.clientWidth / WIDE))); ro.observe(el); return () => ro.disconnect(); }, []);
  useEffect(() => { setTab((t) => (sel ? "block" : t === "block" ? "lib" : t)); }, [sel]); // the column follows what is chosen on the page

  // keyboard: Delete removes, ⌘/Ctrl+Z undo, ⇧⌘Z redo, ⌘D duplicate, Alt+↑/↓ move, L lock, Esc deselect
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? p.redo() : p.undo();
        return;
      }
      if (e.key === "Escape") setWant(null);
      if (!sel || !p.spec.elements[sel]) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        p.onChange(remove(p.spec, sel));
        setSel(null);
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        p.onChange(duplicate(p.spec, sel));
      } else if (e.altKey && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const to = (e.key === "ArrowUp" || e.key === "ArrowDown" ? moveStep : moveAlong)(p.spec, sel, e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 1);
        if (to !== p.spec) move(to);
      } else if (e.key.toLowerCase() === "l" && !mod) {
        p.onChange(toggleLock(p.spec, sel));
      } else if (e.key === "Escape") setSel(null);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [sel, p]);

  /** layer tree: every element reachable from the root, indented by depth */
  const layers = useMemo(() => [...walk(p.spec)].map(([k, el, depth]) => ({ k, el, depth })), [p.spec]);
  const [q, setQ] = useState("");
  const [variants, setVariants] = useState<Variant[] | null>(null);
  const [aiMsg, setAiMsg] = useState<string>("");
  const ch = useMemo(() => { const c = coach(p.spec, p.intent, p.taste, p.datasets); return p.ai === false ? { ...c, suggestions: c.suggestions.filter((x) => x.kind !== "ai") } : c; }, [p.spec, p.intent, p.taste, p.datasets, p.ai]);
  const issues = ch.issues;
  const [hint, setHint] = useState<string | null>(null);
  const [a11y, setA11y] = useState<A11yIssue[] | null>(null);
  const checkA11y = async () => {
    const root = document.querySelector<HTMLElement>(".ed-canvas");
    if (!root) return;
    setAiMsg(tr("正在做无障碍检查（WCAG 2.2 AA）…"));
    const r = await runA11y(root);
    setA11y(r);
    setAiMsg(r.length ? tr("无障碍：{n} 处问题", { n: r.reduce((s, x) => s + x.count, 0) }) : tr("无障碍检查通过"));
  };
  useEffect(() => setA11y(null), [p.spec, p.themeStyle]); // results go stale on any change
  const [coachOpen, setCoachOpen] = useState(true);
  const badges = useMemo(() => {
    const b: Record<string, { n: number; error: boolean; best?: number; a11y?: number }> = {};
    issues.forEach((i) => {
      const x = (b[i.at] ??= { n: 0, error: false });
      x.n++;
      if (i.severity === "error") x.error = true;
    });
    ch.suggestions.forEach((s) => b[s.at] && (s.delta ?? 0) > 0 && (b[s.at].best = Math.max(b[s.at].best ?? 0, s.delta!)));
    a11y?.forEach((x) => x.blocks.forEach((k) => {
      const y = (b[k] ??= { n: 0, error: false });
      y.a11y = (y.a11y ?? 0) + x.count;
      if (x.impact === "critical" || x.impact === "serious") y.error = true;
    }));
    return b;
  }, [issues, ch.suggestions, a11y]);
  const applySug = (s: Suggestion) => {
    if (s.kind === "ai") {
      setSel(s.at);
      setInstruction(s.instruction ?? "");
      return;
    }
    if (!s.apply) return;
    p.onChange(s.apply(p.spec));
    p.onFeedback({ candidate: `coach:${s.rule ?? s.kind}`, palette: p.paletteId, decision: "keep", reasons: [] });
    setAiMsg(tr("已应用：{title}", { title: s.title }) + (s.delta ? tr("（{d} 分）", { d: `${s.delta > 0 ? "+" : ""}${s.delta}` }) : ""));
    setHint(null);
  };
  const locks = p.spec.meta?.locks ?? [];
  const tagged = useMemo(() => tagKeys(p.spec), [p.spec]);
  const el = sel ? p.spec.elements[sel] : null;
  const parent = sel ? parentOf(p.spec, sel) : null;
  const parentEl = parent ? p.spec.elements[parent] : null;

  const spanOf = (k: string) => {
    const pr = parentOf(p.spec, k);
    const row = pr ? p.spec.elements[pr] : null;
    if (!row || row.type !== "Row") return null;
    return { span: (row.props.spans as number[])[row.children.indexOf(k)], min: metaOf(p.spec.elements[k]?.type)?.span?.min ?? 1 };
  };
  const ctx = {
    selected: sel,
    select: setSel,
    locked: locks,
    badges,
    hint,
    openCoach: (k: string) => {
      setSel(k);
      setCoachOpen(true);
    },
    spanOf,
    resize: (k: string, d: number) => {
      const pr = parentOf(p.spec, k)!;
      const sp = spanOf(k)!;
      p.onChange(setSpan(p.spec, pr, p.spec.elements[pr].children.indexOf(k), Math.max(sp.min, Math.min(12, sp.span + d))));
      return sp;
    },
    drag: (k: string) => { dragged.current = { k }; },
  };

  const isSite = Object.values(p.spec.elements).some((e) => e.type === "Site");
  // on a person's website a new block brings no names, prices, figures or times of ours; on a tool page the sample data shows how it works
  useLayoutEffect(layFramedRules, []);
  const startProps = (type: string) => (isSite ? blankProps(type, p.datasets) : defaultProps(type, p.datasets));
  const groups = useMemo(() => {
    const g: Record<string, string[]> = {};
    Object.entries(defs).forEach(([name, d]) => {
      if (FRAMES.has(name)) return;
      if (q && !`${name}${ZH[name]?.title ?? ""}${ZH[name]?.use ?? d.meta.useWhen}${GROUP_LABEL[d.meta.group]}`.toLowerCase().includes(q.toLowerCase())) return;
      if (isSite && !fitsSite(name)) return;
      (g[d.meta.group] ??= []).push(name);
    });
    // on a website its own parts come first; everything else stays reachable below them
    if (!isSite || !g.site) return g;
    const { site, ...rest } = g;
    return { site, ...rest };
  }, [q, isSite]);

  // whatever becomes the selected block is brought into view in the canvas; on a phone, where the block's settings stand
  // under the canvas, the window then stops where both can be seen
  useEffect(() => {
    if (!sel) return;
    const t = setTimeout(() => {
      const box = stage.current, el = box?.querySelector<HTMLElement>(`.ed-frame[data-k="${CSS.escape(sel)}"]`);
      if (!box || !el) return;
      const phone = matchMedia("(max-width: 760px)").matches, behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" as const : "smooth" as const;
      const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) < Math.min(r.height, b.height) * 0.7) box.scrollBy({ top: r.top - b.top - Math.max(24, (b.height - r.height) / 2), behavior: phone ? "auto" : behavior }); // two smooth scrolls at once: the browser drops one
      if (phone) window.scrollBy({ top: b.bottom - innerHeight * 0.62, behavior });
    }, 60);
    return () => clearTimeout(t);
  }, [sel, moved]);

  // while the place where the name goes was still a marked gap when this block was chosen, what is typed is the name:
  // it goes in the menu, on the first screen and in the foot together. A page that has its name keeps it when a heading changes.
  const naming = useMemo(() => !!sel && placeholderTexts().includes(nameIn(p.spec, sel) ?? ""), [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (v: Record<string, unknown>) => {
    if (!sel) return;
    const next = setShown(p.spec, sel, v), from = nameIn(p.spec, sel), to = nameIn(next, sel);
    p.onChange(naming && from !== null && to !== null && from !== to ? nameThroughout(next, from, to) : next, typingIn());
  };

  /** the place a block pressed in the list goes to: the one pointed at, else under the chosen block (never under the foot) */
  const under = (k: string): Place => { const by = stripOf(p.spec, k); return { by, side: p.spec.elements[by].type === "Footer" ? "above" : "below" }; };
  // what holds the page, or an empty section, is not stood beside: the block goes inside
  const holder = !!el && (FRAMES.has(el.type) || (el.type === "Section" && !el.children.length));
  const next = want && p.spec.elements[want.by] ? want : sel && el && !holder ? under(sel) : null;
  const add = (type: string, at: Place | null = next) => {
    const r = at ? insertAt(p.spec, type, startProps(type), at) : insert(p.spec, type, startProps(type), sel);
    p.onChange(r.spec); setWant(null); setSel(r.key);
  };
  const addAt = (at: Place) => { setWant(at); setNear(null); setTab("lib"); };
  const called = (k: string): string => { const e = p.spec.elements[k], t = e.type === "Row" ? e.children[0] : e.type === "Section" && !e.props.title ? p.spec.elements[e.children[0]]?.children[0] : undefined; if (t) return called(t); return String(shownProps(p.spec, k).title || ZH[e.type]?.title || e.type); };
  const sideWord = { above: tr("上面"), below: tr("下面"), left: tr("左边"), right: tr("右边") };
  const same = (a: Place | null, b: Place | null) => a?.by === b?.by && a?.side === b?.side;
  const spotOf = (d: { k?: string; type?: string }, e: React.DragEvent) => spotAt(stage.current!, p.spec, e.clientX, e.clientY, !["Hero", "Band", "Footer", "Section"].includes(d.type ?? p.spec.elements[d.k!]?.type), d.k);
  const onStage = {
    onDragEnter: (e: React.DragEvent) => { if (dragged.current) e.preventDefault(); }, // else a drop right after the page scrolled under the pointer is lost
    onDragOver: (e: React.DragEvent) => {
      const d = dragged.current, box = stage.current; if (!d || !box) return;
      e.preventDefault();
      const r = box.getBoundingClientRect(); if (e.clientY < r.top + 56) box.scrollBy(0, -14); else if (e.clientY > r.bottom - 56) box.scrollBy(0, 14);
      const at = spotOf(d, e);
      if (!same(at, over)) setOver(at);
    },
    onDragLeave: (e: React.DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); },
    onDrop: (e: React.DragEvent) => {
      const d = dragged.current; if (!d) return;
      const at = over ?? spotOf(d, e); // the line that is shown; none for a moment while the page scrolls under the pointer
      e.preventDefault(); dragged.current = null; setOver(null); if (!at) return;
      if (d.type) return add(d.type, at);
      const to = place(p.spec, d.k!, at); if (to !== p.spec) move(to); setSel(d.k!);
    },
    // between two blocks a "+" is offered where the pointer is
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse" || dragged.current || (e.target as HTMLElement).closest(".ed-plus, .ed-here, .ed-resize")) return;
      const box = stage.current!, at = e.buttons ? null : spotAt(box, p.spec, e.clientX, e.clientY, false), r = at && box.querySelector(`.ed-frame[data-k="${CSS.escape(at.by)}"]`)?.getBoundingClientRect();
      const close = r && Math.abs((at!.side === "above" ? r.top : r.bottom) - e.clientY) < 14 ? at : null;
      if (!same(close, near)) setNear(close);
    },
    onPointerLeave: () => setNear(null),
  };

  const askModel = async () => {
    setAiMsg(tr("正在请求…"));
    try {
      const j = await api("/api/generate", { intent: p.intent, forceLLM: true, taste: p.taste, base: lean(p.spec) });
      const merged: Spec = { ...j.spec, state: { ...p.spec.state, ...(j.spec.state ?? {}), data: p.spec.state?.data } };
      setVariants((v) => [...(v ?? variantsOf(p.spec, p.intent, p.taste)), { id: "llm", name: tr("模型方案（{model}）", { model: j.model ?? tr("未配置模型") }), why: j.log.join("；"), spec: merged, score: 0 }]);
      setAiMsg(j.log.at(-1) ?? "");
    } catch (e) {
      setAiMsg((e as Error).message);
    }
  };

  const editWithAI = async () => {
    if (!sel || !instruction.trim()) return;
    setBusy("edit");
    setAiMsg(tr("AI 正在改这个块…"));
    try {
      const j = await api("/api/edit-block", { spec: lean(p.spec), key: sel, instruction, taste: p.taste });
      p.onChange(setProps(p.spec, sel, j.props));
      setAiMsg(tr("已按「{instruction}」修改（{model}，{n} 次）", { instruction, model: j.model, n: j.attempts }));
      setInstruction("");
    } catch (e) {
      setAiMsg((e as Error).message);
    }
    setBusy(null);
  };

  /** screenshot the canvas in the browser, send it with the spec for a visual review */
  const selfCheck = async () => {
    const node = document.querySelector(".ed-canvas") as HTMLElement | null;
    if (!node) return;
    setBusy("critique");
    setAiMsg(tr("截图并请 AI 看图检查…"));
    try {
      const url = await toPng(node, { pixelRatio: 1, cacheBust: true, filter: (n) => !(n instanceof HTMLElement && n.classList.contains("ed-tag")) });
      const j = await api("/api/critique", { spec: lean(p.spec), image: url.split(",")[1], intent: p.intent, taste: p.taste });
      setReview({ summary: j.summary, issues: j.issues });
      setAiMsg(tr("视觉自检完成（{model}）", { model: j.model }));
    } catch (e) {
      setAiMsg((e as Error).message);
    }
    setBusy(null);
  };

  return (
    <EditorContext.Provider value={ctx}>
      <div className="ed">
        {/* ── the column ── */}
        <aside className="ed-side" aria-label={tr("组件和区块")}>
          <div className="ed-tabs" role="group" aria-label={tr("这一栏显示什么")}>
            <button aria-pressed={tab === "lib"} onClick={() => setTab("lib")}>{tr("加一块")}</button>
            <button aria-pressed={tab === "block"} disabled={!el} onClick={() => setTab("block")}>{tr("改这一块")}</button>
            <button aria-pressed={tab === "layers"} onClick={() => setTab("layers")}>{tr("图层")}</button>
          </div>
          {tab === "layers" ? (
            <div className="ed-panel">
            <ul className="ed-layers">
              {layers.map(({ k, el, depth }) => (
                <li key={k}>
                  <button aria-current={sel === k ? "true" : undefined} style={{ paddingLeft: 6 + depth * 12 }} onClick={() => setSel(k)}>
                    <span className="ed-layer-type">{ZH[el.type]?.title ?? el.type}</span>
                    <span className="ed-layer-title">{String(el.props.title ?? el.props.label ?? el.props.product ?? "")}</span>
                    {locks.includes(k) ? <Icon name="lock" size={12} /> : null}
                  </button>
                </li>
              ))}
            </ul>
          <div className="ed-keys">
            <b>{tr("快捷键")}</b> {tr("Delete 删除 · ⌘/Ctrl+Z 撤销 · ⇧⌘Z 重做 · ⌘D 复制 · Alt+方向键 移动 · L 锁定 · Esc 取消选择")}
          </div>
            </div>
          ) : tab === "block" && el && sel ? (
            <div className="ed-panel ed-right">
              <div className="ed-insp-h">
                <b>{ZH[el.type]?.title ?? el.type}</b>
              </div>
              {p.ai === false ? null : <div className="ed-ai">
                <textarea
                  className="ed-json"
                  aria-label={tr("告诉 AI 怎么改这个块")}
                  rows={2}
                  placeholder={isLocked(p.spec, sel) ? tr("已锁定") : tr("告诉 AI 怎么改这个块，例如：标题改成「本月支出」，每页 8 条")}
                  value={instruction}
                  disabled={isLocked(p.spec, sel)}
                  onChange={(e) => setInstruction(e.target.value)}
                />
                <button className="k-btn" disabled={!instruction.trim() || busy === "edit" || isLocked(p.spec, sel)} onClick={editWithAI}>
                  <Icon name="edit" size={14} />
                  {tr("让 AI 改这个块")}
                </button>
              </div>}
              <BlockMoves words spec={p.spec} k={sel} onChange={move} onGone={() => setSel(null)} onAdd={() => addAt(under(sel))} />
              <IssueList issues={issues.filter((i) => i.at === sel)} />
              <Places.Provider value={placesOf(p.spec)}><PropsForm key={sel} type={el.type} value={shownProps(p.spec, sel)} onChange={change} /></Places.Provider>
              <details className="ed-more">
                <summary>{tr("锁定和宽度")}</summary>
              <div className="ed-lock">
                <button className={`k-btn ${isLocked(p.spec, sel) ? "primary" : ""}`} onClick={() => p.onChange(toggleLock(p.spec, sel))}>
                  <Icon name="lock" size={14} />
                  {isLocked(p.spec, sel) ? tr("已锁定（AI 不会改）") : tr("锁定，不让 AI 改")}
                </button>
              </div>
              {parentEl?.type === "Row" ? (
                <div className="ed-field">
                  <label>{tr("宽度（12 列中的 {n}）", { n: (parentEl.props.spans as number[])[parentEl.children.indexOf(sel)] })}</label>
                  <input
                    type="range"
                    min={1}
                    max={12}
                    value={(parentEl.props.spans as number[])[parentEl.children.indexOf(sel)]}
                    onChange={(e) => p.onChange(setSpan(p.spec, parent!, parentEl.children.indexOf(sel), Number(e.target.value)))}
                  />
                  <div className="ed-spans num">{(parentEl.props.spans as number[]).join(" / ")}</div>
                </div>
              ) : null}
              </details>
            </div>
          ) : (
            <div className="ed-panel">
              <p className="ed-where" role="status">{next ? tr("加到“{name}”的{side}", { name: called(next.by), side: sideWord[next.side] }) : holder && el?.type === "Section" ? tr("加到“{name}”里面", { name: called(sel!) }) : isSite ? tr("加到页面最后，页脚的前面") : tr("加到页面最后")}
                {want ? <button type="button" onClick={() => setWant(null)}>{tr("换个地方")}</button> : null}</p>
              <input className="k-search" aria-label={tr("找组件")} placeholder={tr("找组件")} value={q} onChange={(e) => setQ(e.target.value)} />
              <IssueList issues={issues} />
          {Object.entries(groups).map(([g, names]) => (
            <section key={g} className="ed-group" aria-label={GROUP_LABEL[g] ?? g}>
              <h2>{GROUP_LABEL[g] ?? g}</h2>
              {names.map((n) => (
                <button
                  key={n}
                  className="ed-item"
                  draggable
                  onDragStart={(e) => { e.dataTransfer.setData("text/plain", ""); dragged.current = { type: n }; }}
                  onClick={() => add(n)}
                  title={ZH[n]?.use ?? defs[n].meta.useWhen}
                >
                  <BlockPicture type={n} datasets={p.datasets} style={p.themeStyle} density={p.density} />
                  <b>{ZH[n]?.title ?? n}</b>
                </button>
              ))}
            </section>
          ))}
            </div>
          )}
        </aside>

        {/* ── canvas ── */}
        <section className="ed-center">
          <div className="ed-toolbar">
            <button className="k-btn" onClick={p.undo} disabled={!p.canUndo}>{tr("撤销")}</button>
            <button className="k-btn" onClick={p.redo} disabled={!p.canRedo}>{tr("重做")}</button>
            <div className="k-seg ed-devices" role="group" aria-label={tr("预览宽度")}>
              {(
                [
                  ["desktop", tr("桌面")],
                  ["tablet", tr("平板")],
                  ["phone", tr("手机")],
                ] as const
              ).map(([d, l]) => (
                <button key={d} aria-pressed={device === d} onClick={() => setDevice(d)}>
                  {l}
                </button>
              ))}
            </div>
            {p.bar}
            <details className="ed-tools ed-wide" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) (e.currentTarget as HTMLDetailsElement).open = false; }}>
              <summary>{tr("更多")}</summary>
              <div className="tb-pop">
            <button className="k-btn" onClick={() => setVariants(variantsOf(p.spec, p.intent, p.taste))}>
              <Icon name="layers" size={15} />
              {tr("参考方案")}
            </button>
            {p.ai === false ? null : <button className="k-btn" onClick={askModel}>
              <Icon name="refresh" size={15} />
              {tr("让 AI 重排")}
            </button>}
            {/* the two readings below are for whoever runs the workshop; a page's owner gets suggestions in plain words instead */}
            {p.ai === false ? null : <button className="k-btn" onClick={checkA11y}>
              {tr("无障碍检查")}
            </button>}
            {p.modelName ? (
              <button className="k-btn" onClick={selfCheck} disabled={busy === "critique"}>
                <Icon name="view" size={15} />
                {tr("视觉自检")}
              </button>
            ) : null}
            {p.ai === false ? null : <span className={`ed-score ${issues.some((i) => i.severity === "error") ? "bad" : ""}`}>
              {tr("{errors} 错误 · {warns} 提醒", { errors: issues.filter((i) => i.severity === "error").length, warns: issues.filter((i) => i.severity === "warn").length })}
            </span>}
              </div>
            </details>
            <span className="ed-msg">{aiMsg}</span>
          </div>
          {!ch.suggestions.length && !(a11y && a11y.length) ? null : coachOpen ? (
            <div className="ed-coach">
              <div className="ed-coach-main">
                <div className="ed-coach-h">
                  <b>{tr("可以改得更好的地方")}</b>
                  <span>{ch.suggestions.length ? tr("{fix} 处可以直接改，{ai} 处建议交给 AI", { fix: ch.suggestions.filter((x) => x.kind !== "ai").length, ai: ch.suggestions.filter((x) => x.kind === "ai").length }) : tr("没有发现问题")}</span>
                  {ch.suggestions.some((x) => x.kind === "fix" && (x.delta ?? 0) > 0) ? (
                    <button
                      className="k-btn primary ed-mini"
                      onClick={() => {
                        const r = fixAll(p.spec, p.intent, p.taste, p.datasets);
                        p.onChange(r.spec);
                        setAiMsg(tr("已修复 {n} 处：{list}", { n: r.applied.length, list: r.applied.join(tr("、")) }));
                      }}
                    >
                      {tr("全部修复")}
                    </button>
                  ) : null}
                </div>
                <div className="ed-coach-list">
                  {(sel ? [...ch.suggestions.filter((x) => x.at === sel), ...ch.suggestions.filter((x) => x.at !== sel)] : ch.suggestions).slice(0, 8).map((x) => (
                    <button key={x.id} className="ed-sug" data-kind={x.kind} data-mine={x.at === sel || undefined} onMouseEnter={() => setHint(x.at)} onMouseLeave={() => setHint(null)} onClick={() => applySug(x)} title={x.detail}>
                      <span className="ed-sug-t">{x.title}</span>
                      <span className="ed-sug-d">{x.detail}</span>
                      {x.kind === "ai" ? <span className="ed-sug-delta ai">AI</span> : null}
                    </button>
                  ))}
                </div>
              </div>
              {a11y && a11y.length ? (
                <div className="ed-a11y">
                  <b>{tr("无障碍（WCAG 2.2 AA）")}</b>
                  {a11y.slice(0, 6).map((x) => (
                    <button key={x.id} className="ed-sug" data-kind="a11y" onMouseEnter={() => setHint(x.blocks[0] ?? null)} onMouseLeave={() => setHint(null)} onClick={() => x.blocks[0] && setSel(x.blocks[0])} title={x.sample}>
                      <span className="ed-sug-t">{x.help}</span>
                      <span className="ed-sug-d">
                        {tr("{n} 处 · {impact} · 规则 {rule}", { n: x.count, impact: x.impact === "critical" ? tr("严重") : x.impact === "serious" ? tr("较重") : tr("一般"), rule: x.id })}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
              <button className="k-iconbtn" aria-label={tr("收起建议")} onClick={() => setCoachOpen(false)}>
                <Icon name="close" size={14} />
              </button>
            </div>
          ) : (
            <button className="k-btn ed-coach-open" onClick={() => setCoachOpen(true)}>
              {tr("{n} 条建议", { n: ch.suggestions.length + (a11y?.length ?? 0) })}
            </button>
          )}
          {variants ? (
            <div className="ed-variants">
              {variants.map((v) => (
                <div key={v.id} className="ed-variant">
                  <div className="ed-thumb k-theme" style={p.themeStyle} data-astryx-theme="stone" data-density={v.density ?? p.density}>
                    <div className="ed-thumb-inner">
                      <MotionRoot>
                        <JSONUIProvider registry={editRegistry} initialState={v.spec.state}>
                          <Renderer spec={v.spec as any} registry={editRegistry} />
                        </JSONUIProvider>
                      </MotionRoot>
                    </div>
                  </div>
                  <div className="ed-variant-meta">
                    <b>{v.name}</b>
                    {v.id !== "llm" ? <span className="num">{tr("{n} 分", { n: v.score })}</span> : null}
                  </div>
                  <p>{v.why}</p>
                  {v.id !== "current" ? (
                    <button
                      className="k-btn"
                      onClick={() => {
                        p.onChange(v.spec);
                        if (v.density) p.setDensity(v.density);
                        p.onFeedback({ candidate: v.id, palette: p.paletteId, decision: "keep", reasons: [] });
                        setVariants(null);
                      }}
                    >
                      {tr("采用")}
                    </button>
                  ) : null}
                </div>
              ))}
              <button className="k-iconbtn" aria-label={tr("关闭参考方案")} onClick={() => setVariants(null)}>
                <Icon name="close" />
              </button>
            </div>
          ) : null}
          {review ? (
            <div className="ed-review">
              <div className="ed-review-h">
                <b>{tr("视觉自检")}</b>
                <span>{review.summary}</span>
                <span style={{ marginLeft: "auto" }} />
                <button
                  className="k-btn"
                  disabled={!review.issues.some((i) => i.status === "ok")}
                  onClick={() => {
                    p.onChange(applyFixes(p.spec, review.issues));
                    p.onFeedback({ candidate: "critique", palette: p.paletteId, decision: "keep", reasons: [] });
                    setReview(null);
                  }}
                >
                  {tr("应用全部可用修改")}
                </button>
                <button
                  className="k-btn"
                  onClick={() => {
                    p.onFeedback({ candidate: "critique", palette: p.paletteId, decision: "reject", reasons: [] });
                    setReview(null);
                  }}
                >
                  {tr("不采纳")}
                </button>
              </div>
              <ul>
                {review.issues.map((i, n) => (
                  <li key={n}>
                    <button className="k-linkbtn num" onClick={() => setSel(i.at)}>{i.at}</button> {i.problem}
                    <span className={`ed-fix ${i.status}`}>
                      {{ ok: i.fix ? tr("修改：{fix}", { fix: JSON.stringify(i.fix) }) : "", invalid: tr("建议的修改不符合组件定义，已忽略"), locked: tr("已锁定，不改"), "no-fix": tr("只提意见"), "unknown-element": tr("指向不存在的区块") }[i.status ?? "no-fix"]}
                    </span>
                    {i.status === "ok" ? (
                      <button className="k-btn ed-mini" onClick={() => p.onChange(applyFixes(p.spec, [i]))}>
                        {tr("应用")}
                      </button>
                    ) : null}
                  </li>
                ))}
                {review.issues.length === 0 ? <li>{tr("没有发现需要改的地方。")}</li> : null}
              </ul>
            </div>
          ) : null}
          <div className="ed-stage" ref={stage} data-device={device} {...onStage}>
            <div ref={canvas} className="ed-canvas k-theme" style={device === "desktop" ? { ...p.themeStyle, zoom } : p.themeStyle} data-astryx-theme="stone" data-density={p.density}>
              <MotionRoot>
                <JSONUIProvider key={Object.keys(p.spec.elements).length} registry={editRegistry} initialState={p.spec.state}>
                  <Renderer spec={tagged as any} registry={editRegistry} />
                </JSONUIProvider>
              </MotionRoot>
            </div>
            {over ? <SpotLine stage={stage} at={over} spec={p.spec} /> : tab === "lib" && next ? <SpotLine stage={stage} at={next} spec={p.spec} /> : null}
            {near && !over ? <PlusHere stage={stage} at={near} onPress={() => addAt(near)} /> : null}
            {sel && el && !over && tab !== "lib" ? <MovesHere stage={stage} spec={p.spec} k={sel} onChange={move} onGone={() => setSel(null)} onAdd={() => addAt(under(sel))} /> : null}
          </div>
        </section>
      </div>
    </EditorContext.Provider>
  );
}

function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="ed-issues">
      {issues.map((i, n) => (
        <li key={n}>
          <span className={`k-dot ${i.severity === "error" ? "neg" : ""}`} />
          {i.rule.startsWith("S0") ? tr("这一块有必填的内容还空着，或者写法不对。") : i.message}
        </li>
      ))}
    </ul>
  );
}

/* ── form generated from the Zod schema ── */
function unwrap(s: any): any {
  let cur = s;
  while (cur?.def && ["nullable", "optional", "default"].includes(cur.def.type)) cur = cur.def.innerType;
  return cur;
}

const fieldName = (k: string) => FIELD[k] || k;
const kindOf = (raw: any): string | undefined => unwrap(raw)?.def?.type;
const isPlain = (raw: any) => ["string", "number", "boolean", "enum"].includes(kindOf(raw) ?? "");
const isStrings = (raw: any) => kindOf(raw) === "array" && kindOf(unwrap(raw).def.element) === "string";
/** the fields of a list's items when each is plain or a list of words (then the list is edited row by row) */
function itemShape(raw: any): Record<string, any> | null {
  const s = unwrap(raw);
  if (s?.def?.type !== "array") return null;
  const el = unwrap(s.def.element);
  const sh = el?.def?.type === "object" ? el.shape : null;
  if (!sh) return null;
  // a list inside a row (a price list's groups, each with its items) is edited the same way, one level in
  return Object.values(sh).every((f) => isPlain(f) || isStrings(f) || !!itemShape(f)) ? (sh as Record<string, any>) : null;
}
const limitOf = (raw: any, kind: "minimum" | "maximum"): number | undefined => {
  const s = unwrap(raw);
  const c = (s?.def?.checks ?? []).map((x: any) => x?._zod?.def ?? x?.def ?? x).find((d: any) => d?.check === (kind === "minimum" ? "min_length" : "max_length"));
  return c?.[kind];
};

/** a number for the text box the person is typing in, the same as long as it is that box; none when they press or choose */
const boxes = new WeakMap<Element, number>(); let boxCount = 0;
const typingIn = (): number | undefined => {
  const e = document.activeElement;
  if (!e || !e.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="file"])')) return undefined;
  if (!boxes.has(e)) boxes.set(e, ++boxCount);
  return boxes.get(e);
};

/** the parts of this page a link can go to: what they are called, not what they are addressed by */
const Places = createContext<{ to: string; name: string }[] | null>(null); // null: a page to work in, whose links are its maker's addresses
const placesOf = (spec: Spec): { to: string; name: string }[] | null => {
  const all = [...walk(spec)]; if (!all.some(([, el]) => el.type === "Site")) return null;
  const titled = (k: string): string => { const el = spec.elements[k]; return String((el?.props as { title?: unknown } | undefined)?.title ?? "").trim() || (el?.children ?? []).map(titled).find(Boolean) || ""; }; // a section without a heading goes by what is in it
  return all.flatMap(([k, el]) => { const id = (el.props as { id?: unknown }).id; return el.type === "Section" && typeof id === "string" && id ? [{ to: "#" + id, name: titled(k) || id }] : []; });
};

/** where a button or a menu word goes: a part of this page by its name, or an address the person writes */
function LinkField({ id, value, set }: { id: string; value: unknown; set: (v: unknown) => void }) {
  const places = useContext(Places) ?? [], now = typeof value === "string" ? value : "";
  const outside = !!now && !now.startsWith("#"), plain = now.replace(/^(tel|mailto):/, "");
  const [other, setOther] = useState(outside), [typed, setTyped] = useState(plain); // as it is being written; the page gets the address made of it
  // the setting changed by another hand (undo, redo, a row moved or deleted): show what it is now, not what was typed here
  const [mine, setMine] = useState(now);
  if (mine !== now) { setMine(now); setOther(outside); setTyped(plain); }
  const put = (v: string | undefined) => { setMine(v ?? ""); set(v); };
  const known = places.some((x) => x.to === now);
  return (
    <>
      <select id={id} className="k-search" style={{ width: "100%" }} value={other ? "other" : now} onChange={(e) => { const v = e.target.value; setOther(v === "other"); setTyped(""); put(v === "other" || !v ? undefined : v); }}>
        <option value="">{tr("不跳转")}</option>
        {places.map((x) => <option key={x.to} value={x.to}>{tr("跳到：{name}", { name: x.name })}</option>)}
        {now.startsWith("#") && !known ? <option value={now}>{tr("跳到的那一块已经不在了")}</option> : null}
        <option value="other">{tr("网址、电话或邮箱")}</option>
      </select>
      {other ? <input className="k-search" style={{ width: "100%" }} aria-label={tr("网址、电话或邮箱")} placeholder="https://" value={typed} onChange={(e) => { setTyped(e.target.value); put(addressOf(e.target.value)); }} /> : null}
    </>
  );
}

function PlainField({ name, raw, value, set }: { name: string; raw: any; value: unknown; set: (v: unknown) => void }) {
  const id = useId(); // each setting's words are its field's label, for screen readers and for finding it by name
  const s = unwrap(raw);
  const t = s?.def?.type;
  const optional = raw?.safeParse?.(undefined)?.success;
  const places = useContext(Places);
  // one line or several is settled when the setting is opened: changed while typing, it is another box, and the letters after go nowhere
  const [tall] = useState((typeof value === "string" && value.length > 60) || name === "body" || name === "a");
  const items = (text: string) => text.split("\n").map((x) => x.trim()).filter(Boolean), held = Array.isArray(value) ? (value as string[]).join("\n") : "";
  const [draft, setDraft] = useState(held); // a list as it is being typed: the new line, still empty, and the space before the next word are not items yet
  if (t === "boolean")
    return (
      <label className="ed-check">
        <input type="checkbox" checked={!!value} onChange={(e) => set(e.target.checked)} /> {fieldName(name)}
      </label>
    );
  if (isStrings(raw))
    return (
      <div className="ed-field">
        <label htmlFor={id}>{fieldName(name)}</label>
        <textarea id={id} className="ed-json" rows={Math.min(8, Math.max(2, draft.split("\n").length + 1))} value={isStrings(raw) && items(draft).join("\n") === held ? draft : held} onChange={(e) => { setDraft(e.target.value); set(items(e.target.value)); }} />
        <small>{tr("一行一项")}</small>
      </div>
    );
  return (
    <div className="ed-field">
      <label htmlFor={id}>{fieldName(name)}</label>
      {(name === "href" || name === "ctaHref") && places ? <LinkField id={id} value={value} set={set} /> : t === "enum" ? (
        <select id={id} className="k-search" style={{ width: "100%" }} value={(value as string) ?? ""} onChange={(e) => set(e.target.value || undefined)}>
          <option value="">—</option>
          {(s.options as string[]).map((o) => (
            <option key={o} value={o}>{choiceName(name, o)}</option>
          ))}
        </select>
      ) : t === "number" ? (
        <input id={id} className="k-search" type="number" style={{ width: "100%" }} value={(value as number) ?? ""} onChange={(e) => set(e.target.value === "" ? undefined : Number(e.target.value))} />
      ) : tall ? (
        <textarea id={id} className="ed-json" rows={3} value={(value as string) ?? ""} onChange={(e) => set(e.target.value || (optional ? undefined : ""))} />
      ) : (
        <input id={id} className="k-search" style={{ width: "100%" }} value={(value as string) ?? ""} onChange={(e) => set(e.target.value || (optional ? undefined : ""))} />
      )}
    </div>
  );
}

/** a list edited row by row: each row its own fields, move up, delete, and one more at the end */
function ListField({ name, raw, value, set }: { name: string; raw: any; value: unknown; set: (v: unknown) => void }) {
  const shape = itemShape(raw)!;
  const rows = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  const min = limitOf(raw, "minimum") ?? 0, max = limitOf(raw, "maximum") ?? 200;
  const blank = (): Record<string, unknown> => Object.fromEntries(Object.entries(shape).filter(([, f]) => !f.safeParse(undefined).success).map(([k, f]) => [k, kindOf(f) === "number" ? 0 : kindOf(f) === "boolean" ? false : kindOf(f) === "enum" ? unwrap(f).options[0] : isStrings(f) || itemShape(f) ? [] : ""]));
  const put = (next: Record<string, unknown>[]) => set(next);
  return (
    <fieldset className="ed-list">
      <legend>{fieldName(name)}</legend>
      {rows.map((r, i) => (
        <div className="ed-list-row" key={i} role="group" aria-label={tr("第 {n} 条", { n: i + 1 })}>
          <div className="ed-list-h">
            <span>{tr("第 {n} 条", { n: i + 1 })}</span>
            <button type="button" className="k-btn sm" disabled={i === 0} onClick={() => { const n = [...rows]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; put(n); }}>{tr("上移")}</button>
            <button type="button" className="k-btn sm" disabled={rows.length <= min} onClick={() => put(rows.filter((_, j) => j !== i))}>{tr("删除")}</button>
          </div>
          {Object.entries(shape).filter(([k]) => !TECH.has(k)).map(([k, f]) => {
            const setK = (v: unknown) => put(rows.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
            return itemShape(f) ? <ListField key={k} name={k} raw={f} value={r?.[k]} set={setK} /> : <PlainField key={k} name={k} raw={f} value={r?.[k]} set={setK} />;
          })}
        </div>
      ))}
      <button type="button" className="k-btn sm" disabled={rows.length >= max} onClick={() => put([...rows, blank()])}>{tr("加一条")}</button>
      {min > 0 ? <small>{tr("至少 {n} 条", { n: min })}</small> : null}
    </fieldset>
  );
}

function PropsForm({ type, value, onChange }: { type: string; value: Record<string, unknown>; onChange: (v: Record<string, unknown>) => void }) {
  const shape = (defs[type]?.props as any)?.shape as Record<string, any> | undefined;
  if (!shape) return null;
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  const field = ([k, raw]: [string, any]) =>
    isPlain(raw) || isStrings(raw) ? <PlainField key={k} name={k} raw={raw} value={value[k]} set={(v) => set(k, v)} />
      : itemShape(raw) ? <ListField key={k} name={k} raw={raw} value={value[k]} set={(v) => set(k, v)} />
      : <JsonField key={k} name={fieldName(k)} value={value[k]} schema={raw} onChange={(nv) => set(k, nv)} />;
  const all = Object.entries(shape);
  const tech = all.filter(([k]) => TECH.has(k));
  return (
    <div className="ed-form">
      {all.filter(([k]) => !TECH.has(k)).map(field)}
      {tech.length ? (
        <details className="ed-more">
          <summary>{tr("更多设置（连数据用）")}</summary>
          {tech.map(field)}
        </details>
      ) : null}
    </div>
  );
}

function JsonField({ name, value, schema, onChange }: { name: string; value: unknown; schema: any; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(JSON.stringify(value ?? null, null, 2));
  const [err, setErr] = useState("");
  const id = useId();
  return (
    <div className="ed-field">
      <label htmlFor={id}>{name}</label>
      <textarea
        id={id}
        className="ed-json num"
        value={text}
        rows={Math.min(12, text.split("\n").length + 1)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          // the parser's and the schema's own messages are English and about code: say it in the reader's words
          let j: unknown; try { j = JSON.parse(text); } catch { setErr(tr("格式不对：括号、引号或逗号没有配对。还没有改到页面上。")); return; }
          if (!schema.safeParse(j).success) { setErr(tr("这个内容用不了：有必填的缺了，或者写法不对。还没有改到页面上。")); return; }
          setErr(""); onChange(j);
        }}
      />
      {err ? <small className="k-neg">{err}</small> : null}
    </div>
  );
}
