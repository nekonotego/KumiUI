/**
 * Third batch (docs/组件覆盖对照.md, "还没有做的" list):
 *   CohortGrid     retention by cohort: who came back in week 1, 2, 3…, tinted no further than the ink reads on
 *   Masonry        cards of uneven height in columns, read in source order
 *   MentionInput   a message box: "@" suggests people, a counter says how much room is left
 *   PasswordField  show / hide, the rules it must meet ticked off as they are met (no made-up "strength" score)
 *   Tour           a short walkthrough, one step at a time, that can be skipped and does not block the page
 *   UnsavedBar     fields with a bar that appears when something changed: how many, discard, save
 */
import { useId, useMemo, useRef, useState } from "react";
import { Empty, Frame } from "./shared";
import { Icon } from "./icons";
import { fmt, txt, uniqueBy } from "../lib/data";
import { toast, ToastRegion } from "./controls2";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const list = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v.filter((x) => x != null) : []);

/* ─────────────── CohortGrid ─────────────── */
type Cohort = { label: string; size?: number | null; values: (number | null)[] };
export function CohortGrid({ props }: Ctx<{ title: string; cohorts: Cohort[]; period?: string | null; note?: string | null }>) {
  const rows = list(props.cohorts).filter((c) => c.label != null).slice(0, 60);
  const cols = Math.min(Math.max(0, ...rows.map((r) => list(r.values as number[]).length), 0), 24);
  const period = props.period ?? tr("周");
  // a share is 0–1; anything else is shown as "—" rather than as a wrong percentage
  const share = (v: unknown) => { const n = num(v); return n === null || n < 0 || n > 1 ? null : n; };
  return (
    <Frame title={props.title} meta={tr("单位 %")} flush>
      {rows.length && cols ? (
        <div className="k-scroll" tabIndex={0} role="region" aria-label={tr("{title}（可横向滚动）", { title: props.title || tr("留存") })}>
          <table className="k-table k-grid">
            <thead><tr><th>{tr("开始于")}</th><th>{tr("人数")}</th>{Array.from({ length: cols }, (_, i) => <th key={i}>{tr("第 {n} {period}", { n: i, period })}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={`${r.label}-${ri}`}>
                  <td>{txt(r.label)}</td>
                  <td className="cell num">{fmt(num(r.size), "integer")}</td>
                  {Array.from({ length: cols }, (_, i) => { const v = share((r.values ?? [])[i]); return (
                    <td key={i} className="cell num" style={v === null ? undefined : { background: `color-mix(in srgb, var(--pos) calc(var(--heat-max, 28%) * ${v.toFixed(3)} + 4%), transparent)` }}>{v === null ? "" : (v * 100).toFixed(0)}</td>
                  ); })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <Empty text={tr("还没有留存数据")} next={tr("至少要有一批用户和一个之后的周期")} />}
      {props.note ? <p className="k-note">{props.note}</p> : null}
    </Frame>
  );
}

/* ─────────────── Masonry ─────────────── */
const okSrc = (s: unknown): string | null => (typeof s === "string" && /^(https?:\/\/|\/|\.\/|data:image\/)/i.test(s.trim()) ? s.trim() : null);
export function Masonry({ props }: Ctx<{ title?: string | null; items: { title: string; text?: string | null; image?: string | null; alt?: string | null; meta?: string | null }[]; columns?: number | null }>) {
  const items = list(props.items).filter((x) => x.title != null).slice(0, 60);
  const cols = Math.min(Math.max(Math.round(num(props.columns) ?? 3), 2), 4);
  return (
    <Frame title={props.title}>
      {items.length ? (
        <ul className="k-masonry" data-cols={cols}>
          {items.map((it, i) => { const src = okSrc(it.image); return (
            <li key={`${it.title}-${i}`} className="k-masonry-item">
              {src ? <img src={src} alt={it.alt ?? ""} loading="lazy" /> : null}
              <b>{txt(it.title)}</b>
              {it.text ? <p>{it.text}</p> : null}
              {it.meta ? <small>{it.meta}</small> : null}
            </li>
          ); })}
        </ul>
      ) : <Empty text={tr("还没有内容")} next={null} />}
    </Frame>
  );
}

/* ─────────────── MentionInput ─────────────── */
type Person = { name: string; detail?: string | null };
export function MentionInput({ props }: Ctx<{ label: string; placeholder?: string | null; people: Person[]; max?: number | null; send?: string | null }>) {
  const people = uniqueBy(list(props.people).filter((p) => p.name != null && String(p.name).trim()).slice(0, 200), (p) => String(p.name));
  const max = Math.min(Math.max(Math.round(num(props.max) ?? 280), 20), 5000);
  const [text, setText] = useState("");
  const [at, setAt] = useState<{ from: number; q: string } | null>(null);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const hits = at ? people.filter((p) => String(p.name).toLowerCase().includes(at.q.toLowerCase())).slice(0, 6) : [];
  const left = max - [...text].length;
  const read = (value: string, caret: number) => {
    const m = /(?:^|\s)@([^\s@]{0,24})$/.exec(value.slice(0, caret));
    setAt(m ? { from: caret - m[1].length - 1, q: m[1] } : null); setActive(0);
  };
  const pick = (p: Person) => {
    if (!at) return;
    const el = box.current, caret = el?.selectionStart ?? text.length;
    const next = `${text.slice(0, at.from)}@${p.name} ${text.slice(caret)}`;
    setText(next); setAt(null);
    const pos = at.from + String(p.name).length + 2;
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos, pos); });
  };
  const open = !!at && hits.length > 0;
  return (
    <Frame>
      <div className="k-mention">
        <label className="k-field" htmlFor={id}><span>{props.label}</span></label>
        <div className="k-mention-box">
          <textarea id={id} ref={box} rows={3} value={text} placeholder={props.placeholder ?? undefined} role="combobox" aria-expanded={open} aria-controls={`${id}-l`} aria-autocomplete="list"
            aria-activedescendant={open ? `${id}-o${active}` : undefined} aria-describedby={`${id}-c`} aria-invalid={left < 0 || undefined}
            onChange={(e) => { setText(e.target.value); read(e.target.value, e.target.selectionStart ?? e.target.value.length); }}
            onKeyDown={(e) => {
              if (!open) return;
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => (a + 1) % hits.length); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => (a - 1 + hits.length) % hits.length); }
              else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); pick(hits[active]); }
              else if (e.key === "Escape") { e.preventDefault(); setAt(null); }
            }}
            onBlur={() => setTimeout(() => setAt(null), 120)} />
          <ul id={`${id}-l`} className="k-sbox-list k-float" role="listbox" aria-label={tr("可以提到的人")} hidden={!open}>
            {hits.map((p, i) => (
              <li key={String(p.name)} id={`${id}-o${i}`} role="option" aria-selected={i === active} className="k-sbox-opt" data-on={i === active || undefined} onMouseDown={(e) => { e.preventDefault(); pick(p); }}>
                <span>{txt(p.name)}</span>{p.detail ? <small>{p.detail}</small> : null}
              </li>
            ))}
          </ul>
        </div>
        <div className="k-mention-foot">
          <span id={`${id}-c`} className="k-mention-count num" data-over={left < 0 || undefined} aria-live={left <= 20 ? "polite" : "off"}>{left < 0 ? tr("超出 {n} 个字", { n: -left }) : tr("还可以写 {n} 个字", { n: left })}</span>
          <button className="k-btn primary" aria-disabled={!text.trim() || left < 0 || undefined} onClick={() => { if (!text.trim() || left < 0) return; setText(""); setAt(null); toast(tr("已发送"), { tone: "pos" }); }}>{props.send ?? tr("发送")}</button>
        </div>
        <p className="k-hint">{tr("输入 @ 可以提到同事")}</p>
      </div>
      <ToastRegion />
    </Frame>
  );
}

/* ─────────────── PasswordField ─────────────── */
export function PasswordField({ props }: Ctx<{ label: string; minLength?: number | null; hint?: string | null }>) {
  const min = Math.min(Math.max(Math.round(num(props.minLength) ?? 12), 8), 64);
  const [v, setV] = useState("");
  const [show, setShow] = useState(false);
  const id = useId();
  // rules a person can act on; no "strength" score, which would only be a guess
  const rules = [
    { ok: [...v].length >= min, text: tr("至少 {n} 个字符", { n: min }) },
    { ok: /[a-z]/.test(v) && /[A-Z]/.test(v), text: tr("有大写和小写字母") },
    { ok: /\d/.test(v) || /[^A-Za-z0-9]/.test(v), text: tr("有数字或符号") },
    { ok: v.length > 0 && !/^(.)\1+$/.test(v) && !/^(?:0123|1234|2345|3456|4567|5678|6789|abcd|qwer|pass)/i.test(v), text: tr("不是重复字符或常见顺序") },
  ];
  const met = rules.filter((r) => r.ok).length;
  return (
    <Frame>
      <div className="k-pw">
        <label className="k-field" htmlFor={id}><span>{props.label}</span></label>
        <div className="k-pw-row">
          <input id={id} type={show ? "text" : "password"} value={v} onChange={(e) => setV(e.target.value)} autoComplete="new-password" spellCheck={false} aria-describedby={`${id}-r`} />
          <button type="button" className="k-btn" aria-pressed={show} onClick={() => setShow((s) => !s)}>{show ? tr("隐藏") : tr("显示")}</button>
        </div>
        <ul id={`${id}-r`} className="k-pw-rules" aria-label={tr("密码要求，已满足 {a} / {b}", { a: met, b: rules.length })}>
          {rules.map((r, i) => <li key={i} data-ok={r.ok || undefined}><Icon name={r.ok ? "done" : "remove"} size={14} /><span>{r.text}</span><span className="k-sr">{r.ok ? tr("已满足") : tr("还没满足")}</span></li>)}
        </ul>
        {props.hint ? <p className="k-hint">{props.hint}</p> : null}
      </div>
    </Frame>
  );
}

/* ─────────────── Tour ─────────────── */
export function Tour({ props }: Ctx<{ title: string; steps: { title: string; text: string }[]; start?: string | null }>) {
  const steps = list(props.steps).filter((s) => s.title != null).slice(0, 8);
  const [at, setAt] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const close = (finished: boolean) => { setAt(null); setDone(finished); requestAnimationFrame(() => opener.current?.focus()); };
  if (!steps.length) return <Frame title={props.title}><Empty text={tr("还没有引导步骤")} next={null} /></Frame>;
  const s = at === null ? null : steps[at];
  return (
    <Frame title={props.title}>
      <div className="k-tour">
        <button ref={opener} className="k-btn" onClick={() => { setAt(0); setDone(false); }}><Icon name="help" />{props.start ?? (done ? tr("再看一遍") : tr("带我看一遍"))}</button>
        <span className="k-tour-state" role="status">{done ? tr("看完了，共 {n} 步", { n: steps.length }) : at === null ? tr("共 {n} 步，随时可以跳过", { n: steps.length }) : ""}</span>
        {s && at !== null ? (
          <div className="k-tour-card k-float" role="group" aria-label={tr("第 {a} 步，共 {b} 步", { a: at + 1, b: steps.length })} onKeyDown={(e) => { if (e.key === "Escape") close(false); }}>
            <small className="num">{at + 1} / {steps.length}</small>
            <b>{txt(s.title)}</b>
            <p>{txt(s.text, "")}</p>
            <div className="k-tour-actions">
              <button className="k-btn" onClick={() => close(false)}>{tr("跳过")}</button>
              {at > 0 ? <button className="k-btn" onClick={() => setAt(at - 1)}>{tr("上一步")}</button> : null}
              <button className="k-btn primary" autoFocus onClick={() => (at + 1 < steps.length ? setAt(at + 1) : close(true))}>{at + 1 < steps.length ? tr("下一步") : tr("完成")}</button>
            </div>
          </div>
        ) : null}
      </div>
    </Frame>
  );
}

/* ─────────────── UnsavedBar ─────────────── */
type Fld = { label: string; value: string };
export function UnsavedBar({ props }: Ctx<{ title: string; fields: Fld[]; save?: string | null }>) {
  const initial = useMemo(() => uniqueBy(list(props.fields).filter((f) => f.label != null).slice(0, 12), (f) => String(f.label)).map((f) => ({ label: String(f.label), value: f.value == null ? "" : String(f.value) })), [props.fields]);
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const id = useId();
  const changed = draft.filter((d, i) => d.value !== saved[i]?.value).length;
  if (!initial.length) return <Frame title={props.title}><Empty text={tr("还没有可以改的设置")} next={null} /></Frame>;
  return (
    <Frame title={props.title}>
      <form className="k-unsaved" onSubmit={(e) => { e.preventDefault(); if (!changed) return; const before = saved; setSaved(draft); toast(tr("已保存 {n} 项更改", { n: changed }), { tone: "pos", undo: () => { setSaved(before); setDraft(before); } }); }}>
        {draft.map((f, i) => (
          <label className="k-field" key={f.label} htmlFor={`${id}-${i}`}>
            <span>{f.label}{f.value !== saved[i]?.value ? <em className="k-unsaved-mark">{tr("已改")}</em> : null}</span>
            <input id={`${id}-${i}`} value={f.value} onChange={(e) => setDraft((d) => d.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
          </label>
        ))}
        <div className="k-unsaved-bar" data-on={changed > 0 || undefined} role="status">
          <span>{changed ? tr("有 {n} 项还没保存", { n: changed }) : tr("都已保存")}</span>
          <span className="k-unsaved-actions">
            <button type="button" className="k-btn" aria-disabled={!changed || undefined} onClick={() => changed && setDraft(saved)}>{tr("放弃更改")}</button>
            <button type="submit" className="k-btn primary" aria-disabled={!changed || undefined}>{props.save ?? tr("保存")}</button>
          </span>
        </div>
      </form>
      <ToastRegion />
    </Frame>
  );
}
