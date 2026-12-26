/**
 * Editor = Figma Make's "point and edit" + A2UI's "agent proposes, client renders from its catalog".
 *
 *  left    component palette (only catalog components; click to add, or drag onto the page)
 *  center  the live page — click a block to select it, drag it before another block or onto the
 *          bottom edge of one to give it its own row
 *  right   inspector generated from the component's Zod schema + width controls + that block's lint issues
 *  top     "参考方案": rule-made alternatives with scores, plus "让模型重排" (rules first, model second)
 */
import { blankProps } from "../engine/compose";
import { placeholderTexts } from "../engine/intake";
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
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
import { duplicate, fitsSite, FRAMES, insert, nameIn, nameThroughout, setShown, shownProps, moveBefore, moveStep, moveToNewRow, parentOf, remove, setProps, setSpan, tagKeys } from "./ops";
import { variantsOf, type Variant } from "./variants";
import { isLocked, toggleLock } from "../engine/locks";
import { applyFixes, type CritiqueIssue } from "../engine/ai";
import { api, lean } from "../lib/api";
import type { Feedback, Taste } from "../taste/taste";
import { toPng } from "html-to-image";
import { ZH } from "../views/galleryCopy";
import { coach, fixAll, type Suggestion } from "./coach";
import { runA11y, type A11yIssue } from "../lib/a11y";
import { metaOf } from "../catalog/defs";

const GROUP_LABEL: Record<string, string> = {
  custom: tr("你的组件"), ai: tr("AI 应用"), layout: tr("布局"), metric: tr("指标"), chart: tr("图表"), table: tr("表格"), workflow: tr("流程"), detail: tr("详情"), control: tr("控件"), feedback: tr("反馈"), motion: tr("交互动效"), site: tr("站点区块"), astryx: tr("基础件"), list: tr("列表"), input: tr("输入"),
};
/** the layouts and tones a block offers, in words */
const CHOICE: Record<string, string> = {
  lines: tr("一行一项"), columns: tr("分栏"), large: tr("大字"), tiles: tr("方块"), cards: tr("卡片"), centred: tr("居中"),
  rows: tr("一人一行"), names: tr("只写名字"), row: tr("横排"), stack: tr("竖排"), split: tr("左右分开"),
  plain: tr("不加底色"), tint: tr("浅底"), wash: tr("淡彩底"), deep: tr("深底"), band: tr("色带"), wide: tr("通栏"),
};

export function Editor(p: {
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
  const [leftTab, setLeftTab] = useState<"lib" | "layers">("lib");
  const [device, setDevice] = useState<"desktop" | "tablet" | "phone">("desktop");
  const { editRegistry } = getRegistries();
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [review, setReview] = useState<{ summary: string; issues: CritiqueIssue[] } | null>(null);
  const [sel, setSel] = useState<string | null>(p.initialSelect ?? null);
  const canvas = useRef<HTMLDivElement>(null);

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
      if (!sel || !p.spec.elements[sel]) return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        p.onChange(remove(p.spec, sel));
        setSel(null);
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        p.onChange(duplicate(p.spec, sel));
      } else if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowLeft")) {
        e.preventDefault();
        p.onChange(moveStep(p.spec, sel, -1));
      } else if (e.altKey && (e.key === "ArrowDown" || e.key === "ArrowRight")) {
        e.preventDefault();
        p.onChange(moveStep(p.spec, sel, 1));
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
    drop: (dragged: string, target: string, where: "before" | "newrow") => {
      if (dragged.startsWith("new:")) {
        const type = dragged.slice(4);
        const r = insert(p.spec, type, startProps(type), target);
        p.onChange(where === "before" ? moveBefore(r.spec, r.key, target) : r.spec);
        setSel(r.key);
        return;
      }
      p.onChange(where === "newrow" ? moveToNewRow(p.spec, dragged, target) : moveBefore(p.spec, dragged, target));
    },
  };

  const isSite = Object.values(p.spec.elements).some((e) => e.type === "Site");
  // on a person's website a new block brings no names, prices, figures or times of ours; on a tool page the sample data shows how it works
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
      const box = canvas.current, el = box?.querySelector<HTMLElement>(`.ed-frame[data-k="${CSS.escape(sel)}"]`);
      if (!box || !el) return;
      const phone = matchMedia("(max-width: 760px)").matches, behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" as const : "smooth" as const;
      const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) < Math.min(r.height, b.height) * 0.7) box.scrollBy({ top: r.top - b.top - Math.max(24, (b.height - r.height) / 2), behavior: phone ? "auto" : behavior }); // two smooth scrolls at once: the browser drops one
      if (phone) window.scrollBy({ top: b.bottom - innerHeight * 0.62, behavior });
    }, 60);
    return () => clearTimeout(t);
  }, [sel]);

  // while the place where the name goes was still a marked gap when this block was chosen, what is typed is the name:
  // it goes in the menu, on the first screen and in the foot together. A page that has its name keeps it when a heading changes.
  const naming = useMemo(() => !!sel && placeholderTexts().includes(nameIn(p.spec, sel) ?? ""), [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (v: Record<string, unknown>) => {
    if (!sel) return;
    const next = setShown(p.spec, sel, v), from = nameIn(p.spec, sel), to = nameIn(next, sel);
    p.onChange(naming && from !== null && to !== null && from !== to ? nameThroughout(next, from, to) : next, typingIn());
  };

  const add = (type: string) => {
    const r = insert(p.spec, type, startProps(type), sel);
    p.onChange(r.spec);
    setSel(r.key);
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
        {/* ── palette ── */}
        <aside className="ed-left" aria-label={tr("组件和区块")}>
          <div className="k-seg ed-tabs">
            <button aria-pressed={leftTab === "lib"} onClick={() => setLeftTab("lib")}>{tr("组件库")}</button>
            <button aria-pressed={leftTab === "layers"} onClick={() => setLeftTab("layers")}>{tr("图层")}</button>
          </div>
          {leftTab === "layers" ? (
            <ul className="ed-layers">
              {layers.map(({ k, el, depth }) => (
                <li key={k}>
                  <button aria-current={sel === k ? "true" : undefined} style={{ paddingLeft: 6 + depth * 12 }} onClick={() => setSel(k)}>
                    <span className="ed-layer-type">{el.type}</span>
                    <span className="ed-layer-title">{String(el.props.title ?? el.props.label ?? el.props.product ?? "")}</span>
                    {locks.includes(k) ? <Icon name="lock" size={12} /> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {leftTab === "lib" ? <>
          <input className="k-search" style={{ width: "100%" }} placeholder={tr("找组件")} value={q} onChange={(e) => setQ(e.target.value)} />
          <p className="ed-hint">{tr("点一下加到选中块下面；或拖到页面上某个块的前面 / 底边。")}</p>
          {Object.entries(groups).map(([g, names]) => (
            <div key={g} className="ed-group">
              <div className="ed-group-h">{GROUP_LABEL[g] ?? g}</div>
              {names.map((n) => (
                <button
                  key={n}
                  className="ed-item"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/kumi", `new:${n}`)}
                  onClick={() => add(n)}
                  title={ZH[n]?.use ?? defs[n].meta.useWhen}
                >
                  <b>{ZH[n]?.title ?? n}</b>
                  <span>{ZH[n]?.use ?? defs[n].meta.useWhen}</span>
                </button>
              ))}
            </div>
          ))}
          </> : null}
          <div className="ed-keys">
            <b>{tr("快捷键")}</b> {tr("Delete 删除 · ⌘/Ctrl+Z 撤销 · ⇧⌘Z 重做 · ⌘D 复制 · Alt+↑↓ 移动 · L 锁定 · Esc 取消选择")}
          </div>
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
            <span className="ed-sep" />
            <button className="k-btn" onClick={() => setVariants(variantsOf(p.spec, p.intent, p.taste))}>
              <Icon name="layers" size={15} />
              {tr("参考方案")}
            </button>
            {p.ai === false ? null : <button className="k-btn" onClick={askModel}>
              <Icon name="refresh" size={15} />
              {tr("让 AI 重排")}
            </button>}
            <button className="k-btn" onClick={checkA11y}>
              {tr("无障碍检查")}
            </button>
            {p.modelName ? (
              <button className="k-btn" onClick={selfCheck} disabled={busy === "critique"}>
                <Icon name="view" size={15} />
                {tr("视觉自检")}
              </button>
            ) : null}
            <span className="ed-msg">{aiMsg}</span>
            <span style={{ marginLeft: "auto" }} className={`ed-score ${issues.some((i) => i.severity === "error") ? "bad" : ""}`}>
              {tr("{errors} 错误 · {warns} 提醒", { errors: issues.filter((i) => i.severity === "error").length, warns: issues.filter((i) => i.severity === "warn").length })}
            </span>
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
          <div className="ed-stage" data-device={device}>
            <div ref={canvas} className="ed-canvas k-theme" style={p.themeStyle} data-astryx-theme="stone" data-density={p.density}>
              <MotionRoot>
                <JSONUIProvider key={Object.keys(p.spec.elements).length} registry={editRegistry} initialState={p.spec.state}>
                  <Renderer spec={tagged as any} registry={editRegistry} />
                </JSONUIProvider>
              </MotionRoot>
            </div>
          </div>
        </section>

        {/* ── inspector ── */}
        <aside className="ed-right">
          {el && sel ? (
            <>
              <div className="ed-insp-h">
                <b>{ZH[el.type]?.title ?? el.type}</b>
              </div>
              {defs[el.type] && ZH[el.type] ? <p className="ed-hint">{ZH[el.type]?.title ? <b>{tr("{title}。", { title: ZH[el.type].title })}</b> : null}{tr("用处：{use}。别用在：{avoid}。", { use: ZH[el.type]?.use ?? defs[el.type].meta.useWhen, avoid: ZH[el.type]?.avoid ?? defs[el.type].meta.avoidWhen })}{ZH[el.type]?.tryIt ? tr(" 试试：{x}。", { x: ZH[el.type].tryIt! }) : ""}</p> : null}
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
              <div className="ed-actions">
                <button className="k-btn" onClick={() => p.onChange(moveStep(p.spec, sel, -1))}>{tr("前移")}</button>
                <button className="k-btn" onClick={() => p.onChange(moveStep(p.spec, sel, 1))}>{tr("后移")}</button>
                <button className="k-btn" onClick={() => p.onChange(duplicate(p.spec, sel))}>{tr("复制")}</button>
                <button className="k-btn" onClick={() => p.onChange(moveToNewRow(p.spec, sel, sel))}>{tr("单独一行")}</button>
                <button
                  className="k-btn"
                  onClick={() => {
                    p.onChange(remove(p.spec, sel));
                    setSel(null);
                  }}
                >
                  {tr("删除")}
                </button>
              </div>
              <IssueList issues={issues.filter((i) => i.at === sel)} />
              <PropsForm key={sel} type={el.type} value={shownProps(p.spec, sel)} onChange={change} />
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
            </>
          ) : (
            <>
              <p className="ed-hint">{tr("点页面上的任意区块来编辑。选中后再点一次可以直接试用它的交互。")}</p>
              <IssueList issues={issues} />
            </>
          )}
        </aside>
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

/** what a setting is called for the person editing; a name not listed shows as written in the schema */
const FIELD: Record<string, string> = {
  title: tr("标题"), label: tr("文字"), items: tr("条目"), value: tr("值"), currency: tr("货币"), icon: tr("图标"), look: tr("排法"),
  detail: tr("说明"), name: tr("名字"), placeholder: tr("框里的提示"), image: tr("图片地址"), body: tr("正文"), meta: tr("补充"),
  note: tr("备注"), max: tr("最多"), min: tr("最少"), text: tr("文字"), product: tr("名字"), description: tr("说明"), options: tr("选项"),
  hint: tr("提示"), steps: tr("步骤"), caption: tr("图下说明"), href: tr("链接"), primary: tr("主按钮"), actions: tr("按钮"),
  status: tr("状态"), columns: tr("列"), fields: tr("填写项"), message: tr("消息"), unit: tr("单位"), alt: tr("图片说明（给看不见的人）"),
  price: tr("价格"), subtitle: tr("副标题"), submit: tr("提交按钮"), success: tr("提交后显示"), required: tr("必填"), kind: tr("类型"),
  date: tr("日期"), people: tr("人"), role: tr("职务"), posts: tr("文章"), lead: tr("导语"), intro: tr("开头一段"),
  cta: tr("按钮文字"), tone: tr("底色"), q: tr("问题"), a: tr("回答"), single: tr("一次只展开一个"), plans: tr("套餐"),
  groups: tr("分组"), monthly: tr("月价"), yearly: tr("年价"), features: tr("包含"), recommended: tr("推荐"), feature: tr("项目"), values: tr("各列的值"),
  rows: tr("行"), highlight: tr("推荐第几项（从 0 数）"), group: tr("分组"), tag: tr("标签"), time: tr("时间"), size: tr("大小"),
  updated: tr("更新时间"), owner: tr("负责人"), available: tr("今天在"), hours: tr("营业时间"), facts: tr("店的信息"), contact: tr("联系"),
  sizes: tr("尺寸"), code: tr("代码"), images: tr("图片"), src: tr("图片地址"), links: tr("链接"), sections: tr("区块"), proof: tr("证明"),
  nav: tr("导航"), layout: tr("版式"), type: tr("类型"), variant: tr("样式"), total: tr("合计"), done: tr("完成"), checked: tr("已勾选"),
  disabled: tr("不能点"), tabs: tr("页签"), from: tr("从"), to: tr("到"), events: tr("日程"), day: tr("哪天"), start: tr("开始"), end: tr("结束"),
  who: tr("谁"), qty: tr("数量"), amount: tr("金额"), percent: tr("百分比"), lines: tr("行"), cmd: tr("命令"), noun: tr("一条叫什么"),
  op: tr("算法"), desc: tr("从大到小"), sticky: tr("表头和首列固定"), days: tr("日期"), slots: tr("可约的时间"), taken: tr("已约的时间"),
  duration: tr("每次多久"), confirm: tr("确认按钮"), files: tr("文件清单"), word: tr("要输入的确认词"), step: tr("每次加减多少"), recent: tr("最近搜过的"),
  retry: tr("重试按钮"), length: tr("几位"), resend: tr("重新发送按钮"), tags: tr("标签"), suggestions: tr("建议"), counts: tr("各星级的人数"),
  imageAlt: tr("图片说明（给看不见的人）"), details: tr("详细信息"), add: tr("加入按钮"), all: tr("“全部”叫什么"), accept: tr("接受"), decline: tr("拒绝时的文字"),
  more: tr("了解更多的文字"), until: tr("截止日期"), unitPrice: tr("单价"), per: tr("按什么算"), presets: tr("常用数量"), spots: tr("标注点"),
  cutoff: tr("几点前下单"), shipDays: tr("哪几天发货"), leadDays: tr("几天送到"), undo: tr("撤销按钮"), shipping: tr("运费"), freeShippingAt: tr("满多少免运费"),
  codes: tr("优惠码"), checkout: tr("结账按钮"), methods: tr("付款方式"), pay: tr("付款按钮"), cohorts: tr("各批用户"), period: tr("周期"),
  send: tr("发送按钮"), minLength: tr("至少几位"), save: tr("保存按钮"), sub: tr("副标题"), maxSizeMB: tr("每个文件最大（MB）"), multiple: tr("可以选多个"),
  count: tr("数量"), yearlyLabel: tr("年付叫什么"), keepLabel: tr("留下按钮"), skipLabel: tr("跳过按钮"), before: tr("之前"), after: tr("之后"),
  seed: tr("示例图编号"), badge: tr("角标"), subject: tr("主题"), preview: tr("摘要"), on: tr("默认打开"), messages: tr("消息"),
  today: tr("今天是哪天"), checks: tr("填写检查"), open: tr("几点开"), close: tr("几点关"), closed: tr("休息"), exceptions: tr("特别日子"),
  timezone: tr("时区"), address: tr("地址"), phone: tr("电话"), transit: tr("怎么坐车"), parking: tr("停车"), mapUrl: tr("地图链接"),
  yearAgo: tr("和去年同期比"), startLabel: tr("起点叫什么"), endLabel: tr("终点叫什么"), cols: tr("列"), dims: tr("按哪几项分"), by: tr("按什么分"),
  window: tr("看多长一段"), threshold: tr("超过多少算异常"), within: tr("最近多少天"), priority: tr("优先级"), openStatuses: tr("算未处理的状态"), targets: tr("目标时限"),
};
/** settings that wire a block to data or state: kept, but folded away under "more" */
const TECH = new Set(["statePath", "source", "agg", "where", "metric", "format", "id", "key", "action", "validateOn", "live", "bucket", "cumulative", "x", "y", "spans", "kstyle", "colours", "sort", "limit", "mode", "trigger", "args", "target", "field", "stage", "stages", "cardTitle", "cardMeta", "actor", "category", "absolute", "periods", "search", "labels", "bins", "range", "input", "expect", "page", "pageSize", "selected", "defaultValue", "ratio", "symbol", "shortcut", "danger", "tools", "sources", "models", "tool", "seconds", "result", "points", "screens", "unread", "user", "compact", "ctaHref", "covers", "org"]);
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

function PlainField({ name, raw, value, set }: { name: string; raw: any; value: unknown; set: (v: unknown) => void }) {
  const id = useId(); // each setting's words are its field's label, for screen readers and for finding it by name
  const s = unwrap(raw);
  const t = s?.def?.type;
  const optional = raw?.safeParse?.(undefined)?.success;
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
      {t === "enum" ? (
        <select id={id} className="k-search" style={{ width: "100%" }} value={(value as string) ?? ""} onChange={(e) => set(e.target.value || undefined)}>
          <option value="">—</option>
          {(s.options as string[]).map((o) => (
            <option key={o} value={o}>{CHOICE[o] ?? o}</option>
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
