/**
 * Showcase pack (MIT, NOT loaded by default): 3D globe + depth hero for marketing sites.
 * Kept as an example of visual components; our customers (ops / data pages) rarely need it.
 * Enable by adding `import "../packs/showcase"` to src/packs.ts.
 *
 * (Original note:) KumiUI Pro pack (commercial license). Shipped in this repo only as a preview:
 * without a license key every Pro component shows a small "Pro 预览" mark.
 * In a real release this folder lives in a private package (npm / GitHub Packages / Polar download).
 *
 *   Globe3D    dotted 3D globe: drag to rotate with inertia, markers, great-circle arcs between them
 *   DepthHero  hero whose layered panels sit at different depths and follow the pointer
 *   recipe     "3D 官网" (global product site) built from them
 *
 * Motion rules still apply: everything answers input; idle rotation is slow, stops while you drag,
 * and is off under prefers-reduced-motion.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { z } from "zod";
import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { registerPack } from "../../src/kit";
import { Frame } from "../../src/components/shared";
import type { Recipe } from "../../src/engine/recipes";
import { trWith } from "../../src/i18n/ui";
import en from "./i18n.en.json";
import ja from "./i18n.ja.json";
import es from "./i18n.es.json";
const tr = trWith({ en, ja, es });

const LICENSED = true; // MIT showcase: no mark
const ProMark = () => (LICENSED ? null : <span className="pro-mark" title={tr("Pro 组件预览。商用需要 Pro 授权。")}>{tr("Pro 预览")}</span>);

/* ───────────────────────── Globe3D ───────────────────────── */
type Marker = { label: string; lat: number; lon: number; value?: string | null };
type GlobeProps = { title?: string | null; markers: Marker[]; arcs?: boolean | null; caption?: string | null };

function Globe3D({ props }: { props: GlobeProps }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const st = useRef({ rotY: -2.1, rotX: 0.35, vy: 0, dragging: false, lx: 0, ly: 0, hover: -1 });
  const [hover, setHover] = useState<Marker | null>(null);
  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const N = 900;
    const pts = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * 2.399963;
      return [Math.cos(th) * r, y, Math.sin(th) * r];
    });
    const ll = (lat: number, lon: number) => {
      const a = (lat * Math.PI) / 180, b = (lon * Math.PI) / 180;
      return [Math.cos(a) * Math.cos(b), Math.sin(a), Math.cos(a) * Math.sin(b)];
    };
    const css = getComputedStyle(c);
    const col = (v: string, f: string) => css.getPropertyValue(v).trim() || f;
    let raf = 0;
    const draw = () => {
      const s = st.current;
      if (!s.dragging) {
        s.rotY += s.vy + (reduce ? 0 : 0.0018);
        s.vy *= 0.94;
      }
      const dpr = devicePixelRatio || 1;
      const W = c.clientWidth, H = c.clientHeight;
      if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const R = Math.min(W, H) * 0.42, cx = W / 2, cy = H / 2;
      const cy_ = Math.cos(s.rotY), sy = Math.sin(s.rotY), cx_ = Math.cos(s.rotX), sx = Math.sin(s.rotX);
      const proj = (p: number[]) => {
        const x = p[0] * cy_ - p[2] * sy, z = p[0] * sy + p[2] * cy_;
        const y = p[1] * cx_ - z * sx, z2 = p[1] * sx + z * cx_;
        return [cx + x * R, cy - y * R, z2];
      };
      const ink = col("--c-ink", "#222"), acc = col("--c-acc", "#c60"), sec = col("--c-sec", "#456");
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.strokeStyle = sec; ctx.globalAlpha = 0.25; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
      for (const p of pts) {
        const [x, y, z] = proj(p);
        if (z < -0.05) continue;
        ctx.globalAlpha = 0.18 + z * 0.55;
        ctx.fillStyle = ink;
        ctx.fillRect(x - 0.9, y - 0.9, 1.8, 1.8);
      }
      ctx.globalAlpha = 1;
      const ms = props.markers.map((m) => ({ m, p: proj(ll(m.lat, m.lon)), v: ll(m.lat, m.lon) }));
      if (props.arcs !== false)
        for (let i = 1; i < ms.length; i++) {
          const a = ms[0].v, b = ms[i].v;
          ctx.beginPath();
          let started = false;
          for (let t = 0; t <= 1.0001; t += 0.04) {
            const v = [a[0] * (1 - t) + b[0] * t, a[1] * (1 - t) + b[1] * t, a[2] * (1 - t) + b[2] * t];
            const len = Math.hypot(v[0], v[1], v[2]);
            const lift = 1 + Math.sin(Math.PI * t) * 0.22;
            const q = proj(v.map((x) => (x / len) * lift));
            if (q[2] < -0.1) { started = false; continue; }
            started ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]);
            started = true;
          }
          ctx.strokeStyle = acc; ctx.globalAlpha = 0.75; ctx.lineWidth = 1.4; ctx.stroke(); ctx.globalAlpha = 1;
        }
      ms.forEach(({ p }, i) => {
        if (p[2] < 0) return;
        ctx.beginPath(); ctx.arc(p[0], p[1], i === st.current.hover ? 6 : 4, 0, Math.PI * 2);
        ctx.fillStyle = i === 0 ? acc : sec; ctx.fill();
        ctx.strokeStyle = col("--c-surface", "#fff"); ctx.lineWidth = 1.5; ctx.stroke();
      });
      (c as any).__ms = ms;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [props.markers, props.arcs]);
  const s = st.current;
  return (
    <Frame title={props.title ?? undefined} meta={hover ? `${hover.label}${hover.value ? ` · ${hover.value}` : ""}` : (props.caption ?? tr("拖动旋转"))}>
      <div className="g3d">
        <ProMark />
        <canvas
          ref={ref}
          className="g3d-c"
          onPointerDown={(e) => { s.dragging = true; s.lx = e.clientX; s.ly = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => {
            if (s.dragging) {
              const dx = (e.clientX - s.lx) * 0.006;
              s.rotY += dx; s.vy = dx; s.rotX = Math.max(-1.1, Math.min(1.1, s.rotX + (e.clientY - s.ly) * 0.004));
              s.lx = e.clientX; s.ly = e.clientY;
            } else {
              const r = (e.target as HTMLElement).getBoundingClientRect();
              const ms = ((e.target as any).__ms ?? []) as { m: Marker; p: number[] }[];
              const i = ms.findIndex(({ p }) => p[2] > 0 && Math.hypot(p[0] - (e.clientX - r.left), p[1] - (e.clientY - r.top)) < 10);
              s.hover = i; setHover(i >= 0 ? ms[i].m : null);
            }
          }}
          onPointerUp={() => (s.dragging = false)}
          onPointerLeave={() => { s.dragging = false; s.hover = -1; setHover(null); }}
        />
      </div>
    </Frame>
  );
}

/* ───────────────────────── DepthHero ───────────────────────── */
type HeroProps = { title: string; subtitle?: string | null; cta?: string | null; secondary?: string | null; panels: { label: string; value: string; note?: string | null }[] };
function DepthHero({ props }: { props: HeroProps }) {
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 160, damping: 26 }), sy = useSpring(my, { stiffness: 160, damping: 26 });
  const rotY = useTransform(sx, [-1, 1], [-10, 10]), rotX = useTransform(sy, [-1, 1], [8, -8]);
  const layer = (d: number) => ({ x: useTransform(sx, [-1, 1], [-d, d]), y: useTransform(sy, [-1, 1], [-d * 0.6, d * 0.6]) });
  const L = [layer(10), layer(22), layer(36)];
  return (
    <section
      className="dh"
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set(((e.clientX - r.left) / r.width) * 2 - 1);
        my.set(((e.clientY - r.top) / r.height) * 2 - 1);
      }}
      onPointerLeave={() => { mx.set(0); my.set(0); }}
    >
      <ProMark />
      <div className="dh-text">
        <h1>{props.title}</h1>
        {props.subtitle ? <p>{props.subtitle}</p> : null}
        <div className="dh-cta">
          {props.cta ? <button className="k-btn primary">{props.cta}</button> : null}
          {props.secondary ? <button className="k-btn">{props.secondary}</button> : null}
        </div>
      </div>
      <motion.div className="dh-stage" style={{ rotateY: rotY, rotateX: rotX, transformPerspective: 1000 }}>
        {props.panels.slice(0, 3).map((pn, i) => (
          <motion.div key={pn.label} className={`dh-panel p${i}`} style={L[i]}>
            <span>{pn.label}</span>
            <b className="num">{pn.value}</b>
            {pn.note ? <small>{pn.note}</small> : null}
            {i === 0 ? (
              <svg viewBox="0 0 120 36" className="dh-spark" aria-hidden>
                {[8, 14, 11, 19, 16, 24, 21, 29, 26, 33].map((h, j) => <rect key={j} x={j * 12} y={36 - h} width="8" height={h} rx="1.5" />)}
              </svg>
            ) : null}
          </motion.div>
        ))}
      </motion.div>
    </section>
  );
}

const css = `
.pro-mark { position: absolute; top: 8px; right: 8px; z-index: 3; font-weight: 600; font-size: var(--fs-xs); line-height: 1; letter-spacing: .04em; padding: 4px 8px; border-radius: 4px; background: color-mix(in oklab, var(--warn) 14%, var(--c-surface)); color: var(--warn); pointer-events: none; }
.g3d { position: relative; }
.g3d-c { display: block; width: 100%; height: 340px; cursor: grab; touch-action: none; }
.g3d-c:active { cursor: grabbing; }
.dh { position: relative; display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); gap: 32px; align-items: center; padding: 56px 40px; background: var(--c-dom); color: var(--text-1); border-radius: var(--radius); overflow: hidden; min-height: 400px; }
.dh-text h1 { font-family: var(--font-display); font-size: var(--fs-xl); line-height: 1.15; letter-spacing: -0.02em; font-weight: 600; }
.dh-text p { margin-top: 12px; color: var(--text-2); font-size: var(--fs-md); line-height: 1.7; max-width: 30em; }
.dh-cta { display: flex; gap: 8px; margin-top: 24px; }
.dh-cta .k-btn { height: 40px; padding: 0 20px; }
.dh-stage { position: relative; height: 300px; transform-style: preserve-3d; }
.dh-panel { position: absolute; display: flex; flex-direction: column; gap: 4px; padding: 16px 20px; border-radius: 12px; background: var(--c-surface); border: 1px solid color-mix(in oklab, var(--c-ink) 10%, transparent); box-shadow: 0 24px 50px -28px rgb(0 0 0 / .45); }
.dh-panel span { font-size: var(--fs-sm); color: var(--text-3); }
.dh-panel b { font-family: var(--font-display); font-size: var(--fs-lg); font-weight: 600; letter-spacing: -0.02em; }
.dh-panel small { font-size: var(--fs-xs); color: var(--pos); }
.dh-panel.p0 { left: 4%; top: 18%; width: 62%; }
.dh-panel.p1 { right: 2%; top: 2%; width: 44%; background: var(--c-sec); color: var(--on-sec-1); }
.dh-panel.p1 span { color: inherit; opacity: .75; }
.dh-panel.p2 { right: 8%; bottom: 4%; width: 46%; }
.dh-spark { width: 100%; height: 36px; margin-top: 8px; fill: color-mix(in oklab, var(--c-sec) 60%, var(--c-surface)); }
.dh-spark rect:last-child { fill: var(--c-acc); }
@container kumi (max-width: 760px) { .dh { grid-template-columns: 1fr; padding: 32px 20px; } .dh-stage { height: 240px; } }
`;
if (typeof document !== "undefined" && !document.getElementById("pack-showcase-css")) {
  const el = document.createElement("style");
  el.id = "pack-showcase-css";
  el.textContent = css;
  document.head.appendChild(el);
}

const globeSite: Recipe<{}> = {
  id: "global-site",
  label: tr("3D 官网"),
  icon: "globe",
  kind: "marketing",
  needsIntent: true,
  keywords: /(3d|立体|酷炫|地球|全球|跨境|global|立体感|globe|cross-border|越境|グローバル|地球儀)/i, // i18n-skip
  select: () => ({}),
  build(b) {
    const hero = b.el("DepthHero", {
      title: tr("从杭州发货，三天到东京和新加坡"),
      subtitle: tr("茶叶和茶具的跨境店铺：库存、订单和物流在一个后台里看完。"),
      cta: tr("免费试用 14 天"),
      secondary: tr("看演示"),
      panels: [
        { label: tr("本月销售额"), value: "¥82,862", note: tr("▲ 6.8% 近 30 天") },
        { label: tr("在途包裹"), value: "126" },
        { label: tr("平均送达"), value: tr("2.8 天") },
      ],
    });
    const globe = b.el("Globe3D", {
      title: tr("发货地和主要市场"),
      caption: tr("拖动旋转，鼠标放在点上看数字"),
      markers: [
        { label: tr("杭州仓"), lat: 30.27, lon: 120.15, value: tr("发货地") },
        { label: tr("东京"), lat: 35.68, lon: 139.69, value: tr("订单 {p}", { p: "38%" }) },
        { label: tr("新加坡"), lat: 1.35, lon: 103.82, value: tr("订单 {p}", { p: "21%" }) },
        { label: tr("洛杉矶"), lat: 34.05, lon: -118.24, value: tr("订单 {p}", { p: "17%" }) },
        { label: tr("法兰克福"), lat: 50.11, lon: 8.68, value: tr("订单 {p}", { p: "9%" }) },
      ],
    });
    const list = b.el("ProgressList", { title: tr("各仓库存"), source: "inventory", label: "name", value: "stock", target: "reorder_point", limit: 6 });
    const plans = b.el("PlanPicker", {
      plans: [
        { id: "s", name: tr("个人店"), monthly: 0, features: [tr("1 个仓库"), tr("订单和库存")] },
        { id: "t", name: tr("团队"), monthly: 199, yearly: 1990, features: [tr("3 个仓库"), tr("跨境物流追踪"), tr("5 个席位")], recommended: true },
        { id: "o", name: tr("品牌"), monthly: 699, yearly: 6990, features: [tr("不限仓库"), tr("专属顾问")] },
      ],
    });
    return b.el("Site", { product: tr("茶路"), nav: [{ label: tr("功能") }, { label: tr("价格") }], cta: tr("登录") }, [
      b.el("Section", {}, [b.row([12, hero])]),
      b.el("Section", { title: tr("覆盖的市场") }, [b.row([7, globe], [5, list])]),
      b.el("Section", { title: tr("价格") }, [b.row([12, plans])]),
      b.el("Footer", { product: tr("茶路"), note: tr("示例页面，数据为示例") }),
    ]);
  },
};

registerPack({
  id: "showcase",
  name: tr("展示类组件（示例，默认不加载）"),
  version: "0.1.0",
  license: "MIT",
  description: tr("3D 地球、景深首屏和“3D 官网”页面模式。营销页用，数据页面不建议。"),
  components: {
    Globe3D: {
      props: z.object({ title: z.string().nullish(), caption: z.string().nullish(), arcs: z.boolean().nullish(), markers: z.array(z.object({ label: z.string(), lat: z.number(), lon: z.number(), value: z.string().nullish() })).min(1).max(12) }),
      description: "Dotted 3D globe: drag to rotate with inertia, markers with hover values, arcs from the first marker to the rest.",
      meta: { group: "motion", useWhen: "where things are: markets, offices, shipping routes", avoidWhen: "data that is not geographic", span: { min: 5, ideal: 7 } },
      impl: Globe3D as any,
    },
    DepthHero: {
      props: z.object({ title: z.string(), subtitle: z.string().nullish(), cta: z.string().nullish(), secondary: z.string().nullish(), panels: z.array(z.object({ label: z.string(), value: z.string(), note: z.string().nullish() })).min(1).max(3) }),
      description: "Product hero with up to three panels at different depths that follow the pointer (mouse only).",
      meta: { group: "site", useWhen: "the first screen of a product site, showing real product numbers", avoidWhen: "tool pages; more than one per page", span: { min: 12, ideal: 12 } },
      impl: DepthHero as any,
    },
  },
  recipes: [globeSite],
});

export type { ReactNode };
