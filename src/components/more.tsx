/**
 * Components added after the component attack (docs/组件敌性分析.md):
 *   Form          an inline form that actually tells people what went wrong (the "interaction layer" AI builders skip)
 *   Breadcrumb    where am I, for tool pages deeper than one level
 *   CompareTable  options × features, a real table that stays readable on a phone
 */
import { useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useBoundProp } from "@json-render/react";
import { Empty, Frame } from "./shared";
import { authHeaders } from "../lib/api";

type Ctx<P> = { props: P };

/* ─────────────── Form ─────────────── */
type Field = {
  label: string; name?: string | null; kind?: "text" | "email" | "number" | "textarea" | "select" | "radio" | "checkbox" | "date" | "tel" | null;
  required?: boolean | null; hint?: string | null; options?: string[] | null; min?: number | null; max?: number | null; placeholder?: string | null;
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function problem(f: Field, v: string): string | null {
  const k = f.kind ?? "text";
  if (f.required && (k === "checkbox" ? v !== "on" : !v.trim())) return k === "checkbox" ? `请勾选「${f.label}」` : k === "select" || k === "radio" ? `请选择${f.label}` : `请填写${f.label}`;
  if (!v.trim()) return null;
  if (k === "email" && !EMAIL.test(v.trim())) return "邮箱格式不对，例如 name@example.com";
  if (k === "number") {
    const n = Number(v);
    if (!Number.isFinite(n)) return `${f.label}要填数字`;
    if (f.min != null && n < f.min) return `${f.label}不能小于 ${f.min}`;
    if (f.max != null && n > f.max) return `${f.label}不能大于 ${f.max}`;
  }
  if (k === "tel" && !/^[+\d][\d\s-]{5,}$/.test(v.trim())) return "电话号码只能有数字、空格、加号和短横线";
  return null;
}

export function Form({ props }: Ctx<{ title: string; description?: string | null; fields: Field[]; submit?: string | null; success?: string | null; action?: string | null }>) {
  const uid = useId();
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "busy" | "done" | "fail">("idle");
  const [failMsg, setFailMsg] = useState("");
  const key = (f: Field, i: number) => f.name || `${f.label}-${i}`;
  const valueOf = (fd: FormData, f: Field, i: number) => String(fd.get(key(f, i)) ?? "");

  const check = (fd: FormData) => {
    const e: Record<string, string> = {};
    props.fields.forEach((f, i) => { const p = problem(f, valueOf(fd, f, i)); if (p) e[key(f, i)] = p; });
    return e;
  };
  const onSubmit = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const fd = new FormData(ev.currentTarget);
    const e = check(fd);
    setErrors(e);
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
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as any).error ?? `服务器返回 ${r.status}`);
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
          <b>{props.success ?? "已经收到"}</b>
          <button className="k-btn" onClick={() => { setState("idle"); setErrors({}); form.current?.reset(); }}>再填一份</button>
        </div>
      ) : (
        <form ref={form} className="k-form" noValidate onSubmit={onSubmit}>
          {list.length ? (
            <div ref={summary} className="k-form-sum" role="alert" tabIndex={-1}>
              <b>有 {list.length} 处要改：</b>
              <ul>{list.map(([k, m]) => <li key={k}><a href={`#${uid}-${k}`} onClick={(e) => { e.preventDefault(); document.getElementById(`${uid}-${k}`)?.focus(); }}>{m}</a></li>)}</ul>
            </div>
          ) : null}
          {props.fields.map((f, i) => {
            const k = key(f, i), id = `${uid}-${k}`, err = errors[k], hint = f.hint ? `${id}-hint` : undefined, errId = err ? `${id}-err` : undefined;
            const desc = [hint, errId].filter(Boolean).join(" ") || undefined;
            const common = { id, name: k, "aria-invalid": err ? true : undefined, "aria-describedby": desc, "aria-required": f.required || undefined } as const;
            const kind = f.kind ?? "text";
            const label = <>{f.label}{f.required ? <span className="k-form-req"> （必填）</span> : null}</>;
            if (kind === "radio" || kind === "checkbox" && (f.options?.length ?? 0) > 1) {
              return (
                <fieldset key={k} className="k-form-f" aria-invalid={err ? true : undefined} aria-describedby={desc}>
                  <legend>{label}</legend>
                  {(f.options ?? []).map((o, j) => (
                    <label key={o} className="k-form-opt"><input type={kind === "radio" ? "radio" : "checkbox"} name={k} value={o} id={j === 0 ? id : undefined} /> {o}</label>
                  ))}
                  {hint ? <small id={hint}>{f.hint}</small> : null}
                  {err ? <small id={errId} className="k-form-err">{err}</small> : null}
                </fieldset>
              );
            }
            if (kind === "checkbox") {
              return (
                <div key={k} className="k-form-f k-form-check">
                  <label><input type="checkbox" {...common} /> {label}</label>
                  {hint ? <small id={hint}>{f.hint}</small> : null}
                  {err ? <small id={errId} className="k-form-err">{err}</small> : null}
                </div>
              );
            }
            return (
              <div key={k} className="k-form-f">
                <label htmlFor={id}>{label}</label>
                {kind === "textarea" ? <textarea rows={4} placeholder={f.placeholder ?? undefined} {...common} />
                  : kind === "select" ? <select defaultValue="" {...common}><option value="" disabled>请选择</option>{(f.options ?? []).map((o) => <option key={o}>{o}</option>)}</select>
                  : <input type={kind} inputMode={kind === "number" ? "decimal" : undefined} min={f.min ?? undefined} max={f.max ?? undefined} placeholder={f.placeholder ?? undefined}
                      autoComplete={kind === "email" ? "email" : kind === "tel" ? "tel" : undefined} {...common} />}
                {hint ? <small id={hint}>{f.hint}</small> : null}
                {err ? <small id={errId} className="k-form-err">{err}</small> : null}
              </div>
            );
          })}
          {state === "fail" ? <p className="k-form-err" role="alert">没有提交成功：{failMsg}。填的内容还在，可以再试一次。</p> : null}
          <div className="k-form-foot">
            <button className="k-btn primary" disabled={state === "busy"}>{state === "busy" ? "正在提交…" : props.submit ?? "提交"}</button>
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
    <nav className="k-crumb" aria-label="当前位置">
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
  const cell = (v: string | boolean | null | undefined) => (v === true ? <><span aria-hidden>✓</span><span className="k-sr">有</span></> : v === false || v == null ? <><span aria-hidden>—</span><span className="k-sr">没有</span></> : v);
  if (!props.options.length || !props.rows.length) return <Frame title={props.title}><Empty /></Frame>;
  return (
    <Frame title={props.title}>
      <div className="k-cmpt-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-cap`}>
        <table className="k-cmpt">
          <caption id={`${id}-cap`} className="k-sr">{props.title}</caption>
          <thead>
            <tr>
              <td />
              {props.options.map((o, i) => (
                <th key={o.name} scope="col" data-on={i === props.highlight || undefined}>
                  {o.name}{o.note ? <small>{o.note}</small> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r) => (
              <tr key={r.feature}>
                <th scope="row">{r.feature}</th>
                {props.options.map((o, i) => <td key={o.name} data-on={i === props.highlight || undefined}>{cell(r.values[i])}</td>)}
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
        <option value="" disabled>{props.placeholder ?? "请选择"}</option>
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
          <button key={t.value} ref={(el) => { refs.current[i] = el; }} role="tab" aria-selected={t.value === value} tabIndex={t.value === value ? 0 : -1} onClick={() => set(t.value)} onKeyDown={(e) => key(e, i)}>{t.label}</button>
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
