/**
 * Components added after the component attack (docs/组件敌性分析.md):
 *   Form          an inline form that actually tells people what went wrong (the "interaction layer" AI builders skip)
 *   Breadcrumb    where am I, for tool pages deeper than one level
 *   CompareTable  options × features, a real table that stays readable on a phone
 */
import { useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useBoundProp } from "@json-render/react";
import { Empty, Frame } from "./shared";
import { isDateLike, txt } from "../lib/data";
import { Icon } from "./icons";
import { authHeaders } from "../lib/api";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };

/* ─────────────── Form ─────────────── */
type Field = {
  label: string; name?: string | null; kind?: "text" | "email" | "number" | "textarea" | "select" | "radio" | "checkbox" | "date" | "tel" | "password" | null;
  required?: boolean | null; hint?: string | null; options?: string[] | null; min?: number | null; max?: number | null; placeholder?: string | null;
  /** the name of a date field this date has to be later than (leaving after arriving) */
  after?: string | null;
};
/* which control a field gets is decided here, by its kind and what is in it, not by whoever wrote the page:
   under five options are laid out, five and more are a list to open; a day of birth is three lists, since nobody
   wants to page a calendar back to 1984 */
const FEW = 5;
const flat = (f: Field) => f.kind === "radio" || f.kind === "select" && !!f.options?.length && f.options.length < FEW;
const isBirth = (f: Field) => f.kind === "date" && /出生|生日|誕生日|生年月日|birth|nacimiento/i.test(f.label);
const realDay = (v: string) => { const [y, m, d] = v.split("-").map(Number), t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };
/** what the field asks for, said before anything is typed */
const asks = (f: Field) => f.hint ?? (f.kind === "password" && f.min ? tr("至少 {min} 位", { min: f.min }) : f.kind === "number" && f.min != null && f.max != null ? tr("{min} 到 {max}", { min: f.min, max: f.max }) : null);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function problem(f: Field, v: string, before?: { label: string; value: string }): string | null {
  const k = f.kind ?? "text";
  if (f.required && (k === "checkbox" ? v !== "on" : !v.trim())) return k === "checkbox" ? tr("请勾选「{label}」", { label: f.label }) : k === "select" || k === "radio" ? tr("请选择{label}", { label: f.label }) : tr("请填写{label}", { label: f.label });
  if (!v.trim()) return null;
  if (k === "email" && !EMAIL.test(v.trim())) return tr("邮箱格式不对，例如 name@example.com");
  if (k === "number") {
    const n = Number(v);
    if (!Number.isFinite(n)) return tr("{label}要填数字", { label: f.label });
    if (f.min != null && n < f.min) return tr("{label}不能小于 {min}", { label: f.label, min: f.min });
    if (f.max != null && n > f.max) return tr("{label}不能大于 {max}", { label: f.label, max: f.max });
  }
  if (isBirth(f)) { if (!/^\d+-\d+-\d+$/.test(v)) return tr("年、月、日都要选"); if (!realDay(v)) return tr("没有这一天，再看一下日期"); }
  if (before?.value && k === "date" && v <= before.value) return tr("{label}要晚于{other}", { label: f.label, other: before.label });
  if (k === "tel" && !/^[+\d][\d\s-]{5,}$/.test(v.trim())) return tr("电话号码只能有数字、空格、加号和短横线");
  if (k === "password" && f.min && v.length < f.min) return tr("{label}至少要 {min} 位", { label: f.label, min: f.min });
  return null;
}

export function Form({ props }: Ctx<{ title: string; description?: string | null; fields: Field[]; submit?: string | null; success?: string | null; action?: string | null }>) {
  const uid = useId();
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "busy" | "done" | "fail">("idle");
  const [failMsg, setFailMsg] = useState("");
  const [sent, setSent] = useState(false); // the list of what is wrong belongs to an attempt to send
  const key = (f: Field, i: number) => f.name || `${f.label}-${i}`;
  // three lists are three fields to whoever receives the form, and an inbox takes twelve: past that it stays one date box
  const birth = (f: Field) => isBirth(f) && props.fields.length + 2 * props.fields.filter(isBirth).length <= 12;
  const valueOf = (fd: FormData, f: Field, i: number) => {
    const at = (x: string) => String(fd.get(`${key(f, i)}${x}`) ?? "");
    if (!birth(f)) return at("");
    const p = [at("-y"), at("-m"), at("-d")]; return p.some(Boolean) ? p.map((x) => (x ? x.padStart(2, "0") : "")).join("-") : "";
  };
  const wrong = (fd: FormData, f: Field, i: number) => {
    const j = f.after ? props.fields.findIndex((x) => x.name === f.after) : -1;
    return problem(f, valueOf(fd, f, i), j >= 0 ? { label: props.fields[j].label, value: valueOf(fd, props.fields[j], j) } : undefined);
  };
  // told at once: a field is looked at when the person leaves it (an empty one is not scolded for being passed by), and
  // one that was wrong is looked at again with every change, so the message goes the moment it is right
  const pressing = useRef(false); // on the way to a button: a message put in now would push the button from under the press, and sending looks at everything anyway
  const look = (el: EventTarget & Element, leaving: boolean, to?: EventTarget | null) => {
    const name = el.getAttribute("name"), i = props.fields.findIndex((f, n) => name === key(f, n) || birth(f) && !!name?.startsWith(`${key(f, n)}-`));
    if (i < 0 || !form.current || leaving && pressing.current || leaving && to instanceof Node && el.closest("fieldset")?.contains(to)) return;
    const fd = new FormData(form.current);
    setErrors((was) => {
      const now = { ...was };
      props.fields.forEach((f, n) => {
        if (n !== i && !(f.after && f.after === props.fields[i].name)) return;
        const k = key(f, n); if (!was[k] && !(leaving && valueOf(fd, f, n).trim())) return;
        const p = wrong(fd, f, n); if (p) now[k] = p; else delete now[k];
      });
      return now;
    });
  };
  // the fewer kind carries the mark: when most have to be filled in, only the ones that may be left empty say so
  const must = props.fields.filter((f) => f.required).length, markOptional = must > props.fields.length - must;

  const check = (fd: FormData) => {
    const e: Record<string, string> = {};
    props.fields.forEach((f, i) => { const p = wrong(fd, f, i); if (p) e[key(f, i)] = p; });
    return e;
  };
  const onSubmit = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    const e = check(fd);
    setErrors(e); setSent(true);
    if (Object.keys(e).length) {
      // move focus to the summary so screen readers hear what to fix; each item links to its field
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    if (!props.action) return setState("done");
    setState("busy");
    try {
      const values = Object.fromEntries(props.fields.map((f, i) => [f.name || f.label, valueOf(fd, f, i)]));
      const r = await fetch(`./api/forms/${props.action}`, { method: "POST", headers: authHeaders(), body: JSON.stringify(values) });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as any).error ?? tr("服务器返回 {status}", { status: r.status }));
      setState("done");
    } catch (x) {
      setFailMsg((x as Error).message); setState("fail");
    }
  };
  const list = Object.entries(errors);
  return (
    <Frame title={props.title}>
      {props.description ? <p className="k-form-desc">{props.description}</p> : null}
      {state === "done" ? (
        <div className="k-form-done" role="status">
          <b>{props.success ?? tr("已经收到")}</b>
          <button className="k-btn" onClick={() => { setState("idle"); setErrors({}); setSent(false); form.current?.reset(); }}>{tr("再填一份")}</button>
        </div>
      ) : (
        <form ref={form} className="k-form" noValidate onSubmit={onSubmit} onPointerDown={(e) => { pressing.current = !!(e.target as Element).closest("button"); }} onKeyDown={() => { pressing.current = false; }} onBlur={(e) => look(e.target, true, e.relatedTarget)} onChange={(e) => look(e.target as unknown as Element, false)}>
          {sent && list.length ? (
            <div ref={summary} className="k-form-sum" role="alert" tabIndex={-1}>
              <b>{tr("有 {n} 处要改：", { n: list.length })}</b>
              <ul>{list.map(([k, m]) => <li key={k}><a href={`#${uid}-${k}`} onClick={(e) => { e.preventDefault(); document.getElementById(`${uid}-${k}`)?.focus(); }}>{m}</a></li>)}</ul>
            </div>
          ) : null}
          {props.fields.map((f, i) => {
            const k = key(f, i), id = `${uid}-${k}`, err = errors[k], said = asks(f), hint = said ? `${id}-hint` : undefined, errId = err ? `${id}-err` : undefined;
            const desc = [hint, errId].filter(Boolean).join(" ") || undefined;
            const common = { id, name: k, "aria-invalid": err ? true : undefined, "aria-describedby": desc, "aria-required": f.required || undefined } as const;
            const kind = f.kind ?? "text";
            const label = <>{f.label}{f.required !== true && markOptional ? <span className="k-form-req"> {tr("（选填）")}</span> : f.required && !markOptional ? <span className="k-form-req"> {tr("（必填）")}</span> : null}</>;
            if (birth(f)) return (
              <fieldset key={k} className="k-form-f" aria-invalid={err ? true : undefined} aria-describedby={desc}>
                <legend>{label}</legend>
                <div className="k-form-birth">
                  {([["y", tr("年"), Array.from({ length: 111 }, (_, n) => new Date().getFullYear() - n), "bday-year"], ["m", tr("月"), Array.from({ length: 12 }, (_, n) => n + 1), "bday-month"], ["d", tr("日"), Array.from({ length: 31 }, (_, n) => n + 1), "bday-day"]] as const).map(([part, word, all, fill], n) => (
                    <select key={part} id={n ? undefined : id} name={`${k}-${part}`} aria-label={word} autoComplete={fill} aria-required={f.required || undefined} defaultValue=""><option value="">{word}</option>{all.map((x) => <option key={x}>{x}</option>)}</select>
                  ))}
                </div>
                {hint ? <small id={hint}>{said}</small> : null}
                {err ? <small id={errId} className="k-form-err">{err}</small> : null}
              </fieldset>
            );
            if (flat(f) || kind === "checkbox" && (f.options?.length ?? 0) > 1) {
              return (
                <fieldset key={k} className="k-form-f" aria-invalid={err ? true : undefined} aria-describedby={desc}>
                  <legend>{label}</legend>
                  {(f.options ?? []).map((o, j) => (
                    <label key={`${o}-${j}`} className="k-form-opt"><input type={flat(f) ? "radio" : "checkbox"} name={k} value={o} id={j === 0 ? id : undefined} /> {o}</label>
                  ))}
                  {hint ? <small id={hint}>{said}</small> : null}
                  {err ? <small id={errId} className="k-form-err">{err}</small> : null}
                </fieldset>
              );
            }
            if (kind === "checkbox") {
              return (
                <div key={k} className="k-form-f k-form-check">
                  <label><input type="checkbox" {...common} /> {label}</label>
                  {hint ? <small id={hint}>{said}</small> : null}
                  {err ? <small id={errId} className="k-form-err">{err}</small> : null}
                </div>
              );
            }
            return (
              <div key={k} className="k-form-f">
                <label htmlFor={id}>{label}</label>
                {kind === "textarea" ? <textarea rows={4} placeholder={f.placeholder ?? undefined} {...common} />
                  : kind === "select" ? <select defaultValue="" {...common}><option value="" disabled>{tr("请选择")}</option>{(f.options ?? []).map((o, _i) => <option key={`${o}-${_i}`}>{o}</option>)}</select>
                  : <input type={kind} inputMode={kind === "number" ? "decimal" : undefined} min={f.min ?? undefined} max={f.max ?? undefined} placeholder={f.placeholder ?? undefined}
                      autoComplete={kind === "email" ? "email" : kind === "tel" ? "tel" : kind === "password" ? (f.name === "new-password" ? "new-password" : "current-password") : undefined}
                      minLength={kind === "password" && f.min ? f.min : undefined} {...common} />}
                {hint ? <small id={hint}>{said}</small> : null}
                {err ? <small id={errId} className="k-form-err">{err}</small> : null}
              </div>
            );
          })}
          {state === "fail" ? <p className="k-form-err" role="alert">{tr("没有提交成功：{msg}。填的内容还在，可以再试一次。", { msg: failMsg })}</p> : null}
          <div className="k-form-foot">
            <button className="k-btn primary" disabled={state === "busy"}>{state === "busy" ? tr("正在提交…") : props.submit ?? tr("提交")}</button>
          </div>
        </form>
      )}
    </Frame>
  );
}

/* ─────────────── Breadcrumb ─────────────── */
export function Breadcrumb({ props }: Ctx<{ items: string[] }>) {
  const items = props.items.filter(Boolean);
  return (
    <nav className="k-crumb" aria-label={tr("当前位置")}>
      <ol>
        {items.map((it, i) => (
          <li key={`${it}-${i}`}>{i === items.length - 1 ? <span aria-current="page">{it}</span> : <span>{it}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}

/* ─────────────── CompareTable ─────────────── */
export function CompareTable({ props }: Ctx<{ title: string; options: { name: string; note?: string | null }[]; rows: { feature: string; values: (string | boolean | null)[] }[]; highlight?: number | null }>) {
  const id = useId();
  const cell = (v: string | boolean | null | undefined) => (v === true ? <><span aria-hidden>✓</span><span className="k-sr">{tr("有")}</span></> : v === false || v == null ? <><span aria-hidden>—</span><span className="k-sr">{tr("没有")}</span></> : v);
  if (!(props.options ?? []).length || !(props.rows ?? []).length) return <Frame title={props.title}><Empty text={tr("还没有可以对比的方案")} next={null} /></Frame>;
  return (
    <Frame title={props.title}>
      <div className="k-cmpt-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-cap`}>
        <table className="k-cmpt">
          <caption id={`${id}-cap`} className="k-sr">{props.title}</caption>
          <thead>
            <tr>
              <td />
              {props.options.map((o, i) => (
                <th key={`${o.name}-${i}`} scope="col" data-on={i === props.highlight || undefined}>
                  {o.name}{o.note ? <small>{o.note}</small> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r, _i) => (
              <tr key={`${r.feature}-${_i}`}>
                <th scope="row">{r.feature}</th>
                {props.options.map((o, i) => <td key={`${o.name}-${i}`} data-on={i === props.highlight || undefined}>{cell((r.values ?? [])[i])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Frame>
  );
}

/* ─────────────── Select / Tabs ───────────────
 * Same props as the @json-render/shadcn versions they replace. Those failed the component attack: the Select's
 * label was not tied to its trigger (a button with no name), and the Tabs pointed aria-controls at panels that
 * are never rendered. Native <select> is labelled, works with every screen reader and phone picker.
 */
export function Select({ props, bindings, emit }: { props: { label: string; name?: string | null; options?: string[] | null; placeholder?: string | null; value?: string | null }; bindings?: Record<string, string>; emit?: (e: string) => void }) {
  const id = useId();
  const [bound, setBound] = useBoundProp<string>(props.value ?? undefined, bindings?.value);
  const [local, setLocal] = useState(props.value ?? "");
  const value = bindings?.value ? bound ?? "" : local;
  return (
    <div className="k-form-f">
      <label htmlFor={id}>{props.label}</label>
      <select id={id} name={props.name ?? undefined} value={value} onChange={(e) => { (bindings?.value ? setBound : setLocal)(e.target.value); emit?.("change"); }}>
        <option value="" disabled>{props.placeholder ?? tr("请选择")}</option>
        {(props.options ?? []).map((o, i) => <option key={`${i}-${o}`} value={String(o)}>{String(o)}</option>)}
      </select>
    </div>
  );
}

export function Tabs({ props, bindings, emit, children }: { props: { tabs?: { label: string; value: string }[] | null; defaultValue?: string | null; value?: string | null }; bindings?: Record<string, string>; emit?: (e: string) => void; children?: ReactNode }) {
  const tabs = props.tabs ?? [];
  const [bound, setBound] = useBoundProp<string>(props.value ?? undefined, bindings?.value);
  const [local, setLocal] = useState(props.defaultValue ?? tabs[0]?.value ?? "");
  const value = bindings?.value ? bound ?? tabs[0]?.value ?? "" : local;
  const set = (v: string) => { (bindings?.value ? setBound : setLocal)(v); emit?.("change"); };
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const key = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const n = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (n == null) return;
    e.preventDefault();
    const j = (n + tabs.length) % tabs.length;
    set(tabs[j].value); refs.current[j]?.focus();
  };
  // the content is whatever sibling elements show for this value (visible: {$state…}); the tab list itself is the control
  return (
    <div className="k-tabs2">
      <div role="tablist" className="k-tabs2-list">
        {tabs.map((t, i) => (
          <button key={`${t.value}-${i}`} ref={(el) => { refs.current[i] = el; }} role="tab" aria-selected={t.value === value} tabIndex={t.value === value ? 0 : -1} onClick={() => set(t.value)} onKeyDown={(e) => key(e, i)}>{t.label}</button>
        ))}
      </div>
      {children ? <div role="tabpanel" tabIndex={0} aria-label={tabs.find((t) => t.value === value)?.label}>{children}</div> : null}
    </div>
  );
}

/* ─────────────── Input / Switch ───────────────
 * The borrowed versions used `name` as the element id, so two controls with the same name (common in
 * generated pages) produced duplicate ids and a label pointing at the wrong one. Same props, unique ids.
 */
export function Input({ props, bindings, emit }: { props: { label: string; name?: string | null; type?: "text" | "email" | "password" | "number" | null; placeholder?: string | null; value?: string | null }; bindings?: Record<string, string>; emit?: (e: string) => void }) {
  const id = useId();
  const [bound, setBound] = useBoundProp<string>(props.value ?? undefined, bindings?.value);
  const [local, setLocal] = useState(props.value ?? "");
  const value = bindings?.value ? bound ?? "" : local;
  return (
    <div className="k-form-f">
      <label htmlFor={id}>{props.label}</label>
      <input id={id} name={props.name ?? undefined} type={props.type ?? "text"} placeholder={props.placeholder ?? undefined} value={value}
        autoComplete={props.type === "email" ? "email" : undefined}
        onChange={(e) => (bindings?.value ? setBound : setLocal)(e.target.value)} onFocus={() => emit?.("focus")} onBlur={() => emit?.("blur")}
        onKeyDown={(e) => { if (e.key === "Enter") emit?.("submit"); }} />
    </div>
  );
}

export function Switch({ props, bindings, emit }: { props: { label: string; name?: string | null; checked?: boolean | null }; bindings?: Record<string, string>; emit?: (e: string) => void }) {
  const id = useId();
  const [bound, setBound] = useBoundProp<boolean>(props.checked ?? undefined, bindings?.checked);
  const [local, setLocal] = useState(!!props.checked);
  const on = bindings?.checked ? !!bound : local;
  return (
    <div className="k-switch">
      <button id={id} type="button" role="switch" aria-checked={on} name={props.name ?? undefined}
        onClick={() => { (bindings?.checked ? setBound : setLocal)(!on); emit?.("change"); }}><span aria-hidden /></button>
      <label htmlFor={id}>{props.label}</label>
    </div>
  );
}

/* ─────────────── Alert ───────────────
 * The borrowed Alert hard-coded Tailwind yellow/green/blue fills, so on a dark palette it put light text on a
 * light fill (1.8:1). This one tints the page surface with the status color, so it follows every palette.
 */
export function Alert({ props }: { props: { title: string; message?: string | null; type?: "info" | "success" | "warning" | "error" | null } }) {
  const t = props.type ?? "info";
  return (
    <div className="k-alert" data-type={t} role={t === "error" || t === "warning" ? "alert" : "status"}>
      <b>{props.title}</b>
      {props.message ? <p>{props.message}</p> : null}
    </div>
  );
}

/* ─────────────── BookingSlots ───────────────
 * A customer picks a day, then a free time; taken times are shown but cannot be picked. Days and times are
 * native radio groups (arrow keys, screen-reader "3 of 8" for free), the confirmation is announced and can be undone.
 */
type Day = { label: string; date?: string | null; slots: string[]; taken?: string[] | null };
export function BookingSlots({ props }: Ctx<{ title: string; days: Day[]; duration?: number | null; note?: string | null; confirm?: string | null; contact?: boolean | null }>) {
  const uid = useId();
  const [who, setWho] = useState({ name: "", tel: "" });
  const [errs, setErrs] = useState<{ name?: string; tel?: string }>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const telRef = useRef<HTMLInputElement>(null);
  const days = (props.days ?? []).filter((d) => d && d.label);
  const firstOpen = Math.max(0, days.findIndex((d) => (d.slots ?? []).some((s) => !(d.taken ?? []).includes(s))));
  const [di, setDi] = useState(firstOpen);
  const [slot, setSlot] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const day = days[di];
  const free = (d: Day) => (d.slots ?? []).filter((s) => !(d.taken ?? []).includes(s)).length;
  if (!days.length) return <Frame title={props.title}><Empty text={tr("暂时没有开放预约的日期")} next={tr("之后再来看看，或直接联系店里")} /></Frame>;
  if (done) return (
    <Frame title={props.title}>
      <div className="k-form-done" role="status">
        <b>{tr("已预约：{when}", { when: done })}</b>
        {props.note ? <p className="k-form-desc">{props.note}</p> : null}
        <button className="k-btn" onClick={() => { setDone(null); setSlot(null); }}>{tr("改时间")}</button>
      </div>
    </Frame>
  );
  return (
    <Frame title={props.title} meta={props.duration ? tr("每次 {n} 分钟", { n: props.duration }) : undefined}>
      <fieldset className="k-book-days">
        <legend className="k-sr">{tr("日期")}</legend>
        {days.map((d, i) => {
          const n = free(d);
          return (
            <label key={`${d.label}-${i}`} className="k-book-day" data-off={n === 0 || undefined}>
              <input type="radio" name={`${uid}-day`} checked={i === di} disabled={n === 0} onChange={() => { setDi(i); setSlot(null); }} />
              <b>{d.label}</b>{d.date ? <span>{d.date}</span> : null}
              <small>{n === 0 ? tr("已约满") : tr("空 {n} 个", { n })}</small>
            </label>
          );
        })}
      </fieldset>
      <fieldset className="k-book-slots">
        <legend>{tr("{day} 可约时间", { day: `${day.label}${day.date ? ` ${day.date}` : ""}` })}</legend>
        {(day.slots ?? []).length ? (day.slots ?? []).map((s, i) => {
          const taken = (day.taken ?? []).includes(s);
          return (
            <label key={`${s}-${i}`} className="k-book-slot" data-off={taken || undefined}>
              <input type="radio" name={`${uid}-slot`} value={s} checked={slot === s} disabled={taken} onChange={() => setSlot(s)} />
              <span>{s}</span>{taken ? <span className="k-sr">{tr("（已约）")}</span> : null}
            </label>
          );
        }) : <p className="k-form-desc">{tr("这一天没有开放时间。")}</p>}
      </fieldset>
      {props.contact ? (
        <div className="k-book-who">
          <div className="k-form-f">
            <label htmlFor={`${uid}-name`}>{tr("姓名")}<span className="k-form-req"> {tr("（必填）")}</span></label>
            <input ref={nameRef} id={`${uid}-name`} autoComplete="name" value={who.name} aria-invalid={errs.name ? true : undefined} aria-describedby={errs.name ? `${uid}-name-e` : undefined} onChange={(e) => setWho({ ...who, name: e.target.value })} />
            {errs.name ? <small id={`${uid}-name-e`} className="k-form-err">{errs.name}</small> : null}
          </div>
          <div className="k-form-f">
            <label htmlFor={`${uid}-tel`}>{tr("电话")}<span className="k-form-req"> {tr("（必填）")}</span></label>
            <input ref={telRef} id={`${uid}-tel`} type="tel" autoComplete="tel" inputMode="tel" value={who.tel} aria-invalid={errs.tel ? true : undefined} aria-describedby={errs.tel ? `${uid}-tel-e` : `${uid}-tel-h`} onChange={(e) => setWho({ ...who, tel: e.target.value })} />
            {errs.tel ? <small id={`${uid}-tel-e`} className="k-form-err">{errs.tel}</small> : <small id={`${uid}-tel-h`}>{tr("只用来确认和改约")}</small>}
          </div>
        </div>
      ) : null}
      <div className="k-book-foot">
        <span className="num" aria-live="polite">{slot ? tr("已选：{when}", { when: `${day.label}${day.date ? ` ${day.date}` : ""} ${slot}` }) : tr("还没选时间")}</span>
        <button className="k-btn primary" disabled={!slot} onClick={() => {
          if (!slot) return;
          if (props.contact) {
            const e = { name: problem({ label: tr("姓名"), required: true }, who.name) ?? undefined, tel: problem({ label: tr("电话"), kind: "tel", required: true }, who.tel) ?? undefined };
            setErrs(e);
            if (e.name) return nameRef.current?.focus();
            if (e.tel) return telRef.current?.focus();
          }
          setDone(`${day.label}${day.date ? ` ${day.date}` : ""} ${slot}${props.contact ? ` · ${who.name}` : ""}`);
        }}>{props.confirm ?? tr("确认预约")}</button>
      </div>
    </Frame>
  );
}

/* ─────────────── RecordHeader ─────────────── */
const TONES = ["neutral", "pos", "warn", "neg", "info"] as const;
export function RecordHeader({ props }: Ctx<{ title: string; id?: string | null; status?: { label: string; tone?: (typeof TONES)[number] | null } | null; meta?: { label: string; value: string }[] | null }>) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(props.id ?? ""); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { setCopied(false); }
  };
  return (
    <div className="k-rec">
      <div className="k-rec-top">
        <h2 className="k-rec-title">{props.title}</h2>
        {props.status ? <span className="k-rec-status" data-tone={props.status.tone ?? "neutral"}>{props.status.label}</span> : null}
        {props.id ? (
          <span className="k-rec-id">
            <span className="num">{props.id}</span>
            <button className="k-btn" onClick={copy} aria-label={tr("复制编号 {id}", { id: props.id })}>{copied ? tr("已复制") : tr("复制")}</button>
            <span className="k-sr" aria-live="polite">{copied ? tr("编号已复制") : ""}</span>
          </span>
        ) : null}
      </div>
      {(props.meta ?? []).length ? (
        <dl className="k-rec-meta">
          {(props.meta ?? []).map((m, i) => (<div key={`${m.label}-${i}`}><dt>{m.label}</dt><dd>{txt(m.value)}</dd></div>))}
        </dl>
      ) : null}
    </div>
  );
}

/* ─────────────── FileList ─────────────── */
type FileItem = { name: string; size?: number | null; updated?: string | null; owner?: string | null };
const KIND: [RegExp, string, string][] = [[/\.(png|jpe?g|gif|webp|svg|heic)$/i, "image", tr("图片")], [/\.(pdf|docx?|txt|md|pages)$/i, "document", tr("文档")], [/\.(xlsx?|csv|numbers)$/i, "grid", tr("表格")], [/\.(zip|rar|7z|tar|gz)$/i, "package", tr("压缩包")]];
const kindOf = (n: string) => KIND.find(([re]) => re.test(n)) ?? [null, "file", tr("文件")];
const bytes = (n?: number | null) => (n == null || !Number.isFinite(n) ? "—" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
export function FileList({ props }: Ctx<{ title: string; files: FileItem[] }>) {
  const [by, setBy] = useState<"name" | "updated">("updated");
  const files = useMemo(() => [...(props.files ?? [])].filter((f) => f && f.name).sort((a, b) => by === "name" ? a.name.localeCompare(b.name, "zh") : String(b.updated ?? "").localeCompare(String(a.updated ?? ""))), [props.files, by]);
  return (
    <Frame title={props.title} meta={tr("{n} 个文件", { n: files.length })}>
      {files.length ? (
        <>
          <div className="k-files-sort" role="group" aria-label={tr("排序")}>
            <button className="k-btn" aria-pressed={by === "updated"} onClick={() => setBy("updated")}>{tr("最近更新")}</button>
            <button className="k-btn" aria-pressed={by === "name"} onClick={() => setBy("name")}>{tr("按名称")}</button>
          </div>
          <ul className="k-files">
            {files.map((f, i) => {
              const [, icon, kind] = kindOf(f.name);
              return (
                <li key={`${f.name}-${i}`}>
                  <Icon name={icon} />
                  <span className="k-files-name">{f.name}<span className="k-sr">，{kind}</span></span>
                  <span className="num">{bytes(f.size)}</span>
                  <span className="k-files-sub">{txt(f.updated)}{f.owner ? ` · ${f.owner}` : ""}</span>
                </li>
              );
            })}
          </ul>
        </>
      ) : <Empty text={tr("还没有文件")} next={null} />}
    </Frame>
  );
}

/* ─────────────── PostList ─────────────── */
// a blog index: the titles the person wrote, each with its own line under it when they gave one. No pictures, dates
// or reading times unless given: an index with made-up dates is a made-up history.
export function PostList({ props }: Ctx<{ title: string; posts: { title: string; note?: string | null; date?: string | null }[] }>) {
  const posts = (props.posts ?? []).filter((p) => p && p.title);
  return (
    <Frame title={props.title}>
      {posts.length ? (
        <ol className="k-posts">
          {posts.map((p, i) => (
            <li key={`${p.title}-${i}`}>
              <h3>{p.title}</h3>
              {p.note ? <p>{p.note}</p> : null}
              {p.date && isDateLike(p.date) ? <time className="num">{p.date}</time> : null}
            </li>
          ))}
        </ol>
      ) : <Empty text={tr("还没有文章")} next={null} />}
    </Frame>
  );
}

/* ─────────────── PeopleList ─────────────── */
export function PeopleList({ props }: Ctx<{ title: string; people: { name: string; role?: string | null; note?: string | null; available?: boolean | null }[]; look?: "rows" | "columns" | "names" | null }>) {
  const people = (props.people ?? []).filter((p) => p && p.name);
  const initial = (n: string) => [...n.trim()][0]?.toUpperCase() ?? "?";
  return (
    <Frame title={props.title}>
      {people.length ? (
        <ul className="k-people" data-look={props.look ?? undefined}>
          {people.map((p, i) => (
            <li key={`${p.name}-${i}`}>
              <span className="k-people-av" aria-hidden>{initial(p.name)}</span>
              <span className="k-people-main"><b>{p.name}</b>{p.role ? <span>{p.role}</span> : null}</span>
              {p.note ? <span className="k-people-note">{p.note}</span> : null}
              {p.available != null ? <span className="k-people-st" data-on={p.available || undefined}>{p.available ? tr("今天可约") : tr("今天休息")}</span> : null}
            </li>
          ))}
        </ul>
      ) : <Empty text={tr("还没有成员")} next={null} />}
    </Frame>
  );
}
