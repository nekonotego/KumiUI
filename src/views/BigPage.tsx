import { JSONUIProvider, Renderer } from "@json-render/react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { MotionRoot } from "../components/motion";
import type { Spec } from "../engine/spec";
import { trIn } from "../i18n/ui";
import { getRegistries } from "../registry";
const tr = trIn("views");

/** The page at the width of a computer's window, fitted to its box, and scrolled inside it. A picture of the page: nothing on it can be pressed. */
export const WIDE = 1280;
export function BigPage({ spec, style, density, at, own }: { spec: Spec; style: CSSProperties; density: string; /** the block this is about: brought into sight */ at?: string; /** on a phone: as the phone shows it, not a computer's page made small */ own?: boolean }) {
  const box = useRef<HTMLDivElement>(null), [zoom, setZoom] = useState(0.7), { registry } = getRegistries();
  useEffect(() => { const el = box.current!; const ro = new ResizeObserver(() => setZoom(own && innerWidth <= 760 ? 1 : Math.max(0.25, el.clientWidth / WIDE))); ro.observe(el); return () => ro.disconnect(); }, [own]);
  const el = at ? spec.elements[at] : undefined;
  // on a website the block is found by its place among the page's own parts. It is never wrapped to be found: a wrapper
  // between the page and its part takes the part out of its style's layout (Bento once squeezed the page to 185px)
  const part = useMemo(() => { const own = Object.values(spec.elements).find((e) => e.type === "Site")?.children ?? []; const holds = (k: string): boolean => k === at || (spec.elements[k]?.children ?? []).some(holds); return at ? own.findIndex(holds) : -1; }, [spec, at]);
  const marked = useMemo(() => (at && el && part < 0 ? { ...spec, elements: { ...spec.elements, [at]: { ...el, props: { ...el.props, __k: at, __at: true } } } } : spec), [spec, at, el, part]);
  useEffect(() => { if (!at) return; const id = setTimeout(() => { const page = box.current, b = (part >= 0 ? page?.querySelector(".k-site > main")?.children[part] : page?.querySelector(`[data-island="${CSS.escape(at)}"] > *`))?.getBoundingClientRect(); if (page && b) page.scrollTo({ top: page.scrollTop + b.top - page.getBoundingClientRect().top - 48, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, 60); return () => clearTimeout(id); }, [at, marked, part]);
  return (
    <div className="st-page" ref={box} tabIndex={0} role="region" aria-label={tr("这一页现在的样子")}>
      <div className="thumb k-theme" style={style} data-astryx-theme="stone" data-density={density} inert aria-hidden>
        <div style={{ zoom }}><MotionRoot><JSONUIProvider registry={registry} initialState={spec.state}><Renderer spec={marked as any} registry={registry} /></JSONUIProvider></MotionRoot></div>
      </div>
    </div>
  );
}
