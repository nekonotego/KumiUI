/**
 * 组件展厅: every component live, with what it is for, what not to use it for, and how to try it.
 * "放进当前页面" inserts it (with real data bindings) and opens the editor on it.
 */
import { TakeAway } from "./TakeAway";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { defs } from "../catalog/defs";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { defaultProps } from "../editor/defaults";
import { FRAMES } from "../editor/ops";
import { fillNullable, withData, type Spec } from "../engine/spec";
import type { Row } from "../engine/infer";
import { GROUPS, ZH } from "./galleryCopy";
import { LOOK_GROUNDS } from "../theme/grounds";
import { STYLES, styleVars } from "../theme/styles";
import { ensureFonts } from "../theme/type";
import { useBarGround } from "../lib/barGround";
import { trIn } from "../i18n/ui";
const tr = trIn("gallery");

const SKIP = FRAMES; // what holds a page shows nothing by itself

export function demoSpec(type: string, datasets: Record<string, Row[]>): Spec {
  const props = fillNullable(type, { ...defaultProps(type, datasets), ...(ZH[type]?.demo ?? {}) });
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

/** the wall takes the packs in turn, so neighbours never share a ground */
const LOOKS = LOOK_GROUNDS.map((g) => {
  const pack = STYLES.find((x) => x.id === g.id)!;
  // the pack's reading face for headings too: its display face is drawn for a name set huge, not for a card's title
  return { ...g, type: pack.type, style: { ...styleVars(pack), "--font-display": "var(--font-ui)" } as CSSProperties };
});

/** Two narrow blocks share a row: the next narrow one moves up to its partner, and one left over takes the whole row, so the wall has no holes. */
function rows(names: string[], isWide: (n: string) => boolean): { name: string; wide: boolean }[] {
  const out: { name: string; wide: boolean }[] = [], left = [...names];
  while (left.length) {
    const name = left.shift()!, mate = isWide(name) ? -1 : left.findIndex((n) => !isWide(n));
    out.push({ name, wide: isWide(name) || mate < 0 });
    if (mate >= 0) out.push({ name: left.splice(mate, 1)[0]!, wide: false });
  }
  return out;
}

export function Gallery(p: { datasets: Record<string, Row[]>; density: string; onUse: (type: string) => void }) {
  const [group, setGroup] = useState<string>("site");
  const [q, setQ] = useState("");
  const { registry } = getRegistries();
  const room = useRef<HTMLElement>(null); useBarGround(room, "var(--room-rose)", "var(--n-900)");
  useEffect(() => LOOKS.forEach((x) => ensureFonts(x.type)), []);
  const found = useMemo(
    () =>
      Object.keys(defs).filter((n) => {
        if (SKIP.has(n)) return false;
        if (q) return `${n}${ZH[n]?.title ?? ""}${ZH[n]?.use ?? ""}`.toLowerCase().includes(q.toLowerCase());
        return defs[n].meta.group === group;
      }),
    [group, q],
  );
  // effects a person adds by hand come after the components the composer uses
  const names = useMemo(() => [...found].sort((x, y) => Number(defs[x].meta.tier === "showcase") - Number(defs[y].meta.tier === "showcase")), [found]);
  const wall = useMemo(() => rows(names, (n) => !!ZH[n]?.wide), [names]);
  const specs = useMemo(() => Object.fromEntries(names.map((n) => [n, demoSpec(n, p.datasets)])), [names, p.datasets]);
  const counts = useMemo(() => Object.fromEntries(GROUPS.map(([g]) => [g, Object.keys(defs).filter((n) => !SKIP.has(n) && defs[n].meta.group === g).length])), []);

  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  return (
    <div className="gl">
      <section className="gl-top k-site" ref={room}>
        <h1 tabIndex={-1}>{tr("{n} 个组件，都能动手试", { n: total })}</h1>
        <input className="gl-find" type="search" aria-label={tr("搜组件或用途")} placeholder={tr("搜组件或用途")} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="gl-nav">
          {GROUPS.filter(([g]) => counts[g]).map(([g, label]) => (
            <button key={g} type="button" aria-current={!q && group === g ? "page" : undefined} onClick={() => (setGroup(g), setQ(""))}>
              <span>{label}</span>
              <span className="num">{counts[g]}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="gl-main">
        {names.length ? null : <p className="gl-none" role="status">{tr("没有叫这个的组件。换个词，或者说它是用来做什么的。")}</p>}
        {wall.map(({ name: n, wide }, i) => {
          const zh = ZH[n], look = LOOKS[i % LOOKS.length], tier = defs[n].meta.tier === "showcase";
          return (
            <article key={n} className={`gl-card ${wide ? "wide" : ""}`} style={{ "--blk": look.bg, "--ink": look.ink } as CSSProperties}>
              <header className="gl-head">
                <h2>{zh?.title ?? n} <span className="gl-type">{n}</span>{defs[n].pack ? <span className="gl-tag">{tr(" · 模组 {pack}", { pack: defs[n].pack! })}</span> : null}</h2>
                <button type="button" className="k-btn" aria-label={tr("把“{name}”放进当前页面", { name: zh?.title ?? n })} onClick={() => p.onUse(n)}>{tr("放进当前页面")}</button>
              </header>
              <div className="gl-demo k-theme" style={look.style} data-astryx-theme="stone" data-density={p.density}>
                <MotionRoot>
                  <JSONUIProvider registry={registry} initialState={specs[n].state}>
                    <Renderer spec={specs[n] as any} registry={registry} />
                  </JSONUIProvider>
                </MotionRoot>
              </div>
              <details className="gl-copy">
                <summary>{tr("什么时候用")}</summary>
                <dl>
                  <dt>{tr("用处")}</dt>
                  <dd>{zh?.use ?? defs[n].meta.useWhen}</dd>
                  <dt>{tr("别用在")}</dt>
                  <dd>{zh?.avoid ?? defs[n].meta.avoidWhen}</dd>
                  {zh?.tryIt ? <><dt>{tr("试试看")}</dt><dd>{zh.tryIt}</dd></> : null}
                  {tier ? <><dt>{tr("展示用")}</dt><dd>{tr("AI 生成页面时默认不选这个组件；需要时在编辑器里手动加")}</dd></> : null}
                  {defs[n].meta.span ? <><dt>{tr("宽度")}</dt><dd className="num">{tr("最少 {min} 列，建议 {ideal} 列（共 12）", { min: defs[n].meta.span!.min, ideal: defs[n].meta.span!.ideal })}</dd></> : null}
                </dl>
              </details>
            </article>
          );
        })}
      </div>
      <div className="gl-foot">
        <TakeAway />
        <p>{tr("上面的名字、价格和数字都是示例。")}</p>
      </div>
    </div>
  );
}
