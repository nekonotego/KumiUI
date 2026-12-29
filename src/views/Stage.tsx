/**
 * One component on its own stage. It wears a style pack, material and all, and stands in the middle of a frame that is
 * the same size for every component. While nobody is at it a drawn hand works it; it is then only a picture (`inert`, hidden
 * from screen readers), so nothing takes the focus, scrolls the page or is read out. A pointer over it, or its "try it"
 * button, hands it over.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { defs } from "../catalog/defs";
import type { Spec } from "../engine/spec";
import { STYLES, styleVars } from "../theme/styles";
import { ensureFonts } from "../theme/type";
import { ZH } from "./galleryCopy";
import { BLOT, showOf, type Play } from "./galleryStage";
import { trIn } from "../i18n/ui";
const tr = trIn("gallery");

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** as a person would: the framework listens for the native setter plus the event */
function setValue(el: HTMLInputElement | HTMLTextAreaElement, v: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set?.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
const shown = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };

async function perform(step: Play, turn: number, set: HTMLElement, moveTo: (el: Element, dx?: number) => Promise<void>, press: () => Promise<void>, live: () => boolean) {
  if ("press" in step) {
    const all = [...set.querySelectorAll<HTMLElement>(step.press)].filter((e) => shown(e) && !(e as HTMLButtonElement).disabled); if (!all.length) return;
    const el = all[turn % all.length]!; await moveTo(el); if (live()) await press(); if (live()) el.click(); // the person may have taken over in the meantime
  } else if ("slide" in step) {
    const el = set.querySelector<HTMLInputElement>(step.slide); if (!el) return;
    const min = Number(el.min || 0), max = Number(el.max || 100), from = Number(el.value), to = min + (max - min) * (turn % 2 ? 0.3 : 0.72);
    await moveTo(el, (from - min) / (max - min || 1)); if (live()) await press();
    for (let i = 1; i <= 24 && live(); i++) { setValue(el, String(Math.round(from + ((to - from) * i) / 24))); await wait(24); }
    if (live()) await moveTo(el, (to - min) / (max - min || 1));
  } else {
    const boxes = [...set.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(step.type)].filter(shown); if (!boxes.length) return;
    await moveTo(boxes[0]!); if (live()) await press(); if (!live()) return;
    const split = boxes.length > 1; // one box per character
    for (const b of boxes) if (b.value) setValue(b, "");
    for (let i = 0; i < step.text.length && live(); i++) { setValue(split ? boxes[Math.min(i, boxes.length - 1)]! : boxes[0]!, split ? step.text[i]! : step.text.slice(0, i + 1)); await wait(120); }
  }
}

export function Stage({ type, wide, spec, density, playing, order, onUse }: { type: string; wide: boolean; spec: () => Spec; density: string; playing: boolean; order: number; onUse: () => void }) {
  const show = showOf(type), pack = STYLES.find((x) => x.id === show.pack)!, zh = ZH[type], name = zh?.title ?? type;
  const { registry } = getRegistries();
  const box = useRef<HTMLDivElement>(null), set = useRef<HTMLDivElement>(null), hand = useRef<HTMLSpanElement>(null), wake = useRef(false);
  const [near, setNear] = useState(false), [seen, setSeen] = useState(false), [awake, setAwake] = useState(false), [note, setNote] = useState(false);
  const [made] = useState(spec);

  useEffect(() => {
    const el = box.current!; if (typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const a = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); a.disconnect(); } }, { rootMargin: "600px 0px" });
    const b = new IntersectionObserver(([e]) => setSeen(e.intersectionRatio >= 0.6), { threshold: [0, 0.6] });
    a.observe(el); b.observe(el); return () => { a.disconnect(); b.disconnect(); };
  }, []);
  useEffect(() => { if (near) ensureFonts(pack.type); }, [near, pack]);

  // the component keeps its own proportions: a page-wide block is drawn at page width, a tall one is drawn smaller
  useEffect(() => {
    if (!near) return;
    const fit = () => {
      const b = box.current, s = set.current; if (!b || !s) return;
      const w = b.clientWidth, h = b.clientHeight;
      if (show.page) { s.style.zoom = String(w / show.page); return; }
      s.style.zoom = "1"; const tall = s.scrollHeight; s.style.zoom = String(show.small ? Math.min(1.5, (w - 56) / s.scrollWidth, (h - 56) / tall) : Math.min(1, Math.max(0.62, (h - 56) / tall)));
    };
    fit(); const later = setTimeout(fit, 700), ro = new ResizeObserver(fit); ro.observe(box.current!); return () => { clearTimeout(later); ro.disconnect(); };
  }, [near, show]);

  useEffect(() => {
    const steps = show.play; if (!steps || !near || !seen || !playing || awake || note) return;
    let on = true; const live = () => on, h = hand.current!;
    const moveTo = async (el: Element, at = 0.5) => {
      const b = box.current!.getBoundingClientRect(), r = el.getBoundingClientRect();
      h.style.opacity = "1"; h.style.translate = `${Math.round(r.left - b.left + r.width * at)}px ${Math.round(r.top - b.top + r.height * 0.6)}px`; await wait(620);
    };
    const press = async () => { h.dataset.down = ""; await wait(140); delete h.dataset.down; };
    void (async () => { await wait(500 + (order % 5) * 420); for (let turn = 1; on; turn++) { for (const s of steps) if (on && set.current) await perform(s, turn, set.current, moveTo, press, live); await wait(1700); } })();
    return () => { on = false; h.style.opacity = "0"; delete h.dataset.down; };
  }, [near, seen, playing, awake, note, show, order]);

  const leave = () => { wake.current = false; setTimeout(() => { if (!wake.current && !box.current?.contains(document.activeElement) && !box.current?.matches(":hover")) setAwake(false); /* a hand still on it keeps it awake, wherever the focus went */ }, 1500); };
  return (
    <article className="gl-card" data-wide={wide || undefined}>
      <div className="gl-stage" ref={box} onPointerEnter={() => { wake.current = true; setAwake(true); }} onPointerLeave={leave} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) leave(); }}>
        <div className="gl-demo k-theme" style={{ ...styleVars(pack), ...(BLOT.has(pack.id) ? { "--font-display": "var(--font-ui)" } : {}) } as CSSProperties} data-astryx-theme="stone" data-density={density}>
          <div className="k-site" data-kstyle={pack.id}>
            <div className="k-site-ground" aria-hidden="true" />
            <div className="gl-scroll" data-awake={(awake && !note) || undefined} {...(awake && !note ? { tabIndex: 0, role: "region", "aria-label": name } : {})}>
            <div className={show.page ? "gl-page" : "k-section gl-one"} data-small={show.small || undefined} data-top={show.top || undefined} data-pad={show.pad || undefined} ref={set} inert={!awake || note} aria-hidden={!awake || note || undefined}>
              {near ? <MotionRoot><JSONUIProvider registry={registry} initialState={made.state}><Renderer spec={made as any} registry={registry} /></JSONUIProvider></MotionRoot> : null}
            </div>
            </div>
          </div>
        </div>
        <span className="gl-hand" ref={hand} aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 3l14 8.2-6.2 1.6L9.6 19z" /></svg></span>
        {awake || note ? null : <button type="button" className="gl-try" onClick={() => { wake.current = true; setAwake(true); requestAnimationFrame(() => requestAnimationFrame(() => (set.current?.querySelector<HTMLElement>("button, input, select, textarea, a[href], [tabindex='0']") ?? set.current?.parentElement)?.focus())); }}>{tr("动手试“{name}”", { name })}</button>}
        {note ? <dl className="gl-note" id={`gl-n-${type}`}>
          <dt>{tr("用处")}</dt><dd>{zh?.use ?? defs[type].meta.useWhen}</dd>
          <dt>{tr("别用在")}</dt><dd>{zh?.avoid ?? defs[type].meta.avoidWhen}</dd>
          {zh?.tryIt ? <><dt>{tr("试试看")}</dt><dd>{zh.tryIt}</dd></> : null}
          {defs[type].meta.tier === "showcase" ? <><dt>{tr("展示用")}</dt><dd>{tr("AI 生成页面时默认不选这个组件；需要时在编辑器里手动加")}</dd></> : null}
        </dl> : null}
      </div>
      <header className="gl-head">
        <h2>{name}<span className="gl-type">{type} · {pack.name}</span></h2>
        <button type="button" className="gl-act" aria-expanded={note} aria-controls={`gl-n-${type}`} aria-label={tr("“{name}”什么时候用", { name })} onClick={() => setNote(!note)}>{tr("说明")}</button>
        <button type="button" className="gl-act" aria-label={tr("把“{name}”放进当前页面", { name })} onClick={onUse}>{tr("放进页面")}</button>
      </header>
    </article>
  );
}
