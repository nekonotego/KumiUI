/**
 * Second set of interaction components. Same motion rules as motion.tsx:
 * every movement answers an input (drag, hover, click, key) or a real data change (Ticker, LiveFeed);
 * springs settle without bounce; transform/opacity only; prefers-reduced-motion respected by MotionRoot.
 */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, LayoutGroup, Reorder, animate, motion, useDragControls, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useStateBinding } from "@json-render/react";
import { Icon } from "./icons";
import { Frame } from "./shared";
import { txt, uniqueBy } from "../lib/data";
import { AnimatedNumber, SPRING, useCalm } from "./motion";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P; children?: ReactNode };

/* ───────────────────────── Art: procedural cover, palette-aware ───────────────────────── */
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Flat geometric composition in the page's own role colors (no gradients, no glow). Stands in for images. */
const UNWRITTEN = new Set(["标题写在这里", "选项写在这里", "内容写在这里"].flatMap((x) => [x, trIn("engine")(x)])); // i18n-skip -- the gaps a block added by hand starts with
export function Art({ seed, label }: { seed: string; label?: string }) {
  // a card nobody has written yet says what goes here; a drawing would look like a picture already chosen
  if ([...UNWRITTEN].some((x) => seed.startsWith(x)) || seed === tr("修改前") || seed === tr("修改后")) return <span className="k-pic-gap">{tr("照片放在这里")}</span>;
  const h = hash(seed);
  const kind = h % 5;
  const r = (n: number) => ((h >> n) & 0xff) / 255;
  const ink = "var(--c-ink)";
  const sec = "var(--c-sec)";
  const tint = "var(--c-sec-tint)";
  const acc = "var(--c-acc)";
  const surf = "var(--c-surface)";
  let shapes: ReactNode;
  if (kind === 0)
    shapes = (
      <>
        <rect width="100" height="100" fill={sec} />
        <circle cx={30 + r(3) * 40} cy={40 + r(5) * 20} r="26" fill={tint} />
        <rect x="0" y="72" width="100" height="28" fill={ink} opacity=".9" />
        <circle cx={70 - r(7) * 20} cy="72" r="7" fill={acc} />
      </>
    );
  else if (kind === 1)
    shapes = (
      <>
        <rect width="100" height="100" fill={tint} />
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={i * 17 + 2} y={20 + ((h >> i) & 31)} width="12" height={80 - ((h >> i) & 31)} fill={i === (h % 6) ? acc : sec} />
        ))}
      </>
    );
  else if (kind === 2)
    shapes = (
      <>
        <rect width="100" height="100" fill={surf} />
        <path d="M0 100 A100 100 0 0 1 100 0 L100 100Z" fill={sec} />
        <path d="M30 100 A70 70 0 0 1 100 30 L100 100Z" fill={tint} />
        <circle cx={22 + r(9) * 12} cy={24 + r(4) * 10} r="10" fill={acc} />
      </>
    );
  else if (kind === 3)
    shapes = (
      <>
        <rect width="100" height="100" fill={ink} />
        {Array.from({ length: 4 }, (_, y) =>
          Array.from({ length: 4 }, (_, x) => {
            const on = (h >> (x + y * 4)) & 1;
            return <circle key={`${x}${y}`} cx={14 + x * 24} cy={14 + y * 24} r={on ? 9 : 4} fill={x === 2 && y === 1 ? acc : on ? sec : tint} />;
          }),
        )}
      </>
    );
  else
    shapes = (
      <>
        <rect width="100" height="100" fill={sec} />
        <rect x="10" y="10" width={40 + r(2) * 20} height="46" fill={surf} />
        <rect x="56" y="40" width="34" height="50" fill={tint} />
        <rect x="10" y="62" width="40" height="8" fill={acc} />
        <rect x="10" y="76" width="28" height="4" fill={ink} opacity=".7" />
      </>
    );
  return (
    <svg className="k-art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label ?? seed}>
      {shapes}
    </svg>
  );
}

/* ───────────────────────── SortableList ───────────────────────── */
type SItem = { id: string; label: string; meta?: string | null };
export function SortableList({ props }: Ctx<{ title: string; items: SItem[]; statePath?: string | null; hint?: string | null }>) {
  const [order, setOrder] = useStateBinding<string[]>(props.statePath ?? "/ui/order");
  const items = useMemo(() => uniqueBy(props.items, (i) => i.id), [props.items]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const ids = order && order.filter((x) => byId.has(x)).length === items.length ? order : items.map((i) => i.id);
  return (
    <Frame title={props.title} meta={props.hint ?? tr("拖动排序")}>
      <Reorder.Group axis="y" values={ids} onReorder={setOrder} className="k-sort">
        {ids.map((id, i) => (
          <SortRow
            key={id}
            id={id}
            item={byId.get(id)!}
            rank={i + 1}
            onMove={(d) => {
              const j = i + d;
              if (j < 0 || j >= ids.length) return;
              const next = [...ids];
              [next[i], next[j]] = [next[j], next[i]];
              setOrder(next);
            }}
          />
        ))}
      </Reorder.Group>
    </Frame>
  );
}
function SortRow({ id, item, rank, onMove }: { id: string; item: SItem; rank: number; onMove: (d: -1 | 1) => void }) {
  const ctl = useDragControls();
  return (
    <Reorder.Item value={id} dragListener={false} dragControls={ctl} className="k-sort-row" whileDrag={{ scale: 1.015, boxShadow: "0 8px 24px -12px rgb(0 0 0 / .35)", zIndex: 2 }} transition={SPRING}>
      <button
        type="button"
        className="k-sort-handle"
        onPointerDown={(e) => ctl.start(e)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") (e.preventDefault(), onMove(-1));
          if (e.key === "ArrowDown") (e.preventDefault(), onMove(1));
        }}
        aria-label={tr("调整「{label}」的顺序，用上下方向键", { label: item.label })}
      >
        <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden>
          {[3, 8, 13].map((y) => [2, 8].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.4" fill="currentColor" />))}
        </svg>
      </button>
      <motion.span key={rank} className="k-sort-rank num" initial={{ opacity: 0.2, y: -4 }} animate={{ opacity: 1, y: 0 }}>
        {rank}
      </motion.span>
      <span className="k-sort-label">{item.label}</span>
      {item.meta ? <span className="k-sort-meta">{item.meta}</span> : null}
    </Reorder.Item>
  );
}

/* ───────────────────────── SwipeDeck ───────────────────────── */
type Card = { title: string; body?: string | null; meta?: string | null; image?: string | null };
export function SwipeDeck({ props }: Ctx<{ title: string; items: Card[]; keepLabel?: string | null; skipLabel?: string | null }>) {
  const [i, setI] = useState(0);
  const [log, setLog] = useState<{ k: number; keep: boolean }[]>([]);
  const [, setDecisions] = useStateBinding<Record<string, boolean>>("/ui/deck");
  const [dir, setDir] = useState(0);
  const decide = (keep: boolean) => {
    if (i >= props.items.length) return;
    setDir(keep ? 1 : -1);
    const next = [...log, { k: i, keep }];
    setLog(next);
    setDecisions(Object.fromEntries(next.map((d) => [props.items[d.k].title, d.keep])));
    setI(i + 1);
  };
  const undo = () => {
    const last = log.at(-1);
    if (!last) return;
    setDir(0);
    setLog(log.slice(0, -1));
    setI(last.k);
  };
  const kept = log.filter((d) => d.keep).length;
  return (
    <Frame title={props.title} meta={tr("{i} / {n} · 保留 {kept}", { i: Math.min(i, props.items.length), n: props.items.length, kept })}>
      <div className="k-deck" tabIndex={0} onKeyDown={(e) => (e.key === "ArrowRight" ? decide(true) : e.key === "ArrowLeft" ? decide(false) : e.key === "z" ? undo() : null)}>
        <div className="k-deck-stage">
          <AnimatePresence custom={dir}>
            {props.items
              .slice(i, i + 3)
              .reverse()
              .map((c, j, arr) => {
                const depth = arr.length - 1 - j;
                return <DeckCard key={i + depth} card={c} depth={depth} onDecide={decide} />;
              })}
          </AnimatePresence>
          {i >= props.items.length ? (
            <motion.div className="k-deck-done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
              <Icon name="done" size={22} />
              <b>{tr("看完了")}</b>
              <span>{tr("保留 {kept} 个，跳过 {skipped} 个", { kept, skipped: log.length - kept })}</span>
            </motion.div>
          ) : null}
        </div>
        <div className="k-deck-actions">
          <button className="k-btn" onClick={() => decide(false)} disabled={i >= props.items.length}>
            <Icon name="close" size={14} /> {props.skipLabel ?? tr("跳过")}
          </button>
          <button className="k-iconbtn" aria-label={tr("撤销")} onClick={undo} disabled={!log.length}>
            <Icon name="refresh" size={14} />
          </button>
          <button className="k-btn primary" onClick={() => decide(true)} disabled={i >= props.items.length}>
            <Icon name="check" size={14} /> {props.keepLabel ?? tr("保留")}
          </button>
        </div>
      </div>
    </Frame>
  );
}
function DeckCard({ card, depth, onDecide }: { card: Card; depth: number; onDecide: (keep: boolean) => void }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-10, 10]);
  const keepO = useTransform(x, [20, 110], [0, 1]);
  const skipO = useTransform(x, [-110, -20], [1, 0]);
  const top = depth === 0;
  return (
    <motion.article
      className="k-deck-card"
      style={{ x, rotate, zIndex: 10 - depth }}
      initial={{ scale: 0.94, y: 14, opacity: 0 }}
      animate={{ scale: 1 - depth * 0.04, y: depth * 10, opacity: 1 }}
      variants={{ gone: (d: number) => ({ x: d === 0 ? 0 : d * 420, opacity: 0, rotate: d * 14, transition: { duration: 0.28, ease: [0.2, 0, 0, 1] } }) }}
      exit="gone"
      transition={SPRING}
      drag={top ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragEnd={(_, info) => {
        if (info.offset.x > 110 || info.velocity.x > 600) onDecide(true);
        else if (info.offset.x < -110 || info.velocity.x < -600) onDecide(false);
      }}
    >
      <div className="k-deck-img">{card.image ? <img src={card.image} alt="" draggable={false} /> : <Art seed={card.title} />}</div>
      <div className="k-deck-body">
        <b>{card.title}</b>
        {card.body ? <p>{card.body}</p> : null}
        {card.meta ? <span className="num">{card.meta}</span> : null}
      </div>
      {top ? (
        <>
          <motion.span className="k-deck-stamp keep" style={{ opacity: keepO }}>
            {tr("保留")}
          </motion.span>
          <motion.span className="k-deck-stamp skip" style={{ opacity: skipO }}>
            {tr("跳过")}
          </motion.span>
        </>
      ) : null}
    </motion.article>
  );
}

/* ───────────────────────── CompareSlider ───────────────────────── */
type Side = { label: string; image?: string | null; seed?: string | null };
export function CompareSlider({ props, children }: Ctx<{ title?: string | null; before: Side; after: Side; start?: number | null }>) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(props.start ?? 50);
  const sp = useSpring(pos, { stiffness: 500, damping: 50 });
  useEffect(() => {
    sp.set(pos);
  }, [pos, sp]);
  const clip = useTransform(sp, (v) => `inset(0 ${100 - v}% 0 0)`);
  const left = useTransform(sp, (v) => `${v}%`);
  const kids = Array.isArray(children) ? children : children ? [children] : [];
  const at = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    setPos(Math.max(0, Math.min(100, ((clientX - r.left) / r.width) * 100)));
  };
  const face = (s: Side, k: number) => (kids[k] ? kids[k] : s.image ? <img src={s.image} alt="" draggable={false} /> : <Art seed={s.seed ?? s.label} label={s.label} />);
  return (
    <section className="k-compare">
      {props.title ? <h2 className="k-frame-title" style={{ padding: "0 0 8px" }}>{props.title}</h2> : null}
      <div
        ref={ref}
        className="k-cmp-stage"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          at(e.clientX);
        }}
        onPointerMove={(e) => e.buttons === 1 && at(e.clientX)}
      >
        <div className="k-cmp-face">{face(props.after, 1)}</div>
        <motion.div className="k-cmp-face" style={{ clipPath: clip }}>
          {face(props.before, 0)}
        </motion.div>
        <span className="k-cmp-tag l">{props.before.label}</span>
        <span className="k-cmp-tag r">{props.after.label}</span>
        <motion.div className="k-cmp-line" style={{ left }}>
          <button
            className="k-cmp-knob"
            role="slider"
            aria-label={tr("拖动对比")}
            aria-valuenow={Math.round(pos)}
            aria-valuemin={0}
            aria-valuemax={100}
            onKeyDown={(e) => (e.key === "ArrowLeft" ? setPos((p) => Math.max(0, p - 5)) : e.key === "ArrowRight" ? setPos((p) => Math.min(100, p + 5)) : null)}
          >
            <Icon name="prev" size={12} />
            <Icon name="next" size={12} />
          </button>
        </motion.div>
      </div>
    </section>
  );
}

/* ───────────────────────── Dock ───────────────────────── */
type DItem = { label: string; value: string; icon: string; badge?: number | null };
export function Dock({ props }: Ctx<{ items: DItem[]; statePath?: string | null }>) {
  const mx = useMotionValue(Infinity);
  const [value, setValue] = useStateBinding<string>(props.statePath ?? "/ui/dock");
  const cur = value ?? props.items[0]?.value;
  return (
    <div className="k-dock-wrap">
      <motion.nav className="k-dock" onPointerMove={(e) => e.pointerType === "mouse" && mx.set(e.clientX)} onPointerLeave={() => mx.set(Infinity)} aria-label={tr("快捷栏")}>
        {props.items.slice(0, 9).map((it, _i) => (
          <DockIcon key={`${it.value}-${_i}`} it={it} mx={mx} on={it.value === cur} onClick={() => setValue(it.value)} />
        ))}
      </motion.nav>
    </div>
  );
}
function DockIcon({ it, mx, on, onClick }: { it: DItem; mx: MotionValue<number>; on: boolean; onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const dist = useTransform(mx, (v) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? v - (r.left + r.width / 2) : Infinity;
  });
  const size = useSpring(useTransform(dist, [-120, 0, 120], [40, 60, 40]), { stiffness: 380, damping: 36 });
  const [tip, setTip] = useState(false);
  return (
    <motion.button ref={ref} className="k-dock-item" data-on={on || undefined} style={{ width: size, height: size }} onClick={onClick} onHoverStart={() => setTip(true)} onHoverEnd={() => setTip(false)} onFocus={() => setTip(true)} onBlur={() => setTip(false)} aria-label={it.badge ? `${it.label} ${it.badge}` : it.label} aria-pressed={on}>
      <Icon name={it.icon} size={18} />
      {it.badge ? <span className="k-dock-badge num">{it.badge}</span> : null}
      <AnimatePresence>
        {tip ? (
          <motion.span className="k-dock-tip" initial={{ opacity: 0, y: 4, x: "-50%" }} animate={{ opacity: 1, y: 0, x: "-50%" }} exit={{ opacity: 0, y: 2, x: "-50%" }}>
            {it.label}
          </motion.span>
        ) : null}
      </AnimatePresence>
      {on ? <motion.span layoutId="dock-dot" className="k-dock-dot" transition={SPRING} /> : null}
    </motion.button>
  );
}

/* ───────────────────────── Ticker (live quotes) ───────────────────────── */
type Quote = { symbol: string; name?: string | null; price: number };
export function Ticker({ props }: Ctx<{ title: string; items: Quote[]; live?: boolean | null; currency?: string | null }>) {
  const [live, setLive] = useState(props.live ?? true);
  const [rows, setRows] = useState(() => props.items.map((q) => {
      // seed a plausible recent path that ends at the given price
      const hist: number[] = [q.price];
      for (let k = 0; k < 23; k++) hist.unshift(hist[0] * (1 - (Math.sin(q.price + k * 0.45) + Math.sin(q.price * 3 + k * 1.3) * 0.4) * 0.003));
      return { ...q, open: hist[0], hist, flash: 0 };
    }));
  useEffect(() => {
    if (!live) return;
    const t = setInterval(() => {
      setRows((rs) =>
        rs.map((r) => {
          if (Math.random() < 0.45) return { ...r, flash: 0 };
          const p = Math.max(0.01, r.price * (1 + (Math.random() - 0.49) * 0.006));
          return { ...r, price: p, hist: [...r.hist.slice(1), p], flash: p > r.price ? 1 : -1 };
        }),
      );
    }, 1400);
    return () => clearInterval(t);
  }, [live]);
  const f2 = (n: number | null | undefined) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—");
  return (
    <Frame
      title={props.title}
      meta={
        <button className="k-live" data-on={live || undefined} onClick={() => setLive(!live)}>
          <i />
          {live ? tr("实时") : tr("已暂停")}
        </button>
      }
    >
      <ul className="k-ticker">
        {rows.map((r, ri) => {
          const chg = (r.price - r.open) / r.open;
          const lo = Math.min(...r.hist);
          const hi = Math.max(...r.hist);
          const pts = r.hist.map((v, i) => `${(i / (r.hist.length - 1)) * 60},${hi === lo ? 10 : 18 - ((v - lo) / (hi - lo)) * 16}`).join(" ");
          return (
            <li key={`${r.symbol}-${ri}`}>
              <span className="k-tk-sym">
                <b>{r.symbol}</b>
                {r.name ? <small>{r.name}</small> : null}
              </span>
              <svg width="60" height="20" aria-hidden>
                <polyline points={pts} fill="none" stroke={chg >= 0 ? "var(--pos)" : "var(--neg)"} strokeWidth="1.4" />
              </svg>
              <motion.span key={r.hist.at(-1)} className="k-tk-px num" initial={{ backgroundColor: r.flash ? `color-mix(in srgb, var(${r.flash > 0 ? "--pos" : "--neg"}) 22%, transparent)` : "rgba(0,0,0,0)" }} animate={{ backgroundColor: "rgba(0,0,0,0)" }} transition={{ duration: 0.9 }}>
                <AnimatedNumber value={r.price} format={f2} />
              </motion.span>
              <span className="k-tk-chg num" style={{ color: chg >= 0 ? "var(--pos)" : "var(--neg)" }}>
                {Number.isFinite(chg) ? `${chg >= 0 ? "+" : ""}${(chg * 100).toFixed(2)}%` : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/* ───────────────────────── GoalRing ───────────────────────── */
type Goal = { label: string; value: number; target: number; unit?: string | null };
export function GoalRing({ props }: Ctx<{ title: string; items: Goal[] }>) {
  const items = props.items.slice(0, 3);
  const tones = ["var(--c-acc)", "var(--c-sec)", "var(--c-ink)"];
  const [hover, setHover] = useState<number | null>(null);
  return (
    <Frame title={props.title}>
      <div className="k-rings">
        <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden>
          {items.map((g, i) => {
            const r = 52 - i * 14;
            const pct = Math.min(1, g.value / (g.target || 1));
            return (
              <g key={`${g.label}-${i}`} transform="rotate(-90 60 60)" opacity={hover === null || hover === i ? 1 : 0.3} style={{ transition: "opacity var(--dur-2) var(--ease)" }}>
                <circle cx="60" cy="60" r={r} fill="none" stroke="var(--n-100)" strokeWidth="10" />
                <motion.circle cx="60" cy="60" r={r} fill="none" stroke={tones[i]} strokeWidth="10" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: pct }} transition={{ duration: 0.9, ease: [0.2, 0, 0, 1], delay: i * 0.08 }} />
              </g>
            );
          })}
        </svg>
        <ul>
          {items.map((g, i) => (
            <li key={`${g.label}-${i}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <i style={{ background: tones[i] }} />
              <span>{g.label}</span>
              <b className="num">
                <AnimatedNumber value={Math.round((g.value / (g.target || 1)) * 100)} format={(n) => `${Math.round(n)}%`} />
              </b>
              <small className="num">
                {txt(g.value == null ? null : Number(g.value).toLocaleString())} / {txt(g.target == null ? null : Number(g.target).toLocaleString())}
                {g.unit ?? ""}
              </small>
            </li>
          ))}
        </ul>
      </div>
    </Frame>
  );
}

/* ───────────────────────── LiveFeed ───────────────────────── */
type Ev = { actor: string; action: string; target?: string | null; icon?: string | null };
export function LiveFeed({ props }: Ctx<{ title: string; items: Ev[]; live?: boolean | null; limit?: number | null }>) {
  const limit = props.limit ?? 6;
  const [live, setLive] = useState(props.live ?? true);
  const seq = useRef(0);
  const stamp = () => new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const [list, setList] = useState(() => props.items.slice(0, Math.min(3, limit)).map((e) => ({ ...e, id: seq.current++, at: stamp() })));
  useEffect(() => {
    if (!live || !props.items.length) return;
    const t = setInterval(() => {
      const e = props.items[seq.current % props.items.length];
      setList((l) => [{ ...e, id: seq.current++, at: stamp() }, ...l].slice(0, limit));
    }, 2600);
    return () => clearInterval(t);
  }, [live, props.items, limit]);
  return (
    <Frame
      title={props.title}
      meta={
        <button className="k-live" data-on={live || undefined} onClick={() => setLive(!live)}>
          <i />
          {live ? tr("实时") : tr("已暂停")}
        </button>
      }
    >
      <ul className="k-feed">
        <AnimatePresence initial={false}>
          {list.map((e) => (
            <motion.li key={e.id} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING}>
              <span className="k-feed-ic">
                <Icon name={e.icon ?? "notify"} size={14} />
              </span>
              <span className="k-feed-tx">
                <b>{e.actor}</b> {e.action} {e.target ? <b>{e.target}</b> : null}
              </span>
              <time className="num">{e.at}</time>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </Frame>
  );
}

/* ───────────────────────── Inbox (master–detail) ───────────────────────── */
type Mail = { id: string; from: string; subject: string; preview: string; time: string; tag?: string | null; body?: string | null };
export function Inbox({ props }: Ctx<{ title: string; items: Mail[] }>) {
  const all = useMemo(() => uniqueBy(props.items, (m) => m.id), [props.items]);
  const [sel, setSel] = useState(all[0]?.id);
  const [read, setRead] = useState<Set<string>>(() => new Set(all[0] ? [all[0].id] : []));
  const [done, setDone] = useState<Set<string>>(new Set());
  const list = all.filter((m) => !done.has(m.id));
  const cur = list.find((m) => m.id === sel) ?? list[0];
  const open = (id: string) => {
    setSel(id);
    setRead((r) => new Set(r).add(id));
  };
  const move = (d: number) => {
    const i = list.findIndex((m) => m.id === cur?.id);
    const n = list[i + d];
    if (n) open(n.id);
  };
  const archive = () => {
    if (!cur) return;
    const i = list.findIndex((m) => m.id === cur.id);
    setDone((s) => new Set(s).add(cur.id));
    const n = list[i + 1] ?? list[i - 1];
    if (n) open(n.id);
  };
  const paneId = useId();
  return (
    <Frame title={props.title} meta={tr("{n} 封未读 · J/K 上下 · E 归档", { n: list.filter((m) => !read.has(m.id)).length })} flush>
      <div className="k-inbox" tabIndex={0} onKeyDown={(e) => (e.key === "j" ? move(1) : e.key === "k" ? move(-1) : e.key === "e" ? archive() : null)}>
        <ul className="k-inbox-list">
          <LayoutGroup>
            <AnimatePresence initial={false}>
              {list.map((m) => (
                <motion.li key={m.id} layout exit={{ opacity: 0, x: -40, transition: { duration: 0.2 } }} transition={SPRING}>
                  <button onClick={() => open(m.id)} aria-controls={paneId} aria-current={m.id === cur?.id ? "true" : undefined} data-on={m.id === cur?.id || undefined} data-unread={!read.has(m.id) || undefined}>
                    {m.id === cur?.id ? <motion.span layoutId="inbox-sel" className="k-inbox-sel" transition={SPRING} /> : null}
                    <span className="k-inbox-top">
                      <b>{txt(m.from, tr("（未知发件人）"))}</b>
                      <time className="num">{m.time}</time>
                    </span>
                    <span className="k-inbox-subj">{txt(m.subject, tr("（无主题）"))}</span>
                    <span className="k-inbox-prev">{m.preview}</span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </LayoutGroup>
        </ul>
        <div className="k-inbox-detail" id={paneId} aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            {cur ? (
              <motion.article key={cur.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={{ duration: 0.18 }}>
                <header>
                  <h3>{cur.subject}</h3>
                  {cur.tag ? <span className="k-pill">{cur.tag}</span> : null}
                </header>
                <p className="k-inbox-from">
                  {cur.from} · {cur.time}
                </p>
                <p>{cur.body ?? cur.preview}</p>
                <div className="k-inbox-actions">
                  <button className="k-btn primary">{tr("回复")}</button>
                  <button className="k-btn" onClick={archive}>
                    <Icon name="done" size={14} /> {tr("归档")}
                  </button>
                </div>
              </motion.article>
            ) : (
              <motion.p key="empty" className="k-empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                {tr("全部处理完了")}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Frame>
  );
}

/* ───────────────────────── ExpandGrid (shared-element transition) ───────────────────────── */
type Tile = { title: string; caption?: string | null; meta?: string | null; image?: string | null; body?: string | null };
export function ExpandGrid({ props }: Ctx<{ title?: string | null; items: Tile[] }>) {
  const calm = useCalm();
  const [open, setOpen] = useState<number | null>(null);
  const uid = useMemo(() => Math.random().toString(36).slice(2, 7), []);
  useEffect(() => {
    if (open === null) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  const cur = open === null ? null : props.items[open];
  return (
    <section className="k-xgrid-wrap">
      {props.title ? <h2 className="k-frame-title" style={{ padding: "0 0 8px" }}>{props.title}</h2> : null}
      <div className="k-xgrid">
        {props.items.map((t, i) => (
          <motion.button key={t.title + i} layoutId={`${uid}-${i}`} className="k-xtile" onClick={() => setOpen(i)} whileHover={calm ? undefined : { y: -3 }} transition={SPRING} style={{ visibility: open === i ? "hidden" : "visible" }}>
            <motion.div layoutId={`${uid}-img-${i}`} className="k-xtile-img">
              {t.image ? <img src={t.image} alt="" /> : <Art seed={t.title} />}
            </motion.div>
            <span className="k-xtile-t">
              <b>{t.title}</b>
              {t.meta ? <small className="num">{t.meta}</small> : null}
            </span>
          </motion.button>
        ))}
      </div>
      <AnimatePresence>
        {cur ? (
          <motion.div className="k-xover" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(null)}>
            <motion.article layoutId={`${uid}-${open}`} className="k-xcard" onClick={(e) => e.stopPropagation()} transition={SPRING}>
              <motion.div layoutId={`${uid}-img-${open}`} className="k-xcard-img">
                {cur.image ? <img src={cur.image} alt="" /> : <Art seed={cur.title} />}
              </motion.div>
              <motion.div className="k-xcard-body" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }} exit={{ opacity: 0 }}>
                <h3>{cur.title}</h3>
                {cur.caption ? <p className="k-xcard-cap">{cur.caption}</p> : null}
                {cur.body ? <p>{cur.body}</p> : null}
                <div className="k-inbox-actions">
                  <button className="k-btn primary" data-export-skip="file">{tr("使用这个")}</button>
                  <button className="k-btn" onClick={() => setOpen(null)}>
                    {tr("关闭")}
                  </button>
                </div>
              </motion.div>
              <button className="k-iconbtn k-xcard-x" aria-label={tr("关闭")} onClick={() => setOpen(null)}>
                <Icon name="close" />
              </button>
            </motion.article>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

/* ───────────────────────── SettingsList (springy switches) ───────────────────────── */
type Setting = { key: string; label: string; detail?: string | null; on?: boolean | null };
export function SettingsList({ props }: Ctx<{ title: string; items: Setting[] }>) {
  const [state, setState] = useStateBinding<Record<string, boolean>>("/ui/settings");
  const val = (s: Setting) => state?.[s.key] ?? !!s.on;
  return (
    <Frame title={props.title}>
      <ul className="k-settings">
        {props.items.map((s, _i) => {
          const on = val(s);
          return (
            <li key={`${s.key}-${_i}`}>
              <span>
                <b>{txt(s.label, tr("未命名设置"))}</b>
                {s.detail ? <small>{s.detail}</small> : null}
              </span>
              <button role="switch" aria-checked={on} aria-label={txt(s.label, tr("未命名设置"))} className="k-sw" data-on={on || undefined} onClick={() => setState({ ...(state ?? {}), [s.key]: !on })}>
                <motion.i layout transition={SPRING} />
              </button>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/* count-up used by home page */
export function useCountUp(to: number) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const c = animate(0, to, { duration: 0.8, ease: [0.2, 0, 0, 1], onUpdate: setV });
    return () => c.stop();
  }, [to]);
  return v;
}
