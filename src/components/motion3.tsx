/**
 * Third set: AI-app UI and the app/site patterns people build most.
 *   ChatThread  PromptBox  AgentRun          (AI apps: streaming answers, tool calls, the composer)
 *   FeatureTabs StickyStory                  (product sites: show the product, not icon cards)
 *   AppSidebar  SlideOver  NotificationCenter Checklist WeekCalendar   (app shells and everyday app UI)
 * Same motion rules (answers input or real progress; no bounce; reduced motion respected) and built to pass WCAG 2.2 AA:
 * real buttons, labels, aria-live for streamed text, Esc/focus handling for overlays.
 */
import { authHeaders } from "../lib/api";
import { focusIsFree } from "./controls";
import type React from "react";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotionConfig as useReducedMotion } from "motion/react";
import { useStateBinding } from "@json-render/react";
import { Icon } from "./icons";
import { Empty, Frame } from "./shared";
import { uniqueBy } from "../lib/data";
import { SPRING, useCalm } from "./motion";
import { Art } from "./motion2";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P; children?: React.ReactNode };

/* ───────────────────────── streaming text ───────────────────────── */
function useStream(raw: string | null | undefined, on: boolean, cps = 60) {
  const text = raw ?? "";
  const reduce = useReducedMotion();
  const [n, setN] = useState(on && !reduce ? 0 : text.length);
  useEffect(() => {
    if (!on || reduce) return setN(text.length);
    setN(0);
    const t = setInterval(() => setN((x) => (x >= text.length ? (clearInterval(t), x) : x + Math.max(1, Math.round(cps / 30)))), 33);
    return () => clearInterval(t);
  }, [text, on, reduce, cps]);
  return { shown: text.slice(0, n), done: n >= text.length };
}

/* ───────────────────────── ChatThread ───────────────────────── */
type Tool = { name: string; detail?: string | null; status?: "ok" | "error" | null };
type Msg = { role: "user" | "assistant"; text: string; tools?: Tool[] | null; sources?: { title: string }[] | null };
function AssistantMsg({ m, stream, onDone }: { m: Msg; stream: boolean; onDone?: () => void }) {
  const { shown, done } = useStream(m.text, stream);
  useEffect(() => void (done && onDone?.()), [done]);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="k-msg a">
      {m.tools?.length ? (
        <div className="k-tools">
          {m.tools.map((t, i) => (
            <div key={i} className="k-tool" data-st={t.status ?? "ok"}>
              <button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                <Icon name={t.status === "error" ? "warning" : "done"} size={13} />
                {tr("调用")} <code>{t.name}</code>
                <Icon name={open === i ? "expand" : "next"} size={12} />
              </button>
              <AnimatePresence initial={false}>
                {open === i && t.detail ? (
                  <motion.pre initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                    {t.detail}
                  </motion.pre>
                ) : null}
              </AnimatePresence>
            </div>
          ))}
        </div>
      ) : null}
      <p>
        {shown}
        {!done ? <span className="k-caret" aria-hidden /> : null}
      </p>
      {done && m.sources?.length ? (
        <motion.div className="k-srcs" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          {m.sources.map((s, i) => (
            <span key={i} className="k-src">
              <b className="num">{i + 1}</b>
              {s.title}
            </span>
          ))}
        </motion.div>
      ) : null}
    </div>
  );
}

export function ChatThread({ props }: Ctx<{ title?: string | null; messages: Msg[]; placeholder?: string | null; suggestions?: string[] | null }>) {
  const [msgs, setMsgs] = useState<Msg[]>(props.messages);
  const [streaming, setStreaming] = useState(props.messages.length - 1);
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  // keep the newest message in view inside the log only (never scroll the page)
  useEffect(() => {
    const el = log.current;
    if (!el) return;
    const t = setInterval(() => (el.scrollTop = el.scrollHeight), 120);
    const stop = setTimeout(() => clearInterval(t), 6000);
    return () => (clearInterval(t), clearTimeout(stop));
  }, [msgs.length]);
  const send = (text: string) => {
    if (!text.trim() || busy) return;
    setBusy(true);
    const reply: Msg = { role: "assistant", text: tr("（演示回复）你问的是“{q}”。接上模型后，这里会流式显示真实回答；工具调用和引用来源会像上面一样展开。", { q: text.trim().slice(0, 40) }), tools: [{ name: "search_docs", detail: `query: ${text.trim().slice(0, 40)}\nresults: 3`, status: "ok" }] };
    setMsgs((m) => [...m, { role: "user", text }, reply]);
    setStreaming(msgs.length + 1);
  };
  return (
    <Frame title={props.title ?? undefined} flush>
      <div className="k-chat">
        <div ref={log} className="k-chat-log" role="log" aria-live="polite" aria-label={tr("对话")} tabIndex={0}>
          {msgs.map((m, i) =>
            m.role === "user" ? (
              <motion.div key={i} className="k-msg u" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}>
                <p>{m.text}</p>
              </motion.div>
            ) : (
              <AssistantMsg key={i} m={m} stream={i === streaming} onDone={() => i === streaming && setBusy(false)} />
            ),
          )}
        </div>
        {props.suggestions?.length && msgs.length <= props.messages.length ? (
          <div className="k-chat-sugs">
            {props.suggestions.map((s, _i) => (
              <button key={`${s}-${_i}`} className="k-chip" onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        ) : null}
        <PromptBox props={{ placeholder: props.placeholder ?? tr("问点什么…"), compact: true }} onSend={send} busy={busy} />
      </div>
    </Frame>
  );
}

/* ───────────────────────── PromptBox ───────────────────────── */
export function PromptBox({ props, onSend, busy: busyExt }: Ctx<{ placeholder?: string | null; models?: string[] | null; compact?: boolean | null; suggestions?: string[] | null }> & { onSend?: (t: string) => void; busy?: boolean }) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [model, setModel] = useState(props.models?.[0] ?? "");
  const [busyInt, setBusyInt] = useState(false);
  const busy = busyExt ?? busyInt;
  const ta = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(180, el.scrollHeight) + "px";
  }, [text]);
  const submit = () => {
    if (!text.trim()) return;
    if (onSend) onSend(text);
    else {
      setBusyInt(true);
      setTimeout(() => setBusyInt(false), 1600);
    }
    setText("");
    setFiles([]);
  };
  const body = (
    <div className="k-prompt" data-compact={props.compact || undefined}>
      <AnimatePresence initial={false}>
        {files.length ? (
          <motion.div className="k-prompt-files" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            {files.map((f, _i) => (
              <span key={`${f}-${_i}`} className="k-chip">
                <Icon name="file" size={12} /> {f}
                <button aria-label={tr("移除 {name}", { name: f })} onClick={() => setFiles(files.filter((x) => x !== f))}>
                  <Icon name="close" size={11} />
                </button>
              </span>
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
      <label htmlFor={id} className="k-sr">
        {tr("输入内容")}
      </label>
      <textarea
        id={id}
        ref={ta}
        rows={1}
        value={text}
        placeholder={props.placeholder ?? tr("描述你要做的事…")}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="k-prompt-bar">
        <button type="button" className="k-iconbtn" aria-label={tr("添加附件")} onClick={() => fileRef.current?.click()}>
          <Icon name="add" size={15} />
        </button>
        <input ref={fileRef} type="file" hidden multiple onChange={(e) => setFiles([...files, ...[...(e.target.files ?? [])].map((f) => f.name)])} />
        {props.models?.length ? (
          <select value={model} onChange={(e) => setModel(e.target.value)} aria-label={tr("模型")}>
            {props.models.map((m, _i) => (
              <option key={`${m}-${_i}`}>{m}</option>
            ))}
          </select>
        ) : null}
        <span className="k-prompt-hint">{tr("Enter 发送 · Shift+Enter 换行")}</span>
        <motion.button className="k-prompt-send" aria-label={busy ? tr("停止") : tr("发送")} onClick={submit} disabled={!busy && !text.trim()} layout>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={busy ? "stop" : "send"} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}>
              {busy ? <i className="k-stop" /> : <Icon name="forward" size={15} />}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </div>
    </div>
  );
  if (props.compact) return body;
  return (
    <section className="k-prompt-wrap">
      {body}
      {props.suggestions?.length ? (
        <div className="k-chat-sugs">
          {props.suggestions.map((s, _i) => (
            <button key={`${s}-${_i}`} className="k-chip" onClick={() => setText(s)}>
              {s}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

/* ───────────────────────── AgentRun ───────────────────────── */
type Step = { label: string; tool?: string | null; detail?: string | null; seconds?: number | null };
export function AgentRun({ props }: Ctx<{ title: string; steps: Step[]; result?: string | null }>) {
  const [at, setAt] = useState(-1); // -1 idle, steps.length = done
  const [open, setOpen] = useState<number | null>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (at < 0 || at >= props.steps.length) return;
    const t = setTimeout(() => setAt(at + 1), reduce ? 150 : Math.max(500, (props.steps[at].seconds ?? 1) * 700));
    return () => clearTimeout(t);
  }, [at, props.steps, reduce]);
  const done = at >= props.steps.length;
  const pct = at < 0 ? 0 : Math.min(1, at / props.steps.length);
  return (
    <Frame
      title={props.title}
      meta={
        <button className="k-btn ed-mini" onClick={() => setAt(0)} disabled={at >= 0 && !done}>
          {at < 0 ? tr("运行") : done ? tr("再运行一次") : tr("运行中…")}
        </button>
      }
    >
      <div className="k-run">
        <div className="k-run-bar" aria-hidden>
          <motion.i animate={{ scaleX: pct }} transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }} />
        </div>
        <ol aria-live="polite">
          {props.steps.map((s, i) => {
            const st = at < 0 || i > at ? "wait" : i === at ? "run" : "ok";
            return (
              <li key={i} data-st={st}>
                <span className="k-run-dot" aria-hidden>
                  {st === "ok" ? <Icon name="done" size={13} /> : st === "run" ? <i className="k-spin" /> : null}
                </span>
                <button className="k-run-main" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} disabled={!s.detail}>
                  <span>{s.label}</span>
                  {s.tool ? <code>{s.tool}</code> : null}
                  <span className="k-sr">{st === "ok" ? tr("已完成") : st === "run" ? tr("进行中") : tr("等待中")}</span>
                </button>
                <AnimatePresence initial={false}>
                  {open === i && s.detail ? (
                    <motion.pre initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                      {s.detail}
                    </motion.pre>
                  ) : null}
                </AnimatePresence>
              </li>
            );
          })}
        </ol>
        <AnimatePresence>
          {done && props.result ? (
            <motion.div className="k-run-res" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <Icon name="done" size={15} />
              {props.result}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </Frame>
  );
}

/* ───────────────────────── FeatureTabs ───────────────────────── */
type Feat = { label: string; title: string; body: string; points?: string[] | null; image?: string | null };
export function FeatureTabs({ props }: Ctx<{ title?: string | null; items: Feat[] }>) {
  const [i, setI] = useState(0);
  const id = useId();
  const cur = (props.items ?? [])[i];
  if (!cur) return <section className="k-ft">{props.title ? <h2 className="k-ft-h">{props.title}</h2> : null}<Empty text={tr("还没有内容")} next={null} /></section>;
  return (
    <section className="k-ft">
      {props.title ? <h2 className="k-ft-h">{props.title}</h2> : null}
      <div className="k-ft-grid">
        <div className="k-ft-list" role="tablist" aria-orientation="vertical" onKeyDown={(e) => (e.key === "ArrowDown" ? setI((i + 1) % props.items.length) : e.key === "ArrowUp" ? setI((i - 1 + props.items.length) % props.items.length) : null)}>
          <LayoutGroup id={id}>
            {props.items.map((f, k) => (
              <button key={`${f.label}-${k}`} role="tab" id={`${id}-t${k}`} aria-selected={k === i} aria-controls={`${id}-p`} tabIndex={k === i ? 0 : -1} className="k-ft-tab" onClick={() => setI(k)}>
                {k === i ? <motion.span layoutId="ft-ind" className="k-ft-ind" transition={SPRING} /> : null}
                <b>{f.label}</b>
                <span>{f.title}</span>
              </button>
            ))}
          </LayoutGroup>
        </div>
        <div className="k-ft-panel" role="tabpanel" id={`${id}-p`} aria-labelledby={`${id}-t${i}`}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={i} initial={{ opacity: 0, x: 16, scale: 0.98 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -12, scale: 0.98 }} transition={{ duration: 0.24, ease: [0.2, 0, 0, 1] }}>
              <div className="k-ft-img">{cur.image ? <img src={cur.image} alt="" /> : <Art seed={cur.label + cur.title} />}</div>
              <h3>{cur.title}</h3>
              <p>{cur.body}</p>
              {cur.points?.length ? (
                <ul>
                  {cur.points.map((p, k) => (
                    <motion.li key={`${p}-${k}`} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.06 * k + 0.1 }}>
                      <Icon name="check" size={13} /> {p}
                    </motion.li>
                  ))}
                </ul>
              ) : null}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── StickyStory ───────────────────────── */
export function StickyStory({ props }: Ctx<{ title?: string | null; steps: { title: string; body: string; image?: string | null }[] }>) {
  const [i, setI] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setI(Number((e.target as HTMLElement).dataset.i))), { rootMargin: "-45% 0px -45% 0px" });
    refs.current.forEach((r) => r && io.observe(r));
    return () => io.disconnect();
  }, [props.steps?.length]);
  const cur = (props.steps ?? [])[i];
  if (!cur) return <section className="k-story">{props.title ? <h2 className="k-ft-h">{props.title}</h2> : null}<Empty text={tr("还没有内容")} next={null} /></section>;
  return (
    <section className="k-story">
      {props.title ? <h2 className="k-ft-h">{props.title}</h2> : null}
      <div className="k-story-grid">
        <div className="k-story-steps">
          {props.steps.map((s, k) => (
            <div key={k} ref={(el) => void (refs.current[k] = el)} data-i={k} className="k-story-step" data-on={k === i || undefined}>
              <span className="num k-story-n">{String(k + 1).padStart(2, "0")}</span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </div>
          ))}
        </div>
        <div className="k-story-media">
          <div className="k-story-sticky">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div key={i} className="k-story-frame" initial={{ opacity: 0, y: 24, rotateX: 8 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, y: -24, rotateX: -8 }} transition={{ duration: 0.4, ease: [0.2, 0, 0, 1] }} style={{ transformPerspective: 900 }}>
                {cur.image ? <img src={cur.image} alt="" /> : <Art seed={cur.title} />}
              </motion.div>
            </AnimatePresence>
            <div className="k-story-dots" aria-hidden>
              {props.steps.map((_, k) => (
                <i key={k} data-on={k === i || undefined} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── AppSidebar ───────────────────────── */
type NavItem = { label: string; value: string; icon: string; badge?: number | null };
export function AppSidebar({ props }: Ctx<{ product: string; sections: { title?: string | null; items: NavItem[] }[]; statePath?: string | null; user?: string | null }>) {
  const [v, setV] = useStateBinding<string>(props.statePath ?? "/ui/nav");
  const cur = v ?? props.sections[0]?.items[0]?.value;
  const [mini, setMini] = useState(false);
  const id = useId();
  return (
    <motion.nav className="k-side" data-mini={mini || undefined} layout transition={SPRING} aria-label={tr("{product} 导航", { product: props.product })}>
      <div className="k-side-top">
        <span className="k-side-logo" aria-hidden>
          {props.product.slice(0, 1)}
        </span>
        {!mini ? <b>{props.product}</b> : null}
        <button className="k-iconbtn k-side-tog" aria-label={mini ? tr("展开侧栏") : tr("收起侧栏")} aria-expanded={!mini} onClick={() => setMini(!mini)}>
          <Icon name={mini ? "next" : "prev"} size={14} />
        </button>
      </div>
      <LayoutGroup id={id}>
        {props.sections.map((s, si) => (
          <div key={si} className="k-side-sec">
            {s.title && !mini ? <span className="k-side-st">{s.title}</span> : null}
            {(s.items ?? []).map((it, _i) => {
              const on = it.value === cur;
              return (
                <button key={`${it.value}-${_i}`} className="k-side-item" aria-current={on ? "page" : undefined} onClick={() => setV(it.value)} title={mini ? it.label : undefined} aria-label={mini ? it.label : undefined}>
                  {on ? <motion.span layoutId="side-ind" className="k-side-ind" transition={SPRING} /> : null}
                  <Icon name={it.icon} size={16} />
                  {!mini ? <span>{it.label}</span> : null}
                  {it.badge && !mini ? <span className="k-side-badge num">{it.badge}</span> : null}
                </button>
              );
            })}
          </div>
        ))}
      </LayoutGroup>
      {props.user ? (
        <div className="k-side-user">
          <span className="k-side-av" aria-hidden>
            {props.user.slice(0, 1)}
          </span>
          {!mini ? <span>{props.user}</span> : null}
        </div>
      ) : null}
    </motion.nav>
  );
}

/* ───────────────────────── SlideOver ───────────────────────── */
type Field = { label: string; name?: string | null; type?: "text" | "email" | "number" | "textarea" | "select" | null; placeholder?: string | null; options?: string[] | null; required?: boolean | null };
export function SlideOver({ props }: Ctx<{ trigger: string; title: string; description?: string | null; fields: Field[]; submit?: string | null; action?: string | null }>) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<false | string>(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    setTimeout(() => panel.current?.querySelector<HTMLElement>("input,textarea,select")?.focus(), 60);
    const k = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab" && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>("button,input,textarea,select")].filter((x) => !x.hasAttribute("disabled"));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) (e.preventDefault(), f.at(-1)!.focus());
        else if (!e.shiftKey && document.activeElement === f.at(-1)) (e.preventDefault(), f[0].focus());
      }
    };
    window.addEventListener("keydown", k);
    return () => {
      window.removeEventListener("keydown", k);
      if (focusIsFree(panel.current)) (prev ?? btn.current)?.focus();
    };
  }, [open]);
  return (
    <div className="k-so-wrap">
      <button ref={btn} className="k-btn primary" onClick={() => (setOpen(true), setSent(false), setErr(null))} aria-haspopup="dialog">
        {props.trigger}
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div className="k-so-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div ref={panel} className="k-so" role="dialog" aria-modal="true" aria-labelledby={`${id}-h`} initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={SPRING} onClick={(e) => e.stopPropagation()}>
              <header>
                <h2 id={`${id}-h`}>{props.title}</h2>
                <button className="k-iconbtn" aria-label={tr("关闭")} onClick={() => setOpen(false)}>
                  <Icon name="close" />
                </button>
              </header>
              {props.description ? <p className="k-so-desc">{props.description}</p> : null}
              {sent ? (
                <motion.div className="k-so-done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
                  <Icon name="done" size={22} />
                  <b>{sent}</b>
                </motion.div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!props.action) return setSent(tr("已提交（演示：没有连到任何数据源）"));
                    const values = Object.fromEntries(new FormData(e.currentTarget).entries());
                    setBusy(true);
                    setErr(null);
                    try {
                      const r = await fetch(`./api/forms/${props.action}`, { method: "POST", headers: authHeaders(), body: JSON.stringify(values) });
                      const j = await r.json().catch(() => ({}));
                      if (!r.ok) throw new Error(j.error ?? `${r.status}`);
                      setSent(tr("已写入 {what}", { what: j.wrote ?? "" }));
                    } catch (x) {
                      setErr((x as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {props.fields.map((f, i) => (
                    <label key={i} className="k-field">
                      <span>
                        {f.label}
                        {f.required ? <i aria-hidden> *</i> : null}
                      </span>
                      {f.type === "textarea" ? (
                        <textarea name={f.name ?? f.label} rows={4} placeholder={f.placeholder ?? ""} required={!!f.required} />
                      ) : f.type === "select" ? (
                        <select name={f.name ?? f.label} required={!!f.required}>
                          {(f.options ?? []).map((o, _i) => (
                            <option key={`${o}-${_i}`}>{o}</option>
                          ))}
                        </select>
                      ) : (
                        <input name={f.name ?? f.label} type={f.type ?? "text"} placeholder={f.placeholder ?? ""} required={!!f.required} />
                      )}
                    </label>
                  ))}
                  <div className="k-so-foot">
                    <button type="button" className="k-btn" onClick={() => setOpen(false)}>
                      {tr("取消")}
                    </button>
                    <button className="k-btn primary" disabled={busy}>{busy ? tr("正在写入…") : props.submit ?? tr("提交")}</button>
                  </div>
                  {err ? <p className="k-so-err" role="alert">{err}</p> : null}
                </form>
              )}
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* ───────────────────────── NotificationCenter ───────────────────────── */
type Note = { id: string; title: string; body?: string | null; time: string; icon?: string | null; unread?: boolean | null };
export function NotificationCenter({ props }: Ctx<{ title?: string | null; items: Note[] }>) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(() => uniqueBy(props.items, (n) => n.id));
  const unread = items.filter((n) => n.unread).length;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const c = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", k);
    window.addEventListener("mousedown", c);
    return () => (window.removeEventListener("keydown", k), window.removeEventListener("mousedown", c));
  }, [open]);
  return (
    <div className="k-nc" ref={ref}>
      <button className="k-nc-bell" aria-label={unread ? tr("通知，{n} 条未读", { n: unread }) : tr("通知")} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="notify" size={17} />
        <AnimatePresence>
          {unread ? (
            <motion.span key={unread} className="k-nc-count num" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} aria-hidden>
              {unread}
            </motion.span>
          ) : null}
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div className="k-nc-pop" role="dialog" aria-label={props.title ?? tr("通知")} initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
            <header>
              <b>{props.title ?? tr("通知")}</b>
              <button className="k-linkbtn" onClick={() => setItems(items.map((n) => ({ ...n, unread: false })))} disabled={!unread}>
                {tr("全部标为已读")}
              </button>
            </header>
            <ul>
              <AnimatePresence initial={false}>
                {items.map((n) => (
                  <motion.li key={n.id} layout exit={{ opacity: 0, x: 30 }} data-unread={n.unread || undefined}>
                    <span className="k-feed-ic">
                      <Icon name={n.icon ?? "notify"} size={14} />
                    </span>
                    <span className="k-nc-tx">
                      <b>{n.title}</b>
                      {n.body ? <span>{n.body}</span> : null}
                      <time>{n.time}</time>
                    </span>
                    <button className="k-iconbtn" aria-label={tr("忽略：{title}", { title: n.title })} onClick={() => setItems(items.filter((x) => x.id !== n.id))}>
                      <Icon name="close" size={12} />
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
              {!items.length ? <li className="k-empty">{tr("没有通知")}</li> : null}
            </ul>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/* ───────────────────────── Checklist ───────────────────────── */
export function Checklist({ props }: Ctx<{ title: string; items: { label: string; detail?: string | null; done?: boolean | null; action?: string | null }[] }>) {
  const [done, setDone] = useState(() => props.items.map((i) => !!i.done));
  const n = done.filter(Boolean).length;
  const all = n === props.items.length;
  return (
    <Frame title={props.title} meta={<span className="num">{n} / {props.items.length}</span>}>
      <div className="k-cl">
        <div className="k-cl-bar" role="progressbar" aria-valuemin={0} aria-valuemax={props.items.length} aria-valuenow={n} aria-label={tr("完成进度")}>
          <motion.i animate={{ scaleX: n / props.items.length }} transition={SPRING} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          {all ? (
            <motion.div key="all" className="k-cl-all" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
              <Icon name="done" size={20} />
              <b>{tr("都完成了")}</b>
              <button className="k-linkbtn" onClick={() => setDone(props.items.map(() => false))}>
                {tr("重来一遍")}
              </button>
            </motion.div>
          ) : (
            <motion.ul key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {props.items.map((it, i) => (
                <li key={`${it.label}-${i}`} data-done={done[i] || undefined}>
                  <button role="checkbox" aria-checked={done[i]} className="k-cl-box" onClick={() => setDone(done.map((d, j) => (j === i ? !d : d)))} aria-label={it.label}>
                    <motion.svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
                      <motion.path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={false} animate={{ pathLength: done[i] ? 1 : 0 }} transition={{ duration: 0.22 }} />
                    </motion.svg>
                  </button>
                  <span className="k-cl-tx">
                    <b>{it.label}</b>
                    {it.detail ? <span>{it.detail}</span> : null}
                  </span>
                  {it.action && !done[i] ? (
                    <button className="k-btn ed-mini" onClick={() => setDone(done.map((d, j) => (j === i ? true : d)))}>
                      {it.action}
                    </button>
                  ) : null}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </Frame>
  );
}

/* ───────────────────────── WeekCalendar ───────────────────────── */
type Ev = { title: string; day: number; start: number; end: number; who?: string | null; tone?: "a" | "b" | "c" | null };
export function WeekCalendar({ props }: Ctx<{ title: string; days?: string[] | null; from?: number | null; to?: number | null; events: Ev[]; today?: number | null }>) {
  const calm = useCalm();
  const days = props.days ?? [tr("周一"), tr("周二"), tr("周三"), tr("周四"), tr("周五")];
  const from = props.from ?? 9, to = props.to ?? 19;
  const H = 44;
  const [sel, setSel] = useState<number | null>(null);
  const hours = useMemo(() => Array.from({ length: to - from }, (_, i) => from + i), [from, to]);
  const cur = sel === null ? null : props.events[sel];
  return (
    <Frame title={props.title} meta={cur ? `${days[cur.day]} ${fmtH(cur.start)}–${fmtH(cur.end)} · ${cur.title}${cur.who ? ` · ${cur.who}` : ""}` : tr("点一个日程看详情")}>
      <div className="k-cal k-scroll" tabIndex={0} role="region" aria-label={tr("{title}（可横向滚动）", { title: props.title || tr("本周日程") })}>
        <div className="k-cal-head" style={{ gridTemplateColumns: `44px repeat(${days.length}, minmax(90px, 1fr))` }}>
          <span />
          {days.map((d, i) => (
            <span key={`${d}-${i}`} data-today={i === props.today || undefined}>
              {d}
            </span>
          ))}
        </div>
        <div className="k-cal-body" style={{ gridTemplateColumns: `44px repeat(${days.length}, minmax(90px, 1fr))`, height: hours.length * H }}>
          <div className="k-cal-hours">
            {hours.map((h, _i) => (
              <span key={`${h}-${_i}`} className="num" style={{ height: H }}>
                {h}:00
              </span>
            ))}
          </div>
          {days.map((_, di) => (
            <div key={di} className="k-cal-col" data-today={di === props.today || undefined} style={{ backgroundSize: `100% ${H}px` }}>
              {props.events.map((e, ei) =>
                e.day === di ? (
                  <motion.button
                    key={ei}
                    className="k-cal-ev"
                    data-tone={e.tone ?? "a"}
                    data-on={sel === ei || undefined}
                    style={{ top: (e.start - from) * H + 2, height: Math.max(22, (e.end - e.start) * H - 4) }}
                    onClick={() => setSel(sel === ei ? null : ei)}
                    whileHover={calm ? undefined : { y: -1 }}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: ei * 0.03 }}
                    aria-pressed={sel === ei}
                  >
                    <b>{e.title}</b>
                    <span className="num">
                      {fmtH(e.start)}–{fmtH(e.end)}
                    </span>
                  </motion.button>
                ) : null,
              )}
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}
const fmtH = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/* ───────── Screens: one app, several screens, switched by the sidebar (same statePath) ───────── */
export function Screens({ props, children }: Ctx<{ screens: { value: string; label: string }[]; statePath?: string | null }>) {
  const [v] = useStateBinding<string>(props.statePath ?? "/ui/nav");
  const kids = Array.isArray(children) ? children : [children];
  const idx = Math.max(0, props.screens.findIndex((s) => s.value === v));
  const reduce = useReducedMotion();
  return (
    <div className="k-screens" aria-live="polite">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={props.screens[idx]?.value ?? idx}
          className="k-screen-wrap"
          role="region"
          aria-label={props.screens[idx]?.label}
          initial={reduce ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0, transitionEnd: { transform: "none" } }}
          exit={reduce ? undefined : { opacity: 0, y: -4, transition: { duration: 0.12 } }}
          transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {kids[idx] ?? null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function Screen({ props, children }: Ctx<{ title?: string | null }>) {
  return (
    <div className="k-screen">
      {props.title ? <h2 className="k-screen-title">{props.title}</h2> : null}
      {children}
    </div>
  );
}
