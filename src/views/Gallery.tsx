/**
 * 组件展厅: every component on its own stage (src/views/Stage.tsx) in a quiet dark room, so the colour comes from the components.
 * "放进页面" inserts it (with real data bindings) and opens the editor on it.
 */
import { TakeAway } from "./TakeAway";
import { useMemo, useRef, useState } from "react";
import { defs } from "../catalog/defs";
import { defaultProps } from "../editor/defaults";
import { FRAMES } from "../editor/ops";
import { fillNullable, withData, type Spec } from "../engine/spec";
import type { Row } from "../engine/infer";
import { GROUPS, ZH } from "./galleryCopy";
import { FIRST, showOf } from "./galleryStage";
import { Stage } from "./Stage";
import { useBarGround } from "../lib/barGround";
import { trIn } from "../i18n/ui";
const tr = trIn("gallery");

const SKIP = FRAMES; // what holds a page shows nothing by itself

export function demoSpec(type: string, datasets: Record<string, Row[]>): Spec {
  const props = fillNullable(type, { ...defaultProps(type, datasets), ...(ZH[type]?.demo ?? {}), ...(showOf(type).props ?? {}) });
  const elements: Spec["elements"] = { demo: { type, props, children: [] } };
  // containers get something inside so they show what they hold
  if (type === "Panel") {
    elements.demo.children = ["i1", "s1"];
    elements.i1 = { type: "Input", props: fillNullable("Input", ZH.Input.demo!), children: [] };
    elements.s1 = { type: "Switch", props: fillNullable("Switch", ZH.Switch.demo!), children: [] };
  }
  if (type === "Section" || type === "Band") {
    elements.demo.children = ["r"];
    elements.r = { type: "Row", props: { spans: [7, 5] }, children: ["a", "b"] };
    elements.a = { type: "LineChart", props: fillNullable("LineChart", defaultProps("LineChart", datasets)), children: [] };
    elements.b = { type: "BarList", props: fillNullable("BarList", { ...defaultProps("BarList", datasets), limit: 5 }), children: [] };
  }
  return withData({ root: "demo", elements }, datasets);
}

const NAMES = Object.keys(defs).filter((n) => !SKIP.has(n));
const groupOf = (n: string) => ({ list: "detail", input: "control" } as Record<string, string>)[defs[n].meta.group] ?? defs[n].meta.group; // two small groups shown with their neighbours
const ORDER = new Map([...FIRST, ...GROUPS.flatMap(([g]) => NAMES.filter((n) => groupOf(n) === g))].reverse().map((n, i, all) => [n, all.length - i] as const));
const inOrder = (a: string, b: string) => (ORDER.get(a) ?? 999) - (ORDER.get(b) ?? 999);

/** Rows of three columns with no hole: a wide block (two columns) takes the next narrow one beside it, on the left and on the right in turn; what is left over grows. */
export function rows(names: string[], isWide: (n: string) => boolean): { name: string; wide: boolean }[] {
  const out: { name: string; wide: boolean }[] = [], left = [...names]; let flip = false;
  const take = (want: boolean) => { const i = left.findIndex((n) => isWide(n) === want); return i < 0 ? undefined : left.splice(i, 1)[0]!; };
  while (left.length) {
    if (isWide(left[0]!)) {
      const w = left.shift()!, n = take(false);
      out.push(...(n ? (flip ? [{ name: n, wide: false }, { name: w, wide: true }] : [{ name: w, wide: true }, { name: n, wide: false }]) : [{ name: w, wide: true }])); if (n) flip = !flip;
    } else {
      const a = take(false)!, b = take(false), c = b ? take(false) : undefined;
      out.push({ name: a, wide: false }, ...(b ? [{ name: b, wide: !c }] : []), ...(c ? [{ name: c, wide: false }] : []));
    }
  }
  return out;
}

export function Gallery(p: { datasets: Record<string, Row[]>; density: string; onUse: (type: string) => void }) {
  const [group, setGroup] = useState<string>("all");
  const [q, setQ] = useState("");
  const [playing, setPlaying] = useState(() => typeof matchMedia === "undefined" || !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const room = useRef<HTMLElement>(null); useBarGround(room, "var(--room-night)", "var(--n-0)");
  const wall = useMemo(() => {
    const w = q.trim().toLowerCase();
    const names = NAMES.filter((n) => (w ? `${n}${ZH[n]?.title ?? ""}${ZH[n]?.use ?? ""}`.toLowerCase().includes(w) : group === "all" || groupOf(n) === group)).sort(inOrder);
    return rows(names, (n) => !!showOf(n).wide);
  }, [group, q]);
  const groups: [string, string, number][] = [["all", tr("全部"), NAMES.length], ...GROUPS.map(([g, l]) => [g, l, NAMES.filter((n) => groupOf(n) === g).length] as [string, string, number]).filter((x) => x[2])];

  return (
    <section className="gl" ref={room}>
      <header className="gl-top k-site">
        <h1 tabIndex={-1}>{tr("{n} 个组件，都能动手试", { n: NAMES.length })}</h1>
        <input className="gl-find" type="search" aria-label={tr("搜组件或用途")} placeholder={tr("搜组件或用途")} value={q} onChange={(e) => setQ(e.target.value)} />
      </header>
      <div className="gl-bar">
        <div className="gl-nav" role="group" aria-label={tr("分类")}>
          {groups.map(([g, label, n]) => (
            <button key={g} type="button" aria-pressed={!q && group === g} onClick={() => (setGroup(g), setQ(""))}>{label}<span className="num">{n}</span></button>
          ))}
        </div>
        <button type="button" className="gl-play" aria-pressed={playing} onClick={() => setPlaying(!playing)}>{tr("自动演示")}</button>
      </div>
      {wall.length ? null : <p className="gl-none" role="status">{tr("没有叫这个的组件。换个词，或者说它是用来做什么的。")}</p>}
      <div className="gl-main">
        {wall.map(({ name, wide }, i) => <Stage key={name} type={name} wide={wide} order={i} spec={() => demoSpec(name, p.datasets)} density={p.density} playing={playing} onUse={() => p.onUse(name)} />)}
      </div>
      <div className="gl-foot">
        <TakeAway />
        <p>{tr("上面的名字、价格和数字都是示例。")}</p>
      </div>
    </section>
  );
}
