/**
 * Test bench for the component attack (scripts/adv/attack-components.ts): renders one spec from the URL hash
 * (#s=… share format) exactly as given — no sample data rebinding — inside the same theme wrapper the app uses.
 * Hash extras: &pal=<palette id, built-in or library>&sur=<style preset id>&feel=quiet|crisp|springy&den=compact. Re-renders on every hash change, so the
 * attack can walk hundreds of pages without reloading.
 * Dev only: served by `vite scripts/adv`, never part of the build.
 */
import { createRoot, type Root } from "react-dom/client";
import { JSONUIProvider, Renderer } from "@json-render/react";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-stone/theme.css";
import "../../src/theme/tokens.css";
import "../../src/components/kumi.css";
import "../../src/playground.css";
import "../../src/packs";
import { getRegistries } from "../../src/registry";
import { paletteById, paletteVars } from "../../src/theme/palettes";
import "../../src/theme/library";
import "../../src/theme/fonts";
import { PRESETS, FEELS, surfaceVars, type Feel } from "../../src/theme/surface";
import { MotionRoot } from "../../src/components/motion";
import { decodeShare } from "../../src/lib/share";

let root: Root | null = null;
let n = 0;
async function show() {
  document.body.dataset.ready = "0";
  const sh = await decodeShare(location.hash);
  const q = new URLSearchParams(location.hash.slice(1));
  root?.unmount();
  const host = document.getElementById("root")!;
  host.replaceChildren();
  root = createRoot(host);
  if (!sh) { root.render(<p>没有页面</p>); document.body.dataset.ready = "1"; return; }
  const pal = paletteById(q.get("pal") ?? "");
  const pre = PRESETS.find((p) => p.id === q.get("sur")) ?? PRESETS[0];
  const style = { ...paletteVars(pal), ...surfaceVars(pre.material, pre.motion, pre.surface, FEELS.find((f) => f === q.get("feel")) as Feel | undefined) } as React.CSSProperties;
  const { registry } = getRegistries();
  window.scrollTo(0, 0);
  root.render(
    <div key={++n} className="k-theme pg-preview" style={style} data-astryx-theme="stone" data-density={q.get("den") ?? "comfortable"}>
      <h1 className="k-sr">{sh.title ?? sh.intent}</h1>
      <MotionRoot>
        <JSONUIProvider registry={registry} initialState={sh.spec.state}>
          <Renderer spec={sh.spec as any} registry={registry} />
        </JSONUIProvider>
      </MotionRoot>
    </div>,
  );
  requestAnimationFrame(() => requestAnimationFrame(() => (document.body.dataset.ready = "1")));
}
addEventListener("hashchange", show);
show();
