/**
 * Second batch from the component forge (docs/480-元素对照.md "还没有"): pieces a shop's site needs around its photos and
 * its orders. Each answers what the person did, and takes `look` (three layouts) so the forge can compare them.
 *   BlurPhoto        a photo that arrives soft and sharpens once it has loaded; the space is kept, so nothing jumps
 *   ProductHotspots  points on the person's own photo; pressing one opens its note beside it with a line to the point
 *   SizePicker       sizes as choices (cups that grow, chips or a list); the price of the chosen size follows
 *   EventTicket      one occasion as a ticket: the day on the stub, time, place, price, and the seats drawn one by one
 *   DeliveryCutoff   "order by 15:00 and it arrives on Thursday", worked out from the cut-off and days the shop gave
 *   ProductZoom      a closer look at a photo: a button opens it at twice the size, moved by pointer, finger or arrows
 * Nothing is made up: a photo, a price, a cut-off time or a delivery day only comes from the props.
 */
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "./icons";
import { fmt, txt, uniqueBy } from "../lib/data";
import { trIn, UI_LANG } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };
const list = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v.filter((x) => x != null) : []);
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const RATIOS: Record<string, string> = { "1/1": "1 / 1", "4/3": "4 / 3", "3/2": "3 / 2", "16/9": "16 / 9", "3/4": "3 / 4" };
const cssUrl = (src: string) => `url("${src.replace(/["\\\n]/g, (c) => encodeURIComponent(c))}")`;

/* ─────────────── BlurPhoto ─────────────── */
export function BlurPhoto({ props }: Ctx<{ src?: string | null; alt?: string | null; caption?: string | null; ratio?: string | null; look?: "framed" | "edge" | "captioned" | null }>) {
  const [loaded, setLoaded] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // a photo already in the cache has loaded before the page could listen
  useEffect(() => { if (ref.current?.complete && ref.current.naturalWidth) setLoaded(true); }, [props.src]);
  const look = props.look ?? "framed";
  if (!props.src) return <p className="k-empty-note">{tr("这里放一张你的照片。")}</p>;
  return (
    <figure className="k-blur" data-look={look} data-loaded={loaded || undefined}>
      <div className="k-blur-frame" style={{ aspectRatio: RATIOS[props.ratio ?? ""] ?? "4 / 3" }}>
        <img ref={ref} src={props.src} alt={props.alt ?? ""} loading="lazy" decoding="async" onLoad={() => setLoaded(true)} />
      </div>
      {props.caption && look !== "edge" ? <figcaption>{props.caption}</figcaption> : null}
    </figure>
  );
}

/* ─────────────── ProductHotspots ─────────────── */
type Spot = { x: number; y: number; label: string; text?: string | null };
export function ProductHotspots({ props }: Ctx<{ image?: string | null; alt?: string | null; title?: string | null; spots: Spot[]; look?: "dots" | "numbers" | "list" | null }>) {
  const spots = uniqueBy(list(props.spots).filter((s) => s.label != null && Number.isFinite(s.x) && Number.isFinite(s.y)).slice(0, 8), (s) => `${s.label}|${s.x}|${s.y}`)
    .map((s) => ({ ...s, x: clamp(s.x, 4, 96), y: clamp(s.y, 4, 96) }));
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();
  const look = props.look ?? "numbers";
  const close = (e: KeyboardEvent) => { if (e.key === "Escape" && open !== null) { e.stopPropagation(); setOpen(null); } };
  if (!props.image) return <p className="k-empty-note">{tr("这里放一张你的商品照片，再标出要介绍的地方。")}</p>;
  return (
    <figure className="k-spots" data-look={look} onKeyDown={close} aria-labelledby={props.title ? `${id}-t` : undefined}>
      {props.title ? <figcaption id={`${id}-t`} className="k-spots-title">{props.title}</figcaption> : null}
      <div className="k-spots-stage">
        <img src={props.image} alt={props.alt ?? ""} loading="lazy" />
        {look === "list" ? spots.map((s, i) => (
          // the list below says it all; the photo only shows where each numbered thing is
          <span key={`${s.label}-${i}`} className="k-spot-mark num" aria-hidden="true" style={{ left: `${s.x}%`, top: `${s.y}%` } as CSSProperties}>{i + 1}</span>
        )) : spots.map((s, i) => {
          const right = s.x > 60, below = s.y < 30;
          return (
            <div key={`${s.label}-${i}`} className="k-spot" style={{ left: `${s.x}%`, top: `${s.y}%` } as CSSProperties} data-open={open === i || undefined} data-right={right || undefined} data-below={below || undefined}>
              <button type="button" aria-expanded={open === i} aria-controls={`${id}-${i}`} aria-label={look === "numbers" ? `${i + 1} ${s.label}` : s.label} onClick={() => setOpen(open === i ? null : i)}>
                {look === "numbers" ? <span className="num" aria-hidden="true">{i + 1}</span> : null}
              </button>
              <div id={`${id}-${i}`} className="k-spot-note" role="note" hidden={open !== i}>
                <b>{s.label}</b>{s.text ? <span>{txt(s.text)}</span> : null}
              </div>
            </div>
          );
        })}
      </div>
      {look === "list" || look === "numbers" ? (
        <ol className="k-spots-list" data-hidden-visually={look === "numbers" || undefined}>
          {spots.map((s, i) => <li key={`${s.label}-${i}`}><b>{s.label}</b>{s.text ? <span>{txt(s.text)}</span> : null}</li>)}
        </ol>
      ) : null}
    </figure>
  );
}

/** a whole price stays whole: "12 元" is not "¥12.00" */
const money = (n: number, currency?: string | null): string => { const v = fmt(n, "currency", currency ?? undefined); return Number.isInteger(n) ? v.replace(/[.,]00(?!\d)/, "") : v; };
/* ─────────────── SizePicker ─────────────── */
type Size = { label: string; name?: string | null; amount?: string | null; price?: number | null };
export function SizePicker({ props }: Ctx<{ title: string; sizes: Size[]; currency?: string | null; value?: string | null; look?: "cups" | "chips" | "list" | null }>) {
  const sizes = uniqueBy(list(props.sizes).filter((s) => s.label != null).slice(0, 6), (s) => s.label);
  const [pick, setPick] = useState(() => sizes.find((s) => s.label === props.value)?.label ?? sizes[Math.min(1, sizes.length - 1)]?.label ?? "");
  const id = useId();
  const look = props.look ?? "cups";
  const chosen = sizes.find((s) => s.label === pick);
  const price = chosen && typeof chosen.price === "number" && Number.isFinite(chosen.price) ? money(chosen.price, props.currency) : null;
  if (!sizes.length) return <p className="k-empty-note">{tr("还没有尺寸。")}</p>;
  return (
    <fieldset className="k-size" data-look={look}>
      <legend>{props.title}</legend>
      <div className="k-size-opts">
        {sizes.map((s, i) => (
          <label key={s.label} className="k-size-opt">
            <input type="radio" name={id} value={s.label} checked={pick === s.label} onChange={() => setPick(s.label)} />
            {look === "cups" ? (
              // a cup drawn taller for each step up: the size is seen, not only read
              <svg viewBox="0 0 40 56" aria-hidden="true" className="k-size-cup">
                <path d={cup(i, sizes.length)} />
              </svg>
            ) : null}
            <span className="k-size-label">{s.label}</span>
            {s.name || s.amount ? <small>{[s.name, s.amount].filter(Boolean).join(" ")}</small> : null}
            {typeof s.price === "number" && Number.isFinite(s.price) ? <span className="k-size-price num">{money(s.price, props.currency)}</span> : null}
          </label>
        ))}
      </div>
      <p className="k-sr" role="status">{chosen ? `${chosen.label}${price ? ` ${price}` : ""}` : ""}</p>
    </fieldset>
  );
}
function cup(i: number, n: number) {
  const h = 20 + Math.round((36 * (i + 1)) / Math.max(1, n)), top = 56 - h;
  return `M8 ${top} L32 ${top} L29 54 Q28.5 56 26.5 56 L13.5 56 Q11.5 56 11 54 Z`;
}

/* ─────────────── EventTicket ─────────────── */
/** every value stands as the person wrote it; the stub only sets the day of the month large when it can be read */
export function EventTicket({ props }: Ctx<{ title: string; date: string; time?: string | null; place?: string | null; seats?: string | null; price?: string | null }>) {
  const [, m, d] = /(\d{1,2}\s?月)\s?(\d{1,2})/.exec(props.date ?? "") ?? []; // i18n-skip -- "16/1" is left as written: which one is the month is the reader's to know
  const n = Number(/\d+/.exec((props.seats ?? "").replace(/(\d)[,.](?=\d{3})/g, "$1"))?.[0]), drawn = n >= 1 && n <= 120 ? n : 0; // more than that is a texture, not seats
  const rows = ([["time", tr("时间"), props.time], ["place", tr("地点"), props.place], ["price", tr("票价"), props.price], ["seats", tr("座位"), props.seats]] as const).filter(([, , v]) => v);
  return (
    <section className="k-ticket" aria-label={txt(props.title)}>
      <p className="k-ticket-stub">
        {m && d ? <span aria-hidden="true" className="k-ticket-day num"><span>{m}</span><b>{d}</b></span> : null}
        <span className={m && d ? "k-sr" : "k-ticket-date"}>{txt(props.date)}</span>
      </p>
      <div className="k-ticket-body">
        <h3>{txt(props.title)}</h3>
        <dl>
          <div className={m && d ? undefined : "k-sr"}><dt>{tr("日期")}</dt><dd>{txt(props.date)}</dd></div>
          {rows.map(([k, label, v]) => <div key={k}><dt>{label}</dt><dd>{v}</dd></div>)}
        </dl>
        {drawn ? <span className="k-ticket-seats" aria-hidden="true">{Array.from({ length: drawn }, (_, i) => <i key={i} />)}</span> : null}
      </div>
    </section>
  );
}

/* ─────────────── DeliveryCutoff ─────────────── */
const hm = (s: string | null | undefined) => { const m = /^(\d{1,2}):(\d{2})$/.exec((s ?? "").trim()); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
export function DeliveryCutoff({ props }: Ctx<{ cutoff: string; shipDays?: number[] | null; leadDays?: number | null; note?: string | null; look?: "line" | "banner" | "card" | null }>) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const cut = hm(props.cutoff);
  const days = new Set(list(props.shipDays).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6));
  const ship = days.size ? days : new Set([1, 2, 3, 4, 5]);
  const lead = clamp(Math.round(typeof props.leadDays === "number" ? props.leadDays : 1), 0, 14);
  // without a cut-off time nothing can be worked out: the gap is shown, never a made-up time
  if (cut === null) return <p className="k-empty-note">{tr("截单时间还没填（例如 15:00）。")}</p>;
  // the next moment an order still goes out: today before the cut-off, else the next shipping day's cut-off
  const out = new Date(now); out.setSeconds(0, 0);
  const mins = now.getHours() * 60 + now.getMinutes();
  let add = ship.has(now.getDay()) && mins < cut ? 0 : 1;
  for (; add < 8 && !ship.has(new Date(now.getFullYear(), now.getMonth(), now.getDate() + add).getDay()); add++);
  out.setDate(now.getDate() + add); out.setHours(Math.floor(cut / 60), cut % 60);
  // arrival: lead shipping days after the day it goes out
  const arrive = new Date(out); for (let k = 0; k < lead; ) { arrive.setDate(arrive.getDate() + 1); if (ship.has(arrive.getDay())) k++; }
  const left = Math.max(0, Math.round((out.getTime() - now.getTime()) / 60000));
  const lang = UI_LANG;
  const day = (d: Date) => d.toLocaleDateString(lang, { weekday: "short", month: "numeric", day: "numeric" });
  const clock = props.cutoff.trim();
  const look = props.look ?? "line";
  const shipsToday = ship.has(now.getDay());
  const later = tr("现在下单，{out} 寄出，{date} 送到", { out: day(out), date: day(arrive) });
  const lines = add === 0
    ? { head: tr("今天 {time} 前下单，{date} 送到", { time: clock, date: day(arrive) }), left: tr("还剩 {h} 小时 {m} 分", { h: Math.floor(left / 60), m: left % 60 }) }
    : shipsToday
      ? { head: tr("今天的寄出时间（{time}）已过", { time: clock }), left: later }
      : { head: tr("今天不寄出"), left: later };
  return (
    <div className="k-ship" data-look={look}>
      <Icon name="shipping" />
      <p><b>{lines.head}</b><span className="num">{lines.left}</span>{props.note ? <small>{props.note}</small> : null}</p>
    </div>
  );
}

/* ─────────────── ProductZoom ─────────────── */
export function ProductZoom({ props }: Ctx<{ src?: string | null; alt?: string | null; ratio?: string | null; look?: "inline" | "lens" | "sheet" | null }>) {
  const [on, setOn] = useState(false);
  const [at, setAt] = useState({ x: 50, y: 50 });
  const stage = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const look = props.look ?? "inline";
  const ratio = RATIOS[props.ratio ?? ""] ?? "4 / 3";
  useEffect(() => { if (on) stage.current?.focus(); }, [on]);
  if (!props.src) return <p className="k-empty-note">{tr("这里放一张你的商品照片。")}</p>;
  const move = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: clamp(((e.clientX - r.left) / r.width) * 100, 0, 100), y: clamp(((e.clientY - r.top) / r.height) * 100, 0, 100) }); };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = 10, d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (d[e.key]) { e.preventDefault(); setAt((p) => ({ x: clamp(p.x + d[e.key][0], 0, 100), y: clamp(p.y + d[e.key][1], 0, 100) })); }
    if (e.key === "Escape") { setOn(false); opener.current?.focus(); }
  };
  return (
    <div className="k-zoom" data-look={look} data-on={on || undefined}>
      {/* the frame has its shape before the photo arrives, as BlurPhoto's does: the page under it does not jump */}
      <div className="k-zoom-frame" style={{ aspectRatio: ratio }}>
        <img src={props.src} alt={props.alt ?? ""} loading="lazy" />
        {on ? (
          // the same crop at twice the size (three times in the lens), a larger layer moved under the frame:
          // no scaling, so nothing moves beyond the frame
          <div ref={stage} className="k-zoom-stage" tabIndex={0} role="img" aria-label={tr("放大的照片：用方向键移动，Esc 关闭")}
            onPointerMove={move} onPointerDown={move} onKeyDown={keys}>
            <div className="k-zoom-layer" style={{ aspectRatio: ratio, backgroundImage: cssUrl(props.src), left: `${at.x}%`, top: `${at.y}%`, translate: `${-at.x}% ${-at.y}%` }} />
          </div>
        ) : null}
      </div>
      {on ? <p className="k-zoom-hint">{tr("拖动、移动鼠标或按方向键看别处")}</p> : null}
      <button ref={opener} type="button" className="k-btn" aria-pressed={on} onClick={() => setOn(!on)}>
        <Icon name={on ? "close" : "search"} />{on ? tr("收起") : tr("放大看")}
      </button>
    </div>
  );
}
