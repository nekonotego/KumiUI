/**
 * Interaction components people ask for by name (docs/组件覆盖对照.md): the ones that turned up in all three lists
 * we compared against (a 480-element gallery, a 23-component glass library, a 141-term interaction handbook).
 *
 *   BulkList       select several, act on them, and take it back (the snackbar says what happened)
 *   ConfirmAction  a risky action asks first: a dialog, press-and-hold, or typing a word
 *   Sheet          a bottom sheet of choices, for phones
 *   Menu           a button that opens a menu
 *   ChoiceGroup    radio / checkbox as rows, cards or chips
 *   RangeSlider    one value or a range, optionally over a histogram
 *   Quantity       minus / number / plus
 *   SearchBox      search with suggestions as you type
 *   Pagination     pages, page size, jump to page
 *   ProgressBar    how far along, done, or failed with a way to retry
 *   CodeInput      a one-time code, one box per digit, paste works
 *   TagInput       type a tag, press Enter
 *   Rating         average, distribution, and optionally your own rating
 *
 * Every motion here answers one question: after it moves, does the person know what just happened?
 * Motion uses the tokens only (--dur-*, --ease, --ease-exit, --dist-*), so the quiet level and reduced motion apply.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useStateBinding } from "@json-render/react";
import { Empty, Frame } from "./shared";
import { Icon } from "./icons";
import { txt, uniqueBy } from "../lib/data";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P; emit?: (e: string) => void };
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const list = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v.filter((x) => x != null) : []);

/** a modal layer: focus goes in, Tab stays in, Esc closes, focus returns to where it was */
/** a closing layer gives the focus back only when it holds it, or nothing does: never out of a field the person is in */
export const focusIsFree = (layer: HTMLElement | null) => { const a = document.activeElement; return !a || a === document.body || !!layer?.contains(a); };
function useLayer(open: boolean, close: () => void, panel: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => (panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current?.querySelector<HTMLElement>("button,input,[tabindex='0']"))?.focus(), 30);
    const k = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); close(); }
      if (e.key === "Tab" && panel.current) {
        const f = [...panel.current.querySelectorAll<HTMLElement>("button,input,textarea,select,[tabindex='0']")].filter((x) => !x.hasAttribute("disabled"));
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1)!.focus(); }
        else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
      }
    };
    window.addEventListener("keydown", k);
    return () => { clearTimeout(t); window.removeEventListener("keydown", k); if (focusIsFree(panel.current)) prev?.focus?.(); };
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
}

/* ─────────────── BulkList ─────────────── */
type BulkItem = { id?: string | null; label: string; detail?: string | null; meta?: string | null };
export function BulkList({ props }: Ctx<{ title: string; items: BulkItem[]; noun?: string | null }>) {
  const items = useMemo(() => uniqueBy(list(props.items).filter((x) => x.label != null).slice(0, 200).map((x, i) => ({ ...x, key: String(x.id ?? `${x.label}-${i}`) })), (x) => x.key), [props.items]);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [last, setLast] = useState<{ keys: string[]; verb: "archive" | "delete" } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const all = useRef<HTMLInputElement>(null);
  const rows = items.filter((x) => !gone.has(x.key));
  const noun = props.noun ?? tr("项");
  useEffect(() => { if (all.current) all.current.indeterminate = sel.size > 0 && sel.size < rows.length; }, [sel, rows.length]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const act = (verb: "archive" | "delete") => {
    const keys = [...sel];
    setGone((g) => new Set([...g, ...keys])); setSel(new Set()); setLast({ keys, verb });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setLast(null), 8000);
  };
  const undo = () => { if (!last) return; setGone((g) => { const n = new Set(g); last.keys.forEach((k) => n.delete(k)); return n; }); setLast(null); if (timer.current) clearTimeout(timer.current); };
  const toggle = (k: string) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  return (
    <Frame title={props.title} meta={tr("{n} {noun}", { n: rows.length, noun })}>
      {items.length ? (
        <div className="k-bulk">
          <div className="k-bulk-bar" data-on={sel.size > 0 || undefined}>
            <label className="k-bulk-all"><input ref={all} type="checkbox" checked={rows.length > 0 && sel.size === rows.length} disabled={!rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.key)) : new Set())} /><span>{sel.size ? tr("已选 {n} {noun}", { n: sel.size, noun }) : tr("全选")}</span></label>
            {sel.size ? (
              <span className="k-bulk-acts">
                <button className="k-btn" onClick={() => act("archive")}><Icon name="folder" />{tr("归档")}</button>
                <button className="k-btn" onClick={() => act("delete")}><Icon name="delete" />{tr("删除")}</button>
              </span>
            ) : null}
          </div>
          {rows.length ? (
            <ul className="k-bulk-list">
              {rows.map((r) => (
                <li key={r.key} data-on={sel.has(r.key) || undefined}>
                  <label><input type="checkbox" checked={sel.has(r.key)} onChange={() => toggle(r.key)} /><span className="k-bulk-label">{txt(r.label)}</span></label>
                  {r.detail ? <span className="k-bulk-detail">{r.detail}</span> : null}
                  {r.meta ? <span className="k-bulk-meta num">{r.meta}</span> : null}
                </li>
              ))}
            </ul>
          ) : <Empty text={tr("这里已经清空了")} next={last ? tr("点下面的“撤销”可以拿回来") : null} />}
          <div className="k-snack" role="status" aria-live="polite" data-on={last ? true : undefined}>
            {last ? (<><span>{last.verb === "delete" ? tr("已删除 {n} {noun}", { n: last.keys.length, noun }) : tr("已归档 {n} {noun}", { n: last.keys.length, noun })}</span><button className="k-snack-undo" onClick={undo}>{tr("撤销")}</button></>) : null}
          </div>
        </div>
      ) : <Empty text={tr("还没有内容")} next={null} />}
    </Frame>
  );
}

/* ─────────────── ConfirmAction ─────────────── */
export function ConfirmAction({ props, emit }: Ctx<{ label: string; title: string; message?: string | null; mode?: "dialog" | "hold" | "type" | null; word?: string | null; confirm?: string | null; done?: string | null }>) {
  const mode = props.mode ?? "dialog";
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const [holding, setHolding] = useState(false);
  const [typed, setTyped] = useState("");
  const [hint, setHint] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const id = useId();
  const word = (props.word ?? "").trim();
  useLayer(open, () => setOpen(false), panel);
  useEffect(() => () => { if (hold.current) clearTimeout(hold.current); }, []);
  const finish = () => { setOpen(false); setHolding(false); setDone(true); setTyped(""); emit?.("confirm"); };
  const down = () => { if (mode !== "hold") return; setHint(false); setHolding(true); hold.current = setTimeout(finish, 1000); };
  const up = () => { if (!holding) return; if (hold.current) clearTimeout(hold.current); setHolding(false); setHint(true); };
  const needWord = mode === "type" && word.length > 0;
  if (done) return (
    <div className="k-confirm" role="status">
      <span className="k-confirm-done"><Icon name="done" />{props.done ?? tr("已完成")}</span>
      <button className="k-btn" onClick={() => { setDone(false); emit?.("undo"); }}>{tr("撤销")}</button>
    </div>
  );
  return (
    <div className="k-confirm">
      {mode === "hold" ? (
        // a pointer holds for one second; the keyboard and assistive tech get the same action through a dialog
        <button className="k-btn k-hold" data-holding={holding || undefined} onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } }} aria-describedby={`${id}-hint`}>
          <span className="k-hold-fill" aria-hidden />
          <span className="k-hold-label"><Icon name="delete" />{props.label}</span>
        </button>
      ) : (
        <button className="k-btn" onClick={() => setOpen(true)} aria-haspopup="dialog"><Icon name="delete" />{props.label}</button>
      )}
      {mode === "hold" ? <span id={`${id}-hint`} className="k-confirm-hint" data-warn={hint || undefined}>{hint ? tr("松开得太早了：按住 1 秒才会执行") : tr("按住 1 秒执行")}</span> : null}
      {open ? (
        <div className="k-layer-back" onClick={() => setOpen(false)}>
          <div ref={panel} className="k-dialog k-float" role="alertdialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={props.message ? `${id}-m` : undefined} onClick={(e) => e.stopPropagation()}>
            <h2 id={`${id}-t`}>{props.title}</h2>
            {props.message ? <p id={`${id}-m`}>{props.message}</p> : null}
            {needWord ? (
              <label className="k-field"><span>{tr("输入“{word}”确认", { word })}</span><input data-autofocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} /></label>
            ) : null}
            <div className="k-dialog-acts">
              <button className="k-btn" data-autofocus={needWord ? undefined : true} onClick={() => setOpen(false)}>{tr("取消")}</button>
              <button className="k-btn k-danger" disabled={needWord && typed.trim() !== word} onClick={finish}>{props.confirm ?? props.label}</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ─────────────── Sheet ─────────────── */
export function Sheet({ props }: Ctx<{ trigger: string; title: string; description?: string | null; items: { label: string; detail?: string | null; icon?: string | null }[] }>) {
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [dy, setDy] = useState(0);
  const start = useRef<number | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const items = list(props.items).filter((x) => x.label != null).slice(0, 40);
  useLayer(open, () => setOpen(false), panel);
  const end = () => { if (start.current == null) return; start.current = null; if (dy > 80) setOpen(false); else if (dy < -40) setFull(true); setDy(0); };
  return (
    <div className="k-sheet-wrap">
      <button className="k-btn" onClick={() => (setOpen(true), setFull(false))} aria-haspopup="dialog">{props.trigger}</button>
      {picked ? <span className="k-sheet-picked" role="status">{tr("已选：{label}", { label: picked })}</span> : null}
      {open ? (
        <div className="k-layer-back k-layer-bottom" onClick={() => setOpen(false)}>
          <div ref={panel} className="k-sheet k-float" data-full={full || undefined} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} onClick={(e) => e.stopPropagation()} style={dy > 0 ? { transform: `translateY(${dy}px)` } : undefined}>
            <button className="k-sheet-grip" aria-label={full ? tr("收起一半") : tr("展开到全屏")} aria-expanded={full} onClick={() => setFull((f) => !f)}
              onPointerDown={(e) => { start.current = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }} onPointerMove={(e) => { if (start.current != null) setDy(e.clientY - start.current); }} onPointerUp={end} onPointerCancel={end}><i aria-hidden /></button>
            <header><h2 id={`${id}-t`}>{props.title}</h2><button className="k-iconbtn" aria-label={tr("关闭")} onClick={() => setOpen(false)}><Icon name="close" /></button></header>
            {props.description ? <p className="k-sheet-desc">{props.description}</p> : null}
            {items.length ? (
              <ul className="k-sheet-list">
                {items.map((it, i) => (
                  <li key={`${it.label}-${i}`}><button onClick={() => { setPicked(String(it.label)); setOpen(false); }}>{it.icon ? <Icon name={it.icon} /> : null}<span><b>{txt(it.label)}</b>{it.detail ? <small>{it.detail}</small> : null}</span>{picked === it.label ? <Icon name="check" label={tr("当前选择")} /> : null}</button></li>
                ))}
              </ul>
            ) : <Empty text={tr("没有可选的项")} next={null} />}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ─────────────── Menu ─────────────── */
type MenuItem = { label: string; icon?: string | null; shortcut?: string | null; danger?: boolean | null; disabled?: boolean | null };
export function Menu({ props, emit }: Ctx<{ label: string; icon?: string | null; items: MenuItem[]; statePath?: string | null }>) {
  const [, write] = useStateBinding<string>(props.statePath ?? "/ui/menu");
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [at, setAt] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  const items = list(props.items).filter((x) => x.label != null).slice(0, 30);
  const live = items.map((x, i) => (x.disabled ? -1 : i)).filter((i) => i >= 0);
  useEffect(() => {
    if (!open) return;
    const r = btn.current?.getBoundingClientRect();
    setUp(!!r && innerHeight - r.bottom < Math.min(320, items.length * 36 + 16) && r.top > innerHeight - r.bottom);
    setAt(live[0] ?? 0);
    const out = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    window.addEventListener("pointerdown", out);
    return () => window.removeEventListener("pointerdown", out);
  }, [open]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) wrap.current?.querySelector<HTMLElement>(`[data-i="${at}"]`)?.focus(); }, [open, at]);
  const close = (focus = true) => { setOpen(false); if (focus) btn.current?.focus(); };
  const choose = (i: number) => { const it = items[i]; if (!it || it.disabled) return; setPicked(String(it.label)); if (props.statePath) write(String(it.label)); close(); emit?.("select"); };
  const key = (e: KeyboardEvent) => {
    const p = live.indexOf(at);
    if (e.key === "ArrowDown") { e.preventDefault(); setAt(live[(p + 1) % live.length] ?? at); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt(live[(p - 1 + live.length) % live.length] ?? at); }
    else if (e.key === "Home") { e.preventDefault(); setAt(live[0] ?? at); }
    else if (e.key === "End") { e.preventDefault(); setAt(live.at(-1) ?? at); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === "Tab") close(false);
    else if (e.key.length === 1) { const c = e.key.toLowerCase(); const hit = live.find((i) => i > at && String(items[i].label).toLowerCase().startsWith(c)) ?? live.find((i) => String(items[i].label).toLowerCase().startsWith(c)); if (hit != null) setAt(hit); }
  };
  return (
    <div className="k-menu-wrap" ref={wrap}>
      <button ref={btn} className="k-btn" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? `${id}-m` : undefined} onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}>
        {props.icon ? <Icon name={props.icon} /> : null}{props.label}<Icon name="expand" />
      </button>
      {picked ? <span className="k-menu-picked" role="status">{tr("已选：{label}", { label: picked })}</span> : null}
      {open ? (
        <ul id={`${id}-m`} className="k-menu k-float" role="menu" aria-label={props.label} data-up={up || undefined} onKeyDown={key}>
          {items.length ? items.map((it, i) => (
            <li key={`${it.label}-${i}`} role="none">
              <button role="menuitem" data-i={i} tabIndex={i === at ? 0 : -1} aria-disabled={it.disabled || undefined} data-danger={it.danger || undefined} onClick={() => choose(i)} onPointerEnter={() => !it.disabled && setAt(i)}>
                {it.icon ? <Icon name={it.icon} /> : <span className="k-menu-gap" aria-hidden />}<span className="k-menu-label">{txt(it.label)}</span>{it.shortcut ? <kbd>{it.shortcut}</kbd> : null}
              </button>
            </li>
          )) : <li className="k-menu-empty" role="none">{tr("没有可用的操作")}</li>}
        </ul>
      ) : null}
    </div>
  );
}

/* ─────────────── ChoiceGroup ─────────────── */
type Choice = { label: string; detail?: string | null; value?: string | null };
export function ChoiceGroup({ props }: Ctx<{ title: string; mode?: "single" | "multiple" | null; layout?: "list" | "cards" | "chips" | null; options: Choice[]; max?: number | null; selected?: string[] | null }>) {
  const multi = props.mode === "multiple";
  const opts = uniqueBy(list(props.options).filter((o) => o.label != null).slice(0, 40).map((o) => ({ ...o, v: String(o.value ?? o.label) })), (o) => o.v);
  const [sel, setSel] = useState<string[]>(() => { const s = list(props.selected).map(String).filter((v) => opts.some((o) => o.v === v)); return multi ? s : s.slice(0, 1); });
  const name = useId();
  const max = multi && props.max != null && num(props.max, 0) > 0 ? Math.floor(num(props.max, 0)) : null;
  const full = max != null && sel.length >= max;
  const pick = (v: string) => setSel((s) => (multi ? (s.includes(v) ? s.filter((x) => x !== v) : full ? s : [...s, v]) : [v]));
  return (
    <fieldset className="k-choice" data-layout={props.layout ?? "list"}>
      <legend>{props.title}{max != null ? <span className="k-choice-count num">{tr("{n} / {max}", { n: sel.length, max })}</span> : null}</legend>
      {opts.length ? (
        <div className="k-choice-opts">
          {opts.map((o) => {
            const on = sel.includes(o.v), off = multi && full && !on;
            return (
              <label key={o.v} className="k-choice-opt" data-on={on || undefined} data-off={off || undefined}>
                <input type={multi ? "checkbox" : "radio"} name={name} checked={on} disabled={off} onChange={() => pick(o.v)} />
                <span className="k-choice-text"><b>{txt(o.label)}</b>{o.detail ? <small>{o.detail}</small> : null}</span>
              </label>
            );
          })}
        </div>
      ) : <Empty text={tr("没有可选的项")} next={null} />}
      {max != null ? <p className="k-choice-hint" role="status">{full ? tr("已选满 {max} 项，要换先取消一项", { max }) : tr("最多选 {max} 项", { max })}</p> : null}
    </fieldset>
  );
}

/* ─────────────── RangeSlider ─────────────── */
export function RangeSlider({ props }: Ctx<{ label: string; min?: number | null; max?: number | null; step?: number | null; value?: number | null; range?: number[] | null; unit?: string | null; bins?: number[] | null }>) {
  let lo = num(props.min, 0), hi = num(props.max, 100);
  if (hi <= lo) hi = lo + 100;
  const step = num(props.step, 1) > 0 ? num(props.step, 1) : 1;
  const dual = Array.isArray(props.range) && props.range.length >= 2;
  const [a, setA] = useState(() => clamp(num(dual ? props.range![0] : props.value, lo), lo, hi));
  const [b, setB] = useState(() => clamp(num(dual ? props.range![1] : hi, hi), lo, hi));
  const from = dual ? Math.min(a, b) : lo, to = dual ? Math.max(a, b) : a;
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  const unit = props.unit ?? "";
  const show = (v: number) => `${Number.isInteger(v) ? v.toLocaleString() : v.toFixed(2)}${unit}`;
  const bins = list(props.bins).map((x) => Math.max(0, num(x, 0))).slice(0, 60), top = Math.max(1, ...bins);
  const id = useId();
  return (
    <div className="k-range">
      <div className="k-range-head"><span id={`${id}-l`}>{props.label}</span><output className="num" htmlFor={`${id}-a`}>{dual ? `${show(from)} – ${show(to)}` : show(a)}</output></div>
      {bins.length ? <div className="k-range-bins" aria-hidden>{bins.map((v, i) => { const x = lo + ((i + 0.5) / bins.length) * (hi - lo); return <i key={i} data-in={x >= from && x <= to || undefined} style={{ height: `${Math.max(4, (v / top) * 100)}%` }} />; })}</div> : null}
      <div className="k-range-track" style={{ "--from": `${pct(from)}%`, "--to": `${pct(to)}%` } as never}>
        <input id={`${id}-a`} type="range" min={lo} max={hi} step={step} value={a} onChange={(e) => setA(Number(e.target.value))} aria-labelledby={`${id}-l`} aria-label={dual ? tr("{label}：最小", { label: props.label }) : undefined} aria-valuetext={show(a)} />
        {dual ? <input type="range" min={lo} max={hi} step={step} value={b} onChange={(e) => setB(Number(e.target.value))} aria-label={tr("{label}：最大", { label: props.label })} aria-valuetext={show(b)} /> : null}
      </div>
      <div className="k-range-ends num" aria-hidden><span>{show(lo)}</span><span>{show(hi)}</span></div>
    </div>
  );
}

/* ─────────────── Quantity ─────────────── */
export function Quantity({ props }: Ctx<{ label: string; value?: number | null; min?: number | null; max?: number | null; step?: number | null; unit?: string | null }>) {
  const lo = num(props.min, 0), hi = Math.max(lo, num(props.max, 99)), step = num(props.step, 1) > 0 ? num(props.step, 1) : 1;
  const [v, setV] = useState(() => clamp(num(props.value, lo), lo, hi));
  const [raw, setRaw] = useState<string | null>(null);
  const id = useId();
  const set = (n: number) => { setV(clamp(Math.round(n / step) * step, lo, hi)); setRaw(null); };
  return (
    <div className="k-qty">
      <label htmlFor={id}>{props.label}</label>
      <div className="k-qty-box">
        <button className="k-iconbtn" aria-label={tr("减少{label}", { label: props.label })} disabled={v <= lo} onClick={() => set(v - step)}><Icon name="remove" /></button>
        <input id={id} className="num" inputMode="decimal" role="spinbutton" aria-valuemin={lo} aria-valuemax={hi} aria-valuenow={v} value={raw ?? String(v)}
          onChange={(e) => setRaw(e.target.value)} onBlur={() => { const n = Number(raw); if (raw != null && raw.trim() !== "" && Number.isFinite(n)) set(n); else setRaw(null); }}
          onKeyDown={(e) => { if (e.key === "ArrowUp") { e.preventDefault(); set(v + step); } else if (e.key === "ArrowDown") { e.preventDefault(); set(v - step); } else if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        {props.unit ? <span className="k-qty-unit">{props.unit}</span> : null}
        <button className="k-iconbtn" aria-label={tr("增加{label}", { label: props.label })} disabled={v >= hi} onClick={() => set(v + step)}><Icon name="add" /></button>
      </div>
      <span className="k-qty-hint num">{tr("{min} – {max}", { min: lo, max: hi })}</span>
    </div>
  );
}

/* ─────────────── SearchBox ─────────────── */
type Opt = { label: string; detail?: string | null; group?: string | null };
const mark = (text: string, q: string): ReactNode => { const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1; return i < 0 ? text : <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>; };
export function SearchBox({ props }: Ctx<{ label: string; placeholder?: string | null; options: Opt[]; recent?: string[] | null }>) {
  const opts = useMemo(() => uniqueBy(list(props.options).filter((o) => o.label != null).slice(0, 500).map((o) => ({ ...o, label: String(o.label) })), (o) => o.label), [props.options]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const [picked, setPicked] = useState<string | null>(null);
  const id = useId();
  const query = q.trim();
  const hits = useMemo(() => (query ? opts.filter((o) => (o.label + " " + (o.detail ?? "")).toLowerCase().includes(query.toLowerCase())) : list(props.recent).map((r) => ({ label: String(r), detail: tr("最近搜索"), group: null } as Opt))).slice(0, 8), [query, opts, props.recent]);
  const choose = (o: Opt) => { setPicked(o.label); setQ(o.label); setOpen(false); setAt(-1); };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setAt((i) => (hits.length ? (i + 1) % hits.length : -1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => (hits.length ? (i - 1 + hits.length) % hits.length : -1)); }
    else if (e.key === "Enter" && open && hits[at]) { e.preventDefault(); choose(hits[at]); }
    else if (e.key === "Escape") { if (open) { e.stopPropagation(); setOpen(false); } else setQ(""); }
  };
  return (
    <div className="k-sbox" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <label htmlFor={id}>{props.label}</label>
      <div className="k-sbox-box">
        <Icon name="search" />
        <input id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={open && at >= 0 ? `${id}-o${at}` : undefined} autoComplete="off" spellCheck={false}
          value={q} placeholder={props.placeholder ?? ""} onChange={(e) => { setQ(e.target.value); setOpen(true); setAt(-1); setPicked(null); }} onFocus={() => setOpen(true)} onKeyDown={key} />
        {q ? <button className="k-iconbtn" aria-label={tr("清空")} onClick={() => { setQ(""); setPicked(null); document.getElementById(id)?.focus(); }}><Icon name="close" /></button> : null}
      </div>
      <ul id={`${id}-l`} className="k-sbox-list k-float" role="listbox" aria-label={props.label} hidden={!open || (!hits.length && !query)}>
        {hits.map((o, i) => (
          <li key={`${o.label}-${i}`} id={`${id}-o${i}`} role="option" aria-selected={i === at} onPointerDown={(e) => { e.preventDefault(); choose(o); }} onPointerEnter={() => setAt(i)}>
            <span>{mark(o.label, query)}</span>{o.detail ? <small>{o.detail}</small> : null}
          </li>
        ))}
        {!hits.length && query ? <li className="k-sbox-none" role="option" aria-selected={false} aria-disabled>{tr("没有找到“{q}”。试试更短的词，或换一个说法", { q: query.slice(0, 40) })}</li> : null}
      </ul>
      <span className="k-sr" role="status">{open && query ? tr("{n} 个结果", { n: hits.length }) : picked ? tr("已选：{label}", { label: picked }) : ""}</span>
    </div>
  );
}

/* ─────────────── Pagination ─────────────── */
export function Pagination({ props }: Ctx<{ total: number; pageSize?: number | null; page?: number | null; sizes?: number[] | null; noun?: string | null }>) {
  const total = Math.max(0, Math.floor(num(props.total, 0)));
  const sizes = [...new Set(list(props.sizes).map((x) => Math.floor(num(x, 0))).filter((x) => x > 0 && x <= 500))].slice(0, 5);
  const [size, setSize] = useState(() => { const s = Math.floor(num(props.pageSize, sizes[0] ?? 20)); return s > 0 ? s : 20; });
  const pages = Math.max(1, Math.ceil(total / size));
  const [page, setPage] = useState(() => clamp(Math.floor(num(props.page, 1)), 1, pages));
  const [jump, setJump] = useState("");
  const cur = clamp(page, 1, pages);
  const noun = props.noun ?? tr("条");
  const id = useId();
  if (!total) return <nav className="k-pages" aria-label={tr("分页")}><span className="k-pages-info">{tr("没有数据")}</span></nav>;
  const around = [...new Set([1, cur - 1, cur, cur + 1, pages])].filter((x) => x >= 1 && x <= pages).sort((x, y) => x - y);
  const go = (n: number) => setPage(clamp(n, 1, pages));
  return (
    <nav className="k-pages" aria-label={tr("分页")}>
      <span className="k-pages-info num" role="status">{tr("第 {a}–{b}，共 {n} {noun}", { a: ((cur - 1) * size + 1).toLocaleString(), b: Math.min(total, cur * size).toLocaleString(), n: total.toLocaleString(), noun })}</span>
      <ul className="k-pages-pages">
        <li><button className="k-iconbtn" aria-label={tr("上一页")} disabled={cur <= 1} onClick={() => go(cur - 1)}><Icon name="prev" /></button></li>
        {around.map((n, i) => (
          <li key={n}>{i > 0 && n - around[i - 1] > 1 ? <span className="k-pages-gap" aria-hidden>…</span> : null}<button className="k-pages-n num" aria-current={n === cur ? "page" : undefined} aria-label={tr("第 {n} 页", { n })} onClick={() => go(n)}>{n.toLocaleString()}</button></li>
        ))}
        <li><button className="k-iconbtn" aria-label={tr("下一页")} disabled={cur >= pages} onClick={() => go(cur + 1)}><Icon name="next" /></button></li>
      </ul>
      {sizes.length > 1 ? (
        <label className="k-pages-size"><span>{tr("每页")}</span><select value={size} onChange={(e) => { const s = Number(e.target.value); setPage(Math.floor(((cur - 1) * size) / s) + 1); setSize(s); }}>{sizes.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
      ) : null}
      {pages > 10 ? (
        <form className="k-pages-jump" onSubmit={(e) => { e.preventDefault(); const n = Number(jump); if (Number.isFinite(n) && jump.trim()) go(Math.floor(n)); setJump(""); }}>
          <label htmlFor={id}>{tr("跳到")}</label><input id={id} className="num" inputMode="numeric" value={jump} onChange={(e) => setJump(e.target.value.replace(/[^\d]/g, "").slice(0, 9))} /><button className="k-btn">{tr("前往")}</button>
        </form>
      ) : null}
    </nav>
  );
}

/* ─────────────── ProgressBar ─────────────── */
export function ProgressBar({ props }: Ctx<{ label: string; value?: number | null; status?: "running" | "done" | "failed" | null; detail?: string | null; retry?: string | null }>) {
  const [again, setAgain] = useState(false);
  const status = again ? "running" : props.status ?? (num(props.value, -1) >= 100 ? "done" : "running");
  const known = !again && props.value != null && Number.isFinite(props.value);
  const v = known ? clamp(Math.round(props.value as number), 0, 100) : null;
  return (
    <div className="k-pbar" data-status={status}>
      <div className="k-pbar-head">
        <span className="k-pbar-label">{status === "done" ? <Icon name="done" /> : status === "failed" ? <Icon name="warning" /> : null}{props.label}</span>
        <span className="k-pbar-val num">{status === "done" ? tr("完成") : status === "failed" ? tr("没有完成") : v != null ? `${v}%` : tr("进行中")}</span>
      </div>
      <div className="k-pbar-track" role="progressbar" aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={status === "done" ? 100 : v ?? undefined} aria-valuetext={status === "failed" ? tr("没有完成") : undefined}>
        <i data-loop={status === "running" && v == null || undefined} style={{ transform: `scaleX(${status === "done" ? 1 : v != null ? v / 100 : 0.3})` }} />
      </div>
      {props.detail || status === "failed" ? (
        <p className="k-pbar-detail" role={status === "failed" ? "alert" : undefined}>
          {again ? tr("正在重试") : props.detail ?? ""}
          {status === "failed" ? <button className="k-btn" onClick={() => setAgain(true)}><Icon name="refresh" />{props.retry ?? tr("重试")}</button> : null}
        </p>
      ) : null}
    </div>
  );
}

/* ─────────────── CodeInput ─────────────── */
export function CodeInput({ props }: Ctx<{ label: string; length?: number | null; hint?: string | null; expect?: string | null; resend?: number | null }>) {
  const n = clamp(Math.floor(num(props.length, 6)), 4, 8);
  const [d, setD] = useState<string[]>(() => Array(n).fill(""));
  const [state, setState] = useState<"idle" | "ok" | "bad">("idle");
  const [wait, setWait] = useState(() => Math.max(0, Math.floor(num(props.resend, 0))));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const id = useId();
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const check = (next: string[]) => {
    if (next.some((x) => !x)) return setState("idle");
    const code = next.join("");
    if (props.expect && code !== String(props.expect)) { setState("bad"); setTimeout(() => { setD(Array(n).fill("")); refs.current[0]?.focus(); }, 500); } else setState("ok");
  };
  const put = (i: number, text: string) => {
    const digits = text.replace(/\D/g, "").split("");
    if (!digits.length) return;
    const next = [...d]; digits.slice(0, n - i).forEach((c, k) => (next[i + k] = c));
    setD(next); setState("idle"); refs.current[Math.min(n - 1, i + digits.length)]?.focus(); check(next);
  };
  const key = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") { e.preventDefault(); const next = [...d]; if (next[i]) next[i] = ""; else if (i > 0) { next[i - 1] = ""; refs.current[i - 1]?.focus(); } setD(next); setState("idle"); }
    else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < n - 1) refs.current[i + 1]?.focus();
  };
  return (
    <div className="k-code" data-state={state}>
      <span id={`${id}-l`} className="k-code-label">{props.label}</span>
      <div className="k-code-boxes" role="group" aria-labelledby={`${id}-l`} aria-describedby={`${id}-s`}>
        {d.map((c, i) => (
          <input key={i} ref={(el) => { refs.current[i] = el; }} className="num" inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={n} value={c} disabled={state === "ok"}
            aria-label={tr("第 {i} 位，共 {n} 位", { i: i + 1, n })} aria-invalid={state === "bad" || undefined}
            onChange={(e) => put(i, e.target.value)} onKeyDown={(e) => key(i, e)} onFocus={(e) => e.target.select()} onPaste={(e) => { e.preventDefault(); put(i, e.clipboardData.getData("text")); }} />
        ))}
      </div>
      <p id={`${id}-s`} className="k-code-status" role="status">
        {state === "ok" ? <><Icon name="done" />{tr("验证通过")}</> : state === "bad" ? tr("验证码不对，请重新输入") : props.hint ?? tr("可以直接粘贴整串验证码")}
      </p>
      {props.resend != null ? <button className="k-code-resend" disabled={wait > 0 || state === "ok"} onClick={() => setWait(Math.max(1, Math.floor(num(props.resend, 30))))}>{wait > 0 ? tr("{n} 秒后可以重新发送", { n: wait }) : tr("重新发送验证码")}</button> : null}
    </div>
  );
}

/* ─────────────── TagInput ─────────────── */
export function TagInput({ props }: Ctx<{ label: string; tags?: string[] | null; suggestions?: string[] | null; max?: number | null; placeholder?: string | null }>) {
  const norm = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const [tags, setTags] = useState<string[]>(() => uniqueBy(list(props.tags).map(norm).filter(Boolean), (t) => t.toLowerCase()).slice(0, 50));
  const [v, setV] = useState("");
  const [say, setSay] = useState("");
  const id = useId();
  const max = props.max != null && num(props.max, 0) > 0 ? Math.floor(num(props.max, 0)) : null;
  const full = max != null && tags.length >= max;
  const has = (t: string) => tags.some((x) => x.toLowerCase() === t.toLowerCase());
  const add = (raw: string) => {
    const t = norm(raw);
    if (!t) return;
    if (has(t)) { setSay(tr("“{t}”已经有了", { t })); setV(""); return; }
    if (full) { setSay(tr("最多 {max} 个标签", { max: max! })); return; }
    setTags((x) => [...x, t]); setV(""); setSay(tr("加上了“{t}”", { t }));
  };
  const remove = (t: string) => { setTags((x) => x.filter((y) => y !== t)); setSay(tr("去掉了“{t}”", { t })); document.getElementById(id)?.focus(); };
  const sug = uniqueBy(list(props.suggestions).map(norm).filter((s) => s && !has(s)), (s) => s.toLowerCase()).slice(0, 8);
  return (
    <div className="k-tags">
      <label htmlFor={id}>{props.label}{max != null ? <span className="k-tags-count num">{tr("{n} / {max}", { n: tags.length, max })}</span> : null}</label>
      <div className="k-tags-box">
        {tags.map((t) => <span key={t} className="k-tag">{t}<button aria-label={tr("去掉“{t}”", { t })} onClick={() => remove(t)}><Icon name="close" size={12} /></button></span>)}
        <input id={id} value={v} placeholder={tags.length ? "" : props.placeholder ?? tr("输入后按回车")} aria-describedby={`${id}-s`}
          onChange={(e) => { const x = e.target.value; if (/[,，、]$/.test(x)) add(x.slice(0, -1)); else setV(x); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(v); } else if (e.key === "Backspace" && !v && tags.length) remove(tags.at(-1)!); }} onBlur={() => v.trim() && add(v)} />
      </div>
      {sug.length ? <div className="k-tags-sug"><span>{tr("建议")}</span>{sug.map((s) => <button key={s} className="k-tag-add" disabled={full} onClick={() => add(s)}><Icon name="add" size={12} />{s}</button>)}</div> : null}
      <span id={`${id}-s`} className="k-sr" role="status">{say}</span>
    </div>
  );
}

/* ─────────────── Rating ─────────────── */
export function Rating({ props }: Ctx<{ title: string; counts?: number[] | null; input?: boolean | null; noun?: string | null }>) {
  const counts = [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.floor(num(list(props.counts)[i], 0))));   // index 0 = one star
  const [mine, setMine] = useState(0);
  const [hover, setHover] = useState(0);
  const name = useId();
  const withMine = counts.map((c, i) => c + (mine === i + 1 ? 1 : 0));
  const total = withMine.reduce((a, b) => a + b, 0), avg = total ? withMine.reduce((a, c, i) => a + c * (i + 1), 0) / total : 0;
  const noun = props.noun ?? tr("条评价");
  const stars = (n: number) => [1, 2, 3, 4, 5].map((i) => <i key={i} data-on={i <= Math.round(n) || undefined} aria-hidden><Icon name="star" size={14} /></i>);
  return (
    <Frame title={props.title} meta={tr("{n} {noun}", { n: total.toLocaleString(), noun })} needsScript={!total && !!props.input}>
      {total || props.input ? (
        <div className="k-rating">
          <div className="k-rating-avg"><b className="num">{total ? avg.toFixed(1) : "—"}</b><span className="k-stars" role="img" aria-label={total ? tr("平均 {avg} 星，满分 5 星", { avg: avg.toFixed(1) }) : tr("还没有评分")}>{stars(avg)}</span></div>
          <ul className="k-rating-bars">
            {[5, 4, 3, 2, 1].map((s) => (
              <li key={s}><span className="num">{tr("{s} 星", { s })}</span><span className="k-rating-bar" aria-hidden><i style={{ transform: `scaleX(${total ? withMine[s - 1] / total : 0})` }} /></span><span className="num">{withMine[s - 1].toLocaleString()}</span></li>
            ))}
          </ul>
          {props.input ? (
            <fieldset className="k-rating-in" data-export-skip="script" onPointerLeave={() => setHover(0)}>
              <legend>{mine ? tr("你的评分：{n} 星", { n: mine }) : tr("给个评分")}</legend>
              {[1, 2, 3, 4, 5].map((i) => (
                <label key={i} data-on={i <= (hover || mine) || undefined} onPointerEnter={() => setHover(i)}><input type="radio" name={name} checked={mine === i} onChange={() => setMine(i)} /><span className="k-sr">{tr("{s} 星", { s: i })}</span><Icon name="star" size={20} /></label>
              ))}
              {mine ? <button className="k-rating-clear" onClick={() => setMine(0)}>{tr("撤销")}</button> : null}
            </fieldset>
          ) : null}
        </div>
      ) : <Empty text={tr("还没有评分")} next={null} />}
    </Frame>
  );
}
