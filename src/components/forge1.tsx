/**
 * First batch from the component forge (scripts/forge.mts; docs/480-元素对照.md "还没有"): small pieces a shop or a
 * product site needs, each with the feedback that tells a person what just happened.
 *   ProductCard   a product with its own photo, price and details; "add to cart" answers in place (label, tick, count)
 *   FilterGallery chips that filter a set of pictures or items; what stays moves to its new place, what goes fades
 *   CookieNotice  accept and decline with the same weight; the choice is said back and can be changed
 *   CouponCode    a code to copy; the button says it was copied, and the code can still be selected by hand
 *   SeatPrice     a per-seat price: pick the number of seats and the total follows (worked out from the price given)
 * Each takes `look` (three layouts), so the forge can show them side by side. No figure is made up: a price, a total
 * or a count comes from the props or from the person's own clicks.
 */
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { Icon } from "./icons";
import { AnimatedNumber, useCalm } from "./motion";
import { fmt, txt, uniqueBy } from "../lib/data";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const list = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v.filter((x) => x != null) : []);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** a state that goes back to false after `ms` (a confirmation that does not stay forever) */
function useBriefly(ms: number): [boolean, () => void] {
  const [on, setOn] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);
  return [on, () => { setOn(true); if (t.current) clearTimeout(t.current); t.current = setTimeout(() => setOn(false), ms); }];
}

/* ─────────────── ProductCard ─────────────── */
type Detail = { label: string; text: string };
export function ProductCard({ props }: Ctx<{ name: string; price?: number | null; currency?: string | null; detail?: string | null; image?: string | null; imageAlt?: string | null; details?: Detail[] | null; add?: string | null; look?: "stack" | "row" | "plain" | null }>) {
  const [count, setCount] = useState(0);
  const [just, flash] = useBriefly(1600);
  const look = props.look ?? "stack";
  const price = typeof props.price === "number" && Number.isFinite(props.price) ? fmt(props.price, "currency", props.currency ?? undefined) : null;
  const details = list(props.details).filter((d) => d.label != null).slice(0, 6);
  const add = () => { setCount((n) => n + 1); flash(); };
  return (
    <article className="k-pc" data-look={look}>
      {props.image && look !== "plain" ? <img className="k-pc-img" src={props.image} alt={props.imageAlt ?? ""} loading="lazy" /> : null}
      <div className="k-pc-body">
        <h3 className="k-pc-name">{txt(props.name)}</h3>
        {props.detail ? <p className="k-pc-detail">{props.detail}</p> : null}
        {price ? <p className="k-pc-price num">{price}</p> : null}
        {details.length ? (
          <div className="k-pc-more">
            {details.map((d, i) => (
              <details key={`${d.label}-${i}`}>
                <summary>{d.label}<Icon name="expand" /></summary>
                <p>{txt(d.text)}</p>
              </details>
            ))}
          </div>
        ) : null}
        <div className="k-pc-act">
          <button type="button" className="k-btn primary" data-done={just || undefined} onClick={add}>
            {just ? <span className="k-pc-tick" key={count}><Icon name="check" /></span> : <Icon name="cart" />}
            {just ? tr("已加入") : props.add ?? tr("加入购物车")}
          </button>
          {count ? <span className="k-pc-count num" key={count}>{tr("购物车里 {n} 件", { n: count })}</span> : null}
        </div>
        <p className="k-sr" role="status">{count ? tr("已加入购物车，现在 {n} 件", { n: count }) : ""}</p>
      </div>
    </article>
  );
}

/* ─────────────── FilterGallery ─────────────── */
type GalItem = { title: string; tag?: string | null; image?: string | null; note?: string | null };
export function FilterGallery({ props }: Ctx<{ title: string; items: GalItem[]; all?: string | null; look?: "grid" | "list" | "tiles" | null }>) {
  const items = uniqueBy(list(props.items).filter((x) => x.title != null).slice(0, 60), (x) => `${x.title}|${x.tag ?? ""}`);
  const tags = [...new Set(items.map((x) => x.tag).filter((t): t is string => !!t))].slice(0, 8);
  const [tag, setTag] = useState<string | null>(null);
  const calm = useCalm();
  const look = props.look ?? "grid";
  const shown = tag ? items.filter((x) => x.tag === tag) : items;
  const id = useId();
  return (
    <section className="k-fgal" data-look={look} aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`} className="k-fgal-title">{props.title}</h3>
      {tags.length > 1 ? (
        <div className="k-fgal-chips" role="group" aria-label={tr("按类别筛选")}>
          <button type="button" className="k-chip" aria-pressed={tag === null} onClick={() => setTag(null)}>{props.all ?? tr("全部")}</button>
          {tags.map((t) => <button type="button" key={t} className="k-chip" aria-pressed={tag === t} onClick={() => setTag(t)}>{t}</button>)}
        </div>
      ) : null}
      <p className="k-sr" role="status">{tr("显示 {n} 项", { n: shown.length })}</p>
      {items.length ? (
        <LayoutGroup id={id}>
          <motion.ul className="k-fgal-list" layout={!calm}>
            <AnimatePresence initial={false} mode="popLayout">
              {shown.map((x) => (
                <motion.li key={`${x.title}|${x.tag ?? ""}`} layout={!calm} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  {x.image && look !== "list" ? <img src={x.image} alt="" loading="lazy" /> : null}
                  <span className="k-fgal-name">{txt(x.title)}</span>
                  {x.note || (look === "list" && x.tag) ? <small>{x.note ?? x.tag}</small> : null}
                </motion.li>
              ))}
            </AnimatePresence>
          </motion.ul>
        </LayoutGroup>
      ) : <p className="k-fgal-empty">{tr("还没有内容。")}</p>}
    </section>
  );
}

/* ─────────────── CookieNotice ─────────────── */
export function CookieNotice({ props }: Ctx<{ text: string; accept?: string | null; decline?: string | null; more?: string | null; href?: string | null; look?: "bar" | "card" | "line" | null }>) {
  const [choice, setChoice] = useState<"yes" | "no" | null>(null);
  const look = props.look ?? "card";
  const href = props.href && /^(https?:\/\/|\/|#)/.test(props.href) ? props.href : null;
  if (choice) {
    return (
      <div className="k-cookie" data-look={look} data-done="">
        <p role="status">{choice === "yes" ? tr("已记住：可以使用全部 Cookie。") : tr("已记住：只用网站运行必需的 Cookie。")}</p>
        <button type="button" className="k-linkbtn" onClick={() => setChoice(null)}>{tr("改主意")}</button>
      </div>
    );
  }
  return (
    <section className="k-cookie" data-look={look} aria-label={tr("Cookie 设置")}>
      <p>{txt(props.text)}{props.more && href ? <> <a href={href}>{props.more}</a></> : null}</p>
      <div className="k-cookie-act">
        {/* the same weight for both answers: neither is pushed */}
        <button type="button" className="k-btn" onClick={() => setChoice("no")}>{props.decline ?? tr("只用必要的")}</button>
        <button type="button" className="k-btn" onClick={() => setChoice("yes")}>{props.accept ?? tr("全部接受")}</button>
      </div>
    </section>
  );
}

/* ─────────────── CouponCode ─────────────── */
export function CouponCode({ props }: Ctx<{ code: string; title?: string | null; detail?: string | null; until?: string | null; look?: "ticket" | "plain" | "band" | null }>) {
  const [copied, flash] = useBriefly(2000);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const code = txt(props.code);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setFailed(false); flash(); }
    catch { setFailed(true); if (ref.current) getSelection()?.selectAllChildren(ref.current); }
  };
  return (
    <div className="k-coupon" data-look={props.look ?? "ticket"}>
      <div className="k-coupon-text">
        {props.title ? <p className="k-coupon-title">{props.title}</p> : null}
        {props.detail ? <p className="k-coupon-detail">{props.detail}</p> : null}
        {props.until ? <p className="k-coupon-until">{tr("有效期到 {date}", { date: props.until })}</p> : null}
      </div>
      <div className="k-coupon-code">
        <span className="k-sr">{tr("优惠码")}</span>
        {/* text, not a field: its box fits any code, and one press selects all of it (user-select: all) with no script */}
        <span ref={ref} className="num k-coupon-value">{code}</span>
        <button type="button" className="k-btn" data-export-skip="script" data-done={copied || undefined} onClick={copy}>
          {copied ? <span className="k-pc-tick"><Icon name="check" /></span> : <Icon name="copy" />}
          {copied ? tr("已复制") : tr("复制")}
        </button>
      </div>
      <p className="k-sr" role="status">{copied ? tr("优惠码 {code} 已复制", { code }) : failed ? tr("没能复制，已选中优惠码，可以手动复制") : ""}</p>
      {failed ? <p className="k-coupon-fail">{tr("没能自动复制：优惠码已选中，按 Ctrl+C 或长按复制。")}</p> : null}
    </div>
  );
}

/* ─────────────── SeatPrice ─────────────── */
export function SeatPrice({ props }: Ctx<{ title: string; unitPrice?: number | null; currency?: string | null; unit?: string | null; per?: string | null; min?: number | null; max?: number | null; value?: number | null; presets?: number[] | null; look?: "slider" | "stepper" | "presets" | null }>) {
  const lo = Math.max(1, Math.round(num(props.min, 1))), hi = Math.max(lo, Math.round(num(props.max, 50)));
  const [n, setN] = useState(() => clamp(Math.round(num(props.value, lo)), lo, hi));
  const price = num(props.unitPrice, NaN);
  const cur = props.currency ?? undefined;
  const look = props.look ?? "stepper";
  const unit = props.unit ?? tr("人");
  const id = useId();
  const presets = [...new Set(list(props.presets).filter((p) => typeof p === "number" && p >= lo && p <= hi))].slice(0, 6);
  const options = presets.length ? presets : [lo, Math.round((lo + hi) / 2), hi];
  // with fixed choices, the count shown is always one of them (the nearest to the starting value)
  useEffect(() => { if (look === "presets" && !options.includes(n)) setN(options.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a))); }, [look]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = Number.isFinite(price) ? price * n : NaN;
  return (
    <section className="k-seat" data-look={look} aria-labelledby={`${id}-t`}>
      <h3 id={`${id}-t`} className="k-seat-title">{props.title}</h3>
      {Number.isFinite(price) ? <p className="k-seat-unit num">{tr("每{unit} {price}{per}", { unit, price: fmt(price, "currency", cur), per: props.per ? ` / ${props.per}` : "" })}</p> : <p className="k-seat-unit">{tr("价格写在这里")}</p>}
      {look === "slider" ? (
        <div className="k-seat-pick">
          <label htmlFor={id}>{tr("人数：{n} {unit}", { n, unit })}</label>
          <input id={id} type="range" min={lo} max={hi} step={1} value={n} onChange={(e) => setN(Number(e.target.value))} aria-valuetext={`${n} ${unit}`} />
          <span className="k-seat-ends num" aria-hidden="true"><span>{lo}</span><span>{hi}</span></span>
        </div>
      ) : look === "stepper" ? (
        <div className="k-seat-pick k-qty-box">
          <button type="button" className="k-iconbtn" aria-label={tr("减少人数")} disabled={n <= lo} onClick={() => setN(n - 1)}><Icon name="remove" /></button>
          <output htmlFor={id} className="num" aria-live="polite">{n} {unit}</output>
          <button type="button" className="k-iconbtn" aria-label={tr("增加人数")} disabled={n >= hi} onClick={() => setN(n + 1)}><Icon name="add" /></button>
        </div>
      ) : (
        <div className="k-seat-pick k-fgal-chips" role="group" aria-label={tr("人数")}>
          {options.map((p) => <button type="button" key={p} className="k-chip num" aria-pressed={n === p} onClick={() => setN(p)}>{p} {unit}</button>)}
        </div>
      )}
      {Number.isFinite(total) ? (
        <p className="k-seat-total">
          <span>{tr("合计")}</span>
          <b className="num"><AnimatedNumber value={total} format={(v) => fmt(v, "currency", cur)} /></b>
          {props.per ? <small>/ {props.per}</small> : null}
        </p>
      ) : <p className="k-seat-total"><span>{tr("价格还没填")}</span></p>}
    </section>
  );
}
