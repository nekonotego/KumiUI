/**
 * 组件展厅: every component live, with what it is for, what not to use it for, and how to try it.
 * "放进当前页面" inserts it (with real data bindings) and opens the editor on it.
 */
import { TakeAway } from "./TakeAway";
import { useMemo, useState, type CSSProperties } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { defs } from "../catalog/defs";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { defaultProps } from "../editor/defaults";
import { FRAMES } from "../editor/ops";
import { fillNullable, withData, type Spec } from "../engine/spec";
import type { Row } from "../engine/infer";
import { GROUPS, ZH } from "./galleryCopy";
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

export function Gallery(p: { datasets: Record<string, Row[]>; themeStyle: CSSProperties; density: string; onUse: (type: string) => void }) {
  const [group, setGroup] = useState<string>("site");
  const [q, setQ] = useState("");
  const { registry } = getRegistries();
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
  const specs = useMemo(() => Object.fromEntries(names.map((n) => [n, demoSpec(n, p.datasets)])), [names, p.datasets]);
  const counts = useMemo(() => Object.fromEntries(GROUPS.map(([g]) => [g, Object.keys(defs).filter((n) => !SKIP.has(n) && defs[n].meta.group === g).length])), []);

  return (
    <div className="gl">
      <h1 className="k-sr">{tr("组件")}</h1>
      <aside className="gl-nav">
        <input className="k-search" style={{ width: "100%" }} aria-label={tr("搜组件或用途")} placeholder={tr("搜组件或用途")} value={q} onChange={(e) => setQ(e.target.value)} />
        {GROUPS.filter(([g]) => counts[g]).map(([g, label]) => (
          <button key={g} aria-current={!q && group === g ? "page" : undefined} onClick={() => (setGroup(g), setQ(""))}>
            <span>{label}</span>
            <span className="num">{counts[g]}</span>
          </button>
        ))}
        <p className="ed-hint">{tr("每个组件都是真的在跑：可以点、拖、输入。右上角「放进当前页面」会接上真实数据并打开编辑器。")}</p>
      </aside>
      <div className="gl-main">
        <TakeAway />
        <p className="gl-sum">{tr("共 {n} 个组件，这里显示 {m} 个。每一个都在运行，可以直接操作；里面的名字、价格和数字都是示例。", { n: Object.keys(defs).filter((x) => !SKIP.has(x)).length, m: names.length })}</p>
        {names.map((n) => {
          const zh = ZH[n];
          const wide = zh?.wide;
          return (
            <article key={n} className={`gl-card ${wide ? "wide" : ""}`}>
              <header className="gl-head">
                <div>
                  <h2>{zh?.title ?? n}{defs[n]?.pack === "pro" ? <span className="gl-pro">Pro</span> : null}{defs[n]?.meta.tier === "showcase" ? <span className="gl-show" title={tr("AI 生成页面时默认不选这个组件；需要时在编辑器里手动加")}>{tr("展示用")}</span> : null}</h2>
                  <span className="num gl-type">{n}{defs[n].pack ? tr(" · 模组 {pack}", { pack: defs[n].pack! }) : ""}</span>
                </div>
                <button className="k-btn" onClick={() => p.onUse(n)}>{tr("放进当前页面")}</button>
              </header>
              <div className="gl-demo k-theme" style={p.themeStyle} data-astryx-theme="stone" data-density={p.density}>
                <MotionRoot>
                  <JSONUIProvider registry={registry} initialState={specs[n].state}>
                    <Renderer spec={specs[n] as any} registry={registry} />
                  </JSONUIProvider>
                </MotionRoot>
              </div>
              <dl className="gl-copy">
                <dt>{tr("用处")}</dt>
                <dd>{zh?.use ?? defs[n].meta.useWhen}</dd>
                <dt>{tr("别用在")}</dt>
                <dd>{zh?.avoid ?? defs[n].meta.avoidWhen}</dd>
                {zh?.tryIt ? (
                  <>
                    <dt>{tr("试试看")}</dt>
                    <dd className="gl-try">{zh.tryIt}</dd>
                  </>
                ) : null}
                {defs[n].meta.span ? (
                  <>
                    <dt>{tr("宽度")}</dt>
                    <dd className="num">{tr("最少 {min} 列，建议 {ideal} 列（共 12）", { min: defs[n].meta.span!.min, ideal: defs[n].meta.span!.ideal })}</dd>
                  </>
                ) : null}
              </dl>
            </article>
          );
        })}
      </div>
    </div>
  );
}
