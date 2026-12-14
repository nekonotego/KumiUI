/**
 * Editor = Figma Make's "point and edit" + A2UI's "agent proposes, client renders from its catalog".
 *
 *  left    component palette (only catalog components; click to add, or drag onto the page)
 *  center  the live page — click a block to select it, drag it before another block or onto the
 *          bottom edge of one to give it its own row
 *  right   inspector generated from the component's Zod schema + width controls + that block's lint issues
 *  top     "参考方案": rule-made alternatives with scores, plus "让模型重排" (rules first, model second)
 */
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
import { useEffect, useMemo, useState, type CSSProperties } from "react";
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
import { duplicate, insert, moveBefore, moveStep, moveToNewRow, parentOf, remove, setProps, setSpan, tagKeys } from "./ops";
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
  custom: tr("你的组件"), ai: tr("AI 应用"), layout: tr("布局"), metric: tr("指标"), chart: tr("图表"), table: tr("表格"), workflow: tr("流程"), detail: tr("详情"), control: tr("控件"), feedback: tr("反馈"), motion: tr("交互动效"), site: tr("站点区块"), astryx: "Astryx",
};
const HIDDEN = new Set(["Shell", "Site", "Page", "Row"]);

export function Editor(p: {
  spec: Spec;
  onChange: (s: Spec) => void;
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
  const ch = useMemo(() => coach(p.spec, p.intent, p.taste, p.datasets), [p.spec, p.intent, p.taste, p.datasets]);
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
        const r = insert(p.spec, type, defaultProps(type, p.datasets), target);
        p.onChange(where === "before" ? moveBefore(r.spec, r.key, target) : r.spec);
        setSel(r.key);
        return;
      }
      p.onChange(where === "newrow" ? moveToNewRow(p.spec, dragged, target) : moveBefore(p.spec, dragged, target));
    },
  };

  const groups = useMemo(() => {
    const g: Record<string, string[]> = {};
    Object.entries(defs).forEach(([name, d]) => {
      if (HIDDEN.has(name)) return;
      if (q && !`${name}${ZH[name]?.title ?? ""}${ZH[name]?.use ?? d.meta.useWhen}${GROUP_LABEL[d.meta.group]}`.toLowerCase().includes(q.toLowerCase())) return;
      (g[d.meta.group] ??= []).push(name);
    });
    return g;
  }, [q]);

  const add = (type: string) => {
    const r = insert(p.spec, type, defaultProps(type, p.datasets), sel);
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
            <button className="k-btn" onClick={askModel}>
              <Icon name="refresh" size={15} />
              {tr("让模型重排")}
            </button>
            <button className="k-btn" onClick={checkA11y}>
              {tr("无障碍检查")}
            </button>
            <button className="k-btn" onClick={selfCheck} disabled={busy === "critique"}>
              <Icon name="view" size={15} />
              {tr("视觉自检")}
            </button>
            <span className="ed-model">{p.modelName ? tr("模型：{name}", { name: p.modelName }) : tr("未连接模型")}</span>
            <span className="ed-msg">{aiMsg}</span>
            <span style={{ marginLeft: "auto" }} className={`ed-score ${issues.some((i) => i.severity === "error") ? "bad" : ""}`}>
              {tr("{errors} 错误 · {warns} 提醒", { errors: issues.filter((i) => i.severity === "error").length, warns: issues.filter((i) => i.severity === "warn").length })}
            </span>
          </div>
          {coachOpen ? (
            <div className="ed-coach">
              <div className="ed-coach-score" data-good={ch.score >= p.taste.threshold || undefined}>
                <svg viewBox="0 0 36 36" width="38" height="38" aria-hidden>
                  <circle cx="18" cy="18" r="15" fill="none" stroke="var(--n-200, #ddd)" strokeWidth="3.5" />
                  <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" strokeWidth="3.5" strokeDasharray={`${(ch.score / 100) * 94.2} 94.2`} strokeLinecap="round" transform="rotate(-90 18 18)" />
                </svg>
                <b className="num">{ch.score}</b>
              </div>
              <div className="ed-coach-main">
                <div className="ed-coach-h">
                  <b>{tr("设计判定")}</b>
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
                      {x.kind === "ai" ? <span className="ed-sug-delta ai">AI</span> : <span className={`ed-sug-delta num ${(x.delta ?? 0) > 0 ? "up" : ""}`}>{(x.delta ?? 0) > 0 ? `+${x.delta}` : "±0"}</span>}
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
              <button className="k-iconbtn" aria-label={tr("收起设计判定")} onClick={() => setCoachOpen(false)}>
                <Icon name="close" size={14} />
              </button>
            </div>
          ) : (
            <button className="k-btn ed-coach-open" onClick={() => setCoachOpen(true)}>
              {tr("设计判定")} · <b className="num">{ch.score}</b>{tr("分")}{ch.suggestions.length ? tr(" · {n} 条建议", { n: ch.suggestions.length }) : ""}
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
            <div className="ed-canvas k-theme" style={p.themeStyle} data-astryx-theme="stone" data-density={p.density}>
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
                <b>{el.type}</b>
                <span className="num">{sel}</span>
              </div>
              {defs[el.type] ? <p className="ed-hint">{ZH[el.type]?.title ? <b>{tr("{title}。", { title: ZH[el.type].title })}</b> : null}{tr("用处：{use}。别用在：{avoid}。", { use: ZH[el.type]?.use ?? defs[el.type].meta.useWhen, avoid: ZH[el.type]?.avoid ?? defs[el.type].meta.avoidWhen })}{ZH[el.type]?.tryIt ? tr(" 试试：{x}。", { x: ZH[el.type].tryIt! }) : ""}</p> : null}
              <div className="ed-lock">
                <button className={`k-btn ${isLocked(p.spec, sel) ? "primary" : ""}`} onClick={() => p.onChange(toggleLock(p.spec, sel))}>
                  <Icon name="lock" size={14} />
                  {isLocked(p.spec, sel) ? tr("已锁定（AI 不会改）") : tr("锁定，不让 AI 改")}
                </button>
              </div>
              <div className="ed-ai">
                <textarea
                  className="ed-json"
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
              </div>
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
              <IssueList issues={issues.filter((i) => i.at === sel)} />
              <PropsForm key={sel} type={el.type} value={el.props} onChange={(v) => p.onChange(setProps(p.spec, sel, v))} />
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
  if (!issues.length) return <p className="ed-ok">{tr("检查通过")}</p>;
  return (
    <ul className="ed-issues">
      {issues.map((i, n) => (
        <li key={n}>
          <span className={`k-dot ${i.severity === "error" ? "neg" : ""}`} />
          <span className="num">{i.rule}</span> {i.message}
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

function PropsForm({ type, value, onChange }: { type: string; value: Record<string, unknown>; onChange: (v: Record<string, unknown>) => void }) {
  const shape = (defs[type]?.props as any)?.shape as Record<string, any> | undefined;
  if (!shape) return null;
  const set = (k: string, v: unknown) => onChange({ ...value, [k]: v });
  return (
    <div className="ed-form">
      {Object.entries(shape).map(([k, raw]) => {
        const s = unwrap(raw);
        const t = s?.def?.type;
        const v = value[k];
        const desc = raw?.description ?? s?.description;
        if (t === "string")
          return (
            <div className="ed-field" key={k}>
              <label>{k}</label>
              <input className="k-search" style={{ width: "100%" }} value={(v as string) ?? ""} onChange={(e) => set(k, e.target.value || (raw.safeParse(undefined).success ? undefined : null))} />
              {desc ? <small>{desc}</small> : null}
            </div>
          );
        if (t === "number")
          return (
            <div className="ed-field" key={k}>
              <label>{k}</label>
              <input className="k-search" type="number" style={{ width: "100%" }} value={(v as number) ?? ""} onChange={(e) => set(k, e.target.value === "" ? undefined : Number(e.target.value))} />
            </div>
          );
        if (t === "boolean")
          return (
            <label className="ed-check" key={k}>
              <input type="checkbox" checked={!!v} onChange={(e) => set(k, e.target.checked)} /> {k}
            </label>
          );
        if (t === "enum")
          return (
            <div className="ed-field" key={k}>
              <label>{k}</label>
              <select className="k-search" style={{ width: "100%" }} value={(v as string) ?? ""} onChange={(e) => set(k, e.target.value || undefined)}>
                <option value="">—</option>
                {(s.options as string[]).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </div>
          );
        return <JsonField key={k} name={k} value={v} schema={raw} onChange={(nv) => set(k, nv)} />;
      })}
    </div>
  );
}

function JsonField({ name, value, schema, onChange }: { name: string; value: unknown; schema: any; onChange: (v: unknown) => void }) {
  const [text, setText] = useState(JSON.stringify(value ?? null, null, 2));
  const [err, setErr] = useState("");
  return (
    <div className="ed-field">
      <label>{name}</label>
      <textarea
        className="ed-json num"
        value={text}
        rows={Math.min(12, text.split("\n").length + 1)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          try {
            const j = JSON.parse(text);
            const r = schema.safeParse(j);
            if (!r.success) throw new Error(r.error.issues[0]?.message ?? tr("不符合组件定义"));
            setErr("");
            onChange(j);
          } catch (e) {
            setErr((e as Error).message);
          }
        }}
      />
      {err ? <small className="k-neg">{err}</small> : null}
    </div>
  );
}
