import type { CSSProperties } from "react";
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
