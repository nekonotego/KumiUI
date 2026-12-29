/**
 * Second batch of interaction components (docs/组件覆盖对照.md, "以后再做" list):
 *   toast() + ToastRegion   short messages in the corner of the page, stacked, with Undo; any component can call it
 *   Toast          a button that confirms what it did with a toast
 *   EditableList   label / value rows edited in place: Enter saves, Esc cancels, the toast offers Undo
 *   Cart           line items with quantity, remove (undo), a promo code, free-shipping progress and totals
 *   Checkout       payment method and a Pay button that shows loading, then success or a decline with a way on
 *   Gallery        thumbnails that open in a lightbox: arrow keys, Esc, focus returns to the thumbnail
 */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Empty, Frame } from "./shared";
import { Icon } from "./icons";
import { fmt, txt, uniqueBy } from "../lib/data";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const list = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v.filter((x) => x != null) : []);

/* ─────────────── toast ─────────────── */
type ToastItem = { id: number; text: string; tone?: "pos" | "neg" | null; undo?: (() => void) | null };
let toasts: ToastItem[] = [], seq = 0, owner: object | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const dismiss = (id: number) => { toasts = toasts.filter((t) => t.id !== id); emit(); };
/** show a short message; with `undo` it stays longer and offers to take the action back */
export function toast(text: string, o: { tone?: "pos" | "neg" | null; undo?: (() => void) | null } = {}): void {
  toasts = [...toasts.slice(-2), { id: ++seq, text, tone: o.tone, undo: o.undo }];
  emit();
}
/** one per page (the first mounted one draws; a Shell with several pages does not show each toast several times) */
export function ToastRegion() {
  const me = useRef({});
  const items = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => toasts, () => toasts);
  const [hold, setHold] = useState(false);
  if (!owner) owner = me.current;
  useEffect(() => { const mine = me.current; return () => { if (owner === mine) { owner = null; emit(); } }; }, []);
  // the oldest toast leaves first; nothing leaves while the pointer or keyboard focus is on the stack
  useEffect(() => {
    if (!items.length || hold) return;
    const first = items[0];
    const t = setTimeout(() => dismiss(first.id), first.undo ? 8000 : 5000);
    return () => clearTimeout(t);
  }, [items, hold]);
  if (owner !== me.current) return null;
  return (
    <div className="k-toasts" role="status" aria-live="polite" aria-label={tr("通知")} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      {items.map((t) => (
        <div key={t.id} className="k-toast k-float" data-tone={t.tone ?? undefined}>
          {t.tone === "pos" ? <Icon name="done" /> : t.tone === "neg" ? <Icon name="warning" /> : null}
          <span>{t.text}</span>
          {t.undo ? <button className="k-toast-undo" onClick={() => { t.undo?.(); dismiss(t.id); }}>{tr("撤销")}</button> : null}
          <button className="k-iconbtn" aria-label={tr("关闭这条通知")} onClick={() => dismiss(t.id)}><Icon name="close" size={14} /></button>
        </div>
      ))}
    </div>
  );
}

export function Toast({ props }: Ctx<{ label: string; message: string; tone?: "pos" | "neg" | null; undo?: boolean | null; icon?: string | null }>) {
  const [n, setN] = useState(0);
  return (
    <div className="k-toast-btn">
      <button className="k-btn" onClick={() => { setN((x) => x + 1); toast(props.message, { tone: props.tone, undo: props.undo ? () => setN((x) => Math.max(0, x - 1)) : null }); }}>{props.icon ? <Icon name={props.icon} /> : null}{props.label}</button>
      {props.undo ? <span className="k-toast-count num" aria-hidden>{n}</span> : null}
      <ToastRegion />
    </div>
  );
}

/* ─────────────── EditableList ─────────────── */
type Field = { label: string; value?: string | number | null; kind?: "text" | "number" | null };
export function EditableList({ props }: Ctx<{ title: string; items: Field[] }>) {
  const base = uniqueBy(list(props.items).filter((x) => x.label != null).slice(0, 30), (x) => String(x.label));
  const [vals, setVals] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [bad, setBad] = useState(false);
  const id = useId();
  const cur = (f: Field) => vals[String(f.label)] ?? (f.value == null ? "" : String(f.value));
  const start = (f: Field) => { setEdit(String(f.label)); setDraft(cur(f)); setBad(false); };
  const back = (k: string) => setTimeout(() => document.getElementById(`${id}-${k}`)?.focus(), 0);
  const save = (f: Field) => {
    const k = String(f.label), v = draft.trim(), old = cur(f);
    if (f.kind === "number" && v !== "" && !Number.isFinite(Number(v))) return setBad(true);
    setEdit(null); back(k);
    if (v === old) return;
    setVals((x) => ({ ...x, [k]: v }));
    toast(tr("已保存“{label}”", { label: k }), { tone: "pos", undo: () => setVals((x) => ({ ...x, [k]: old })) });
  };
  return (
    <Frame title={props.title} meta={tr("点一下值就能改")}>
      {base.length ? (
        <dl className="k-edit">
          {base.map((f) => {
            const k = String(f.label), on = edit === k;
            return (
              <div key={k} data-on={on || undefined}>
                <dt id={`${id}-l-${k}`}>{k}</dt>
                <dd>
                  {on ? (
                    <>
                      <input autoFocus className={f.kind === "number" ? "num" : undefined} inputMode={f.kind === "number" ? "decimal" : undefined} value={draft} aria-labelledby={`${id}-l-${k}`} aria-invalid={bad || undefined} aria-describedby={`${id}-h`}
                        onChange={(e) => { setDraft(e.target.value); setBad(false); }} onBlur={() => save(f)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); save(f); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setEdit(null); back(k); } }} />
                      <small id={`${id}-h`} data-bad={bad || undefined}>{bad ? tr("这里要填数字") : tr("回车保存，Esc 取消")}</small>
                    </>
                  ) : (
                    <button id={`${id}-${k}`} className="k-edit-v" onClick={() => start(f)} aria-label={tr("修改{label}，现在是 {value}", { label: k, value: cur(f) || tr("空") })}>
                      <span className={f.kind === "number" ? "num" : undefined}>{txt(cur(f))}</span><Icon name="edit" size={14} />
                    </button>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : <Empty text={tr("还没有可以改的内容")} next={null} />}
      <ToastRegion />
    </Frame>
  );
}

/* ─────────────── Cart ─────────────── */
type Line = { name: string; detail?: string | null; price: number; qty?: number | null };
export function Cart({ props }: Ctx<{ title: string; items: Line[]; currency?: string | null; shipping?: number | null; freeShippingAt?: number | null; codes?: { code: string; percent: number }[] | null; checkout?: string | null }>) {
  const first = uniqueBy(list(props.items).filter((x) => x.name != null).slice(0, 50).map((x, i) => ({ key: `${x.name}-${i}`, name: String(x.name), detail: x.detail, price: Math.max(0, num(x.price, 0)), qty: Math.min(99, Math.max(1, Math.floor(num(x.qty, 1)))) })), (x) => x.key);
  const [lines, setLines] = useState(first);
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<{ code: string; percent: number } | null>(null);
  const [codeMsg, setCodeMsg] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  const id = useId();
  const cur = props.currency ?? undefined;
  const m = (n: number) => fmt(n, "currency", cur);
  const sub = lines.reduce((a, l) => a + l.price * l.qty, 0);
  const off = applied ? Math.round((sub * Math.min(100, Math.max(0, applied.percent))) / 100) : 0;
  const freeAt = props.freeShippingAt != null ? Math.max(0, num(props.freeShippingAt, 0)) : null;
  const ship = lines.length ? (freeAt != null && sub - off >= freeAt ? 0 : Math.max(0, num(props.shipping, 0))) : 0;
  const setQty = (k: string, q: number) => setLines((ls) => ls.map((l) => (l.key === k ? { ...l, qty: Math.min(99, Math.max(1, q)) } : l)));
  const remove = (k: string) => { const at = lines.findIndex((l) => l.key === k), gone = lines[at]; if (!gone) return; setLines((ls) => ls.filter((l) => l.key !== k)); toast(tr("已从购物车移除“{name}”", { name: gone.name }), { undo: () => setLines((ls) => (ls.some((l) => l.key === k) ? ls : [...ls.slice(0, at), gone, ...ls.slice(at)])) }); };
  const apply = () => {
    const hit = list(props.codes).find((c) => String(c.code).toLowerCase() === code.trim().toLowerCase());
    if (!code.trim()) return setCodeMsg(tr("先输入优惠码"));
    if (!hit) { setApplied(null); return setCodeMsg(tr("没有这个优惠码，检查一下大小写和有没有多余的空格")); }
    setApplied({ code: String(hit.code), percent: num(hit.percent, 0) }); setCodeMsg(null);
  };
  return (
    <Frame title={props.title} meta={tr("{n} 件", { n: lines.reduce((a, l) => a + l.qty, 0) })}>
      {lines.length ? (
        <div className="k-cart">
          {freeAt != null && freeAt > 0 ? (
            <div className="k-cart-free" data-done={ship === 0 || undefined}>
              <span role="status">{ship === 0 ? tr("已经免运费") : tr("再买 {more} 免运费", { more: m(freeAt - (sub - off)) })}</span>
              <span className="k-cart-free-bar" aria-hidden><i style={{ transform: `scaleX(${Math.min(1, (sub - off) / freeAt)})` }} /></span>
            </div>
          ) : null}
          <ul className="k-cart-lines">
            {lines.map((l) => (
              <li key={l.key}>
                <span className="k-cart-name"><b>{l.name}</b>{l.detail ? <small>{l.detail}</small> : null}</span>
                <span className="k-qty-box">
                  <button className="k-iconbtn" aria-label={tr("减少“{name}”的数量", { name: l.name })} disabled={l.qty <= 1} onClick={() => setQty(l.key, l.qty - 1)}><Icon name="remove" /></button>
                  <span className="k-cart-qty num" aria-live="polite" aria-label={tr("数量 {n}", { n: l.qty })}>{l.qty}</span>
                  <button className="k-iconbtn" aria-label={tr("增加“{name}”的数量", { name: l.name })} disabled={l.qty >= 99} onClick={() => setQty(l.key, l.qty + 1)}><Icon name="add" /></button>
                </span>
                <span className="k-cart-price num">{m(l.price * l.qty)}</span>
                <button className="k-iconbtn" aria-label={tr("移除“{name}”", { name: l.name })} onClick={() => remove(l.key)}><Icon name="delete" /></button>
              </li>
            ))}
          </ul>
          {list(props.codes).length ? (
            <form className="k-cart-code" onSubmit={(e) => { e.preventDefault(); apply(); }}>
              <label htmlFor={`${id}-c`}>{tr("优惠码")}</label>
              <input id={`${id}-c`} value={code} onChange={(e) => { setCode(e.target.value); setCodeMsg(null); }} autoComplete="off" spellCheck={false} aria-describedby={`${id}-cm`} aria-invalid={codeMsg ? true : undefined} />
              <button className="k-btn">{tr("使用")}</button>
              <p id={`${id}-cm`} role="status" data-bad={codeMsg ? true : undefined}>{codeMsg ?? (applied ? tr("已使用 {code}：减 {percent}%", { code: applied.code, percent: applied.percent }) : "")}</p>
            </form>
          ) : null}
          <dl className="k-cart-sum">
            <div><dt>{tr("小计")}</dt><dd className="num">{m(sub)}</dd></div>
            {off ? <div><dt>{tr("优惠")}</dt><dd className="num k-pos">−{m(off)}</dd></div> : null}
            <div><dt>{tr("运费")}</dt><dd className="num">{ship ? m(ship) : tr("免运费")}</dd></div>
            <div className="k-cart-total"><dt>{tr("合计")}</dt><dd className="num">{m(sub - off + ship)}</dd></div>
          </dl>
          <button className="k-btn primary lg" onClick={() => setGoing(true)}>{props.checkout ?? tr("去结账")}</button>
          {going ? <p className="k-cart-go" role="status">{tr("下一步是填写地址和付款方式。")}</p> : null}
        </div>
      ) : <Empty text={tr("购物车是空的")} next={tr("刚移除的商品可以在右下角的提示里撤销")} />}
      <ToastRegion />
    </Frame>
  );
}

/* ─────────────── Checkout ─────────────── */
export function Checkout({ props }: Ctx<{ title: string; total: number; currency?: string | null; methods: { label: string; detail?: string | null }[]; decline?: string | null; pay?: string | null }>) {
  const methods = uniqueBy(list(props.methods).filter((x) => x.label != null).slice(0, 8), (x) => String(x.label));
  const [sel, setSel] = useState<string | null>(methods[0] ? String(methods[0].label) : null);
  const [state, setState] = useState<"idle" | "busy" | "paid" | "declined">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const name = useId();
  const total = fmt(Math.max(0, num(props.total, 0)), "currency", props.currency ?? undefined);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const pay = () => { if (!sel || state === "busy") return; setState("busy"); timer.current = setTimeout(() => setState(props.decline && sel === props.decline ? "declined" : "paid"), 1200); };
  if (state === "paid") return (
    <Frame title={props.title}>
      <div className="k-pay-done" role="status"><Icon name="done" size={20} /><div><b>{tr("已支付 {total}", { total })}</b><span>{tr("付款方式：{method}。收据已发到你的邮箱。", { method: sel ?? "" })}</span></div></div>
      <p className="k-hint">{tr("这是演示：这里还没有接支付服务，没有真的扣款。")}</p>
    </Frame>
  );
  return (
    <Frame title={props.title}>
      {methods.length ? (
        <div className="k-pay">
          <fieldset className="k-choice" data-layout="cards" disabled={state === "busy"}>
            <legend>{tr("付款方式")}</legend>
            <div className="k-choice-opts">
              {methods.map((mth) => { const v = String(mth.label), on = sel === v; return (
                <label key={v} className="k-choice-opt" data-on={on || undefined}><input type="radio" name={name} checked={on} onChange={() => { setSel(v); if (state === "declined") setState("idle"); }} /><span className="k-choice-text"><b>{v}</b>{mth.detail ? <small>{mth.detail}</small> : null}</span></label>
              ); })}
            </div>
          </fieldset>
          {state === "declined" ? <p className="k-pay-err" role="alert"><Icon name="warning" />{tr("{method} 被拒绝了，没有扣款。换一种付款方式，或联系发卡行后再试。", { method: sel ?? "" })}</p> : null}
          <p className="k-pay-total"><span>{tr("合计")}</span><b className="num">{total}</b></p>
          <button className="k-btn primary lg" onClick={pay} aria-disabled={state === "busy" || undefined} data-busy={state === "busy" || undefined}>
            {state === "busy" ? <><span className="k-busy" aria-hidden />{tr("正在付款…")}</> : state === "declined" ? tr("再试一次，支付 {total}", { total }) : props.pay ?? tr("支付 {total}", { total })}
          </button>
        </div>
      ) : <Empty text={tr("还没有可用的付款方式")} next={null} />}
    </Frame>
  );
}

/* ─────────────── Gallery (lightbox) ─────────────── */
type Img = { src?: string | null; alt: string; caption?: string | null };
const okSrc = (s: unknown): string | null => (typeof s === "string" && /^(https?:\/\/|\/|\.\/|data:image\/)/i.test(s.trim()) ? s.trim() : null);
export function Gallery({ props }: Ctx<{ title: string; images: Img[] }>) {
  const imgs = list(props.images).filter((x) => x.alt != null).slice(0, 60);
  const [at, setAt] = useState<number | null>(null);
  const [broken, setBroken] = useState<Set<number>>(new Set());
  const panel = useRef<HTMLDivElement>(null);
  const from = useRef<HTMLElement | null>(null);
  const id = useId();
  const open = at != null && imgs[at] ? imgs[at] : null;
  const go = (d: number) => setAt((i) => (i == null ? i : (i + d + imgs.length) % imgs.length));
  useEffect(() => {
    if (at == null) return;
    const k = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); setAt(null); }
      else if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "Tab" && panel.current) { const f = [...panel.current.querySelectorAll<HTMLElement>("button")]; if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1)!.focus(); } else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); } }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [at != null, imgs.length]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (at != null) panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(); else from.current?.focus?.(); }, [at != null]);   // eslint-disable-line react-hooks/exhaustive-deps
  const pic = (im: Img, i: number, big = false) => { const s = okSrc(im.src); return s && !broken.has(i) ? <img src={s} alt={big ? txt(im.alt) : ""} loading="lazy" onError={() => setBroken((b) => new Set(b).add(i))} /> : <span className="k-gal-none">{txt(im.alt)}</span>; };
  return (
    <Frame title={props.title} meta={tr("{n} 张", { n: imgs.length })}>
      {imgs.length ? (
        <ul className="k-gal">
          {imgs.map((im, i) => <li key={`${im.alt}-${i}`}><button onClick={(e) => { from.current = e.currentTarget; setAt(i); }} aria-label={tr("放大看：{alt}", { alt: txt(im.alt) })}>{pic(im, i)}</button>{im.caption ? <span className="k-gal-cap">{im.caption}</span> : null}</li>)}
        </ul>
      ) : <Empty text={tr("还没有图片")} next={null} />}
      {open ? (
        <div className="k-layer-back k-gal-back" onClick={() => setAt(null)}>
          <div ref={panel} className="k-gal-box" role="dialog" aria-modal="true" aria-label={txt(open.alt)} aria-describedby={`${id}-c`} onClick={(e) => e.stopPropagation()}>
            <div className="k-gal-pic">{pic(open, at!, true)}</div>
            <div className="k-gal-bar">
              <button className="k-iconbtn" aria-label={tr("上一张")} onClick={() => go(-1)} disabled={imgs.length < 2}><Icon name="prev" /></button>
              <p id={`${id}-c`}><span className="num">{at! + 1} / {imgs.length}</span>{open.caption ?? txt(open.alt)}</p>
              <button className="k-iconbtn" aria-label={tr("下一张")} onClick={() => go(1)} disabled={imgs.length < 2}><Icon name="next" /></button>
              <button className="k-iconbtn" data-autofocus aria-label={tr("关闭")} onClick={() => setAt(null)}><Icon name="close" /></button>
            </div>
          </div>
        </div>
      ) : null}
    </Frame>
  );
}
