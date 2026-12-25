import { useEffect, useRef, useState, type CSSProperties } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import type { Spec } from "../engine/spec";

/** a live, scaled-down render of a spec (used by the review queue and variant strips) */
export function Thumb({ spec, style, density, width = 420, height = 300, pageWidth = 1200 }: { spec: Spec; style: CSSProperties; density?: string; width?: number; height?: number; pageWidth?: number }) {
  const { registry } = getRegistries();
  const scale = width / pageWidth;
  return (
    <div className="thumb k-theme" style={{ ...style, width, height }} data-astryx-theme="stone" data-density={density}>
      <div style={{ width: pageWidth, transform: `scale(${scale})`, transformOrigin: "top left" }}>
        <MotionRoot>
          <JSONUIProvider registry={registry} initialState={spec.state}>
            <Renderer spec={spec as any} registry={registry} />
          </JSONUIProvider>
        </MotionRoot>
      </div>
    </div>
  );
}

/** a page drawn at `pageWidth` and scaled to the width of its box, so a thumbnail always fills its frame */
export function FitThumb({ spec, style, density, pageWidth = 1180, height }: { spec: Spec; style: CSSProperties; density?: string; pageWidth?: number; height?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(360);
  useEffect(() => { const el = box.current; if (!el || typeof ResizeObserver === "undefined") return; const ro = new ResizeObserver(() => setW(Math.max(200, Math.round(el.clientWidth)))); ro.observe(el); return () => ro.disconnect(); }, []);
  return <div ref={box} className="start-fit"><Thumb spec={spec} style={style} density={density} width={w} height={height ?? Math.round(w * 0.78)} pageWidth={pageWidth} /></div>;
}
