/**
 * Showcase effects (tier "showcase": a person can add them, the composer never does, and the page check still
 * reports them as looks that read as a template). They are here because people ask for them by name; each one keeps
 * what makes it safe: real text under a gradient, the system pointer under a cursor ring, nothing that moves under
 * reduced motion or at the quiet level, and no content that exists only on hover.
 *
 *   GradientHeadline  MagneticButton  GlowCard  CursorArea  RevealList  ParallaxBand
 * The seventh, clear glass, is a material in theme/surface.ts.
 */
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Icon } from "./icons";
import { txt } from "../lib/data";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };
const list = <T,>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v.filter((x) => x != null) : []);
/** false under reduced motion, at the quiet motion level, and on devices without a fine pointer when `pointer` is asked */
function useMotion(ref: { current: HTMLElement | null }, pointer = false): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el || typeof matchMedia !== "function") return;
    const quiet = getComputedStyle(el).getPropertyValue("--k-motion").trim() === "quiet";
    setOk(!quiet && !matchMedia("(prefers-reduced-motion: reduce)").matches && (!pointer || matchMedia("(pointer: fine)").matches));
  }, [ref, pointer]);
  return ok;
}

export function GradientHeadline({ props }: Ctx<{ text: string; sub?: string | null }>) {
  return (<div className="k-gradh"><h2><span>{txt(props.text)}</span></h2>{props.sub ? <p>{props.sub}</p> : null}</div>);
}

export function GlowCard({ props }: Ctx<{ title: string; body?: string | null; action?: string | null }>) {
  const [done, setDone] = useState(false);
  return (
    <section className="k-glow">
      <h3>{txt(props.title)}</h3>
      {props.body ? <p>{props.body}</p> : null}
      {props.action ? <button className="k-btn primary" onClick={() => setDone(true)}>{props.action}</button> : null}
      {done ? <span className="k-glow-ok" role="status"><Icon name="done" />{tr("收到")}</span> : null}
    </section>
  );
}

export function MagneticButton({ props }: Ctx<{ label: string; icon?: string | null }>) {
  const ref = useRef<HTMLButtonElement>(null);
  const on = useMotion(ref, true);
  const [d, setD] = useState<[number, number]>([0, 0]);
  const [n, setN] = useState(0);
  // the button leans at most 8px toward the pointer; its hit area (the wrapper) does not move
  const move = (e: PointerEvent<HTMLSpanElement>) => { if (!on) return; const r = e.currentTarget.getBoundingClientRect(); const x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2); setD([Math.max(-1, Math.min(1, x)) * 8, Math.max(-1, Math.min(1, y)) * 8]); };
  return (
    <span className="k-magnet" onPointerMove={move} onPointerLeave={() => setD([0, 0])}>
      <button ref={ref} className="k-btn primary lg" style={{ transform: `translate(${d[0]}px, ${d[1]}px)` }} onClick={() => setN((x) => x + 1)}>{props.icon ? <Icon name={props.icon} /> : null}{props.label}</button>
      {n ? <span className="k-magnet-n num" role="status">{tr("点了 {n} 次", { n })}</span> : null}
    </span>
  );
}

export function CursorArea({ props }: Ctx<{ title: string; text?: string | null; label?: string | null }>) {
  const ref = useRef<HTMLDivElement>(null);
  const on = useMotion(ref, true);
  const [p, setP] = useState<[number, number] | null>(null);
  return (
    <div ref={ref} className="k-cursor" onPointerMove={(e) => { if (!on) return; const r = e.currentTarget.getBoundingClientRect(); setP([e.clientX - r.left, e.clientY - r.top]); }} onPointerLeave={() => setP(null)}>
      <h3>{txt(props.title)}</h3>
      {props.text ? <p>{props.text}</p> : null}
      {/* decoration only: the system pointer stays, and the label is also written above for everyone else */}
      {on && p ? <span className="k-cursor-ring" aria-hidden style={{ transform: `translate(${p[0]}px, ${p[1]}px)` }}>{props.label ?? ""}</span> : null}
    </div>
  );
}

export function RevealList({ props }: Ctx<{ title?: string | null; items: { title: string; body?: string | null }[] }>) {
  const ref = useRef<HTMLDivElement>(null);
  const on = useMotion(ref);
  const [seen, setSeen] = useState<Set<number>>(new Set());
  const items = list(props.items).filter((x) => x.title != null).slice(0, 24);
  useEffect(() => {
    if (!on || !ref.current || typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver((es) => { const hit = es.filter((e) => e.isIntersecting).map((e) => Number((e.target as HTMLElement).dataset.i)); if (hit.length) setSeen((s) => new Set([...s, ...hit])); }, { threshold: 0.2 });
    ref.current.querySelectorAll("[data-i]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [on, items.length]);
  return (
    <div ref={ref} className="k-reveal">
      {props.title ? <h2 className="k-section-title">{props.title}</h2> : null}
      <ol>
        {/* without motion every item is simply there; an item is never left invisible waiting for a scroll that may not come */}
        {items.map((it, i) => <li key={`${it.title}-${i}`} data-i={i} data-wait={on && !seen.has(i) || undefined}><b>{txt(it.title)}</b>{it.body ? <span>{it.body}</span> : null}</li>)}
      </ol>
    </div>
  );
}

export function ParallaxBand({ props }: Ctx<{ title: string; text?: string | null }>) {
  const ref = useRef<HTMLDivElement>(null);
  const on = useMotion(ref);
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const tick = () => { raf = 0; const r = ref.current?.getBoundingClientRect(); if (!r) return; const mid = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; setT(Math.max(-1, Math.min(1, mid))); };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick(); window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => { window.removeEventListener("scroll", onScroll, { capture: true } as never); if (raf) cancelAnimationFrame(raf); };
  }, [on]);
  // three layers, the farthest moves least; at most 24px either way
  return (
    <section ref={ref} className="k-para">
      {[8, 16, 24].map((amp, i) => <i key={i} aria-hidden data-layer={i} style={{ transform: `translateY(${(t * amp).toFixed(1)}px)` }} />)}
      <div><h2>{txt(props.title)}</h2>{props.text ? <p>{props.text}</p> : null}</div>
    </section>
  );
}
