/**
 * Example external pack: everything a third-party (or paid) pack can contribute.
 *   component  Funnel (definition + implementation)
 *   recipe     "转化漏斗" page pattern
 *   rules      FUN01 / FUN02
 *   palette    钢与青柠 Steel & Lime
 * Registered from src/packs.ts. Remove that import and the whole pack disappears.
 */
import { useMemo } from "react";
import { z } from "zod";
import { registerPack } from "../../src/kit";
import { Frame, Empty, useRows } from "../../src/components/shared";
import { aggregate, fmt, shown, type Format } from "../../src/lib/data";
import { orderStages, pick, type DatasetProfile } from "../../src/engine/infer";
import type { Recipe } from "../../src/engine/recipes";
import { trWith } from "../../src/i18n/ui";
import en from "./i18n.en.json";
import ja from "./i18n.ja.json";
import es from "./i18n.es.json";
const tr = trWith({ en, ja, es });

const LOST = /(lost|丢|输|失败|取消)/i; // i18n-skip  (data values: stage names)

type Props = { title: string; source: string; stage: string; stages: string[]; value?: string | null; agg: "count" | "sum"; format?: Format | null; currency?: string | null };

function Funnel({ props }: { props: Props }) {
  const { rows } = useRows(props.source);
  const steps = useMemo(() => {
    // a funnel is cumulative: everything that reached stage i or later counts for stage i
    const idx = (v: unknown) => props.stages.indexOf(String(v));
    return props.stages.map((s, i) => {
      const reached = rows.filter((r) => idx(r[props.stage]) >= i);
      return { s, v: props.agg === "sum" ? aggregate(reached, props.value, "sum") : reached.length };
    });
  }, [rows, props]);
  const max = steps[0]?.v || 1;
  return (
    <Frame title={props.title} meta={tr("{n} 条", { n: rows.length })}>
      {rows.length ? (
        <ol className="fn">
          {steps.map((st, i) => (
            <li key={`${st.s}-${i}`}>
              <div className="fn-top">
                <span>{shown(st.s)}</span>
                <span className="num">
                  {fmt(st.v, props.format ?? (props.agg === "count" ? "integer" : "currency"), props.currency ?? undefined)}
                  {i > 0 && steps[i - 1].v ? <span className="fn-rate"> {Math.round((st.v / steps[i - 1].v) * 100)}%</span> : null}
                </span>
              </div>
              <div className="fn-track">
                <div className="fn-bar" style={{ transform: `scaleX(${st.v / max})` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <Empty />
      )}
    </Frame>
  );
}

const css = `
.fn { display: flex; flex-direction: column; gap: 12px; }
.fn-top { display: flex; justify-content: space-between; font-size: var(--fs-sm); }
.fn-rate { color: var(--text-3); margin-left: 8px; }
.fn-track { height: 18px; background: var(--c-sec-tint); border-radius: 2px; margin-top: 4px; overflow: hidden; }
.fn-bar { height: 100%; background: var(--c-acc); transform-origin: left; transition: transform var(--dur-2) var(--ease); }
`;
if (typeof document !== "undefined" && !document.getElementById("pack-funnel-css")) {
  const st = document.createElement("style");
  st.id = "pack-funnel-css";
  st.textContent = css;
  document.head.appendChild(st);
}

const funnelRecipe: Recipe<{ ds: DatasetProfile; stage: string; stages: string[]; amt?: string; owner?: string; title: string }> = {
  id: "funnel",
  label: tr("转化"),
  icon: "filter",
  kind: "tool",
  needsIntent: true,
  keywords: /(漏斗|转化|funnel|conversion|コンバージョン|ファネル|転換率)/i, // i18n-skip
  select(ps) {
    const ds = ps.find((p) => p.fields.some((f) => f.kind === "status" && (f.values?.length ?? 0) >= 3));
    if (!ds) return null;
    const st = ds.fields.find((f) => f.kind === "status")!;
    return { ds, stage: st.name, stages: orderStages(st.values!).filter((v) => !LOST.test(v)), amt: pick(ds, "currency"), owner: pick(ds, "person"), title: pick(ds, "text") ?? st.name };
  },
  build(b, s) {
    const funnel = b.el("Funnel", { title: tr("按阶段的转化"), source: s.ds.name, stage: s.stage, stages: s.stages, agg: "count" });
    const money = s.amt ? b.el("Funnel", { title: tr("按金额"), source: s.ds.name, stage: s.stage, stages: s.stages, value: s.amt, agg: "sum", format: "currency" }) : null;
    const kids = [b.row([12, b.el("FilterBar", { search: true, placeholder: tr("搜索客户") })]), money ? b.row([6, funnel], [6, money]) : b.row([12, funnel])];
    kids.push(b.row([12, b.el("DataTable", { title: tr("明细"), source: s.ds.name, columns: [{ field: s.title, label: tr("名称") }, { field: s.stage, label: tr("阶段"), format: "status" }, ...(s.amt ? [{ field: s.amt, label: tr("金额"), format: "currency" }] : [])], pageSize: 8 })]));
    return b.el("Page", { title: tr("转化"), subtitle: tr("{n} 个阶段", { n: s.stages.length }) }, kids);
  },
};

registerPack({
  id: "funnel",
  name: tr("Funnel pack（示例）"),
  version: "0.1.0",
  license: "MIT",
  description: tr("外部模组的完整示例：一个组件、一个页面模式、两条检查规则、一套配色。付费模组用同样的接口。"),
  components: {
    Funnel: {
      props: z.object({
        title: z.string(),
        source: z.string(),
        stage: z.string(),
        stages: z.array(z.string()).min(2).max(8).describe("ordered stages, first = top of the funnel; leave out 'lost'"),
        value: z.string().nullish(),
        agg: z.enum(["count", "sum"]),
        format: z.enum(["currency", "number", "integer", "percent"]).nullish(),
        currency: z.string().nullish(),
      }),
      description: "Cumulative conversion funnel with step-to-step rates.",
      meta: { group: "chart", useWhen: "ordered stages where items drop out (lead → won)", avoidWhen: "stages that are not sequential; fewer than 3", span: { min: 5, ideal: 7 }, needsData: true },
      impl: Funnel,
    },
  },
  recipes: [funnelRecipe],
  rules: [
    {
      id: "FUN01",
      title: tr("漏斗至少 3 层"),
      level: "warn",
      check: ({ elements, report }) => elements.filter(([, e]) => e.type === "Funnel" && ((e.props.stages as string[]) ?? []).length < 3).forEach(([k]) => report(k, tr("漏斗少于 3 层，用 BarList 就够了。"))),
    },
    {
      id: "FUN02",
      title: tr("丢单不是漏斗的一层"),
      level: "error",
      check: ({ elements, report }) => elements.filter(([, e]) => e.type === "Funnel" && ((e.props.stages as string[]) ?? []).some((s) => LOST.test(s))).forEach(([k]) => report(k, tr("漏斗里包含「丢单/失败」阶段，会把流失算成转化。去掉它。"))),
    },
  ],
  palettes: [
    {
      id: "steel-lime",
      name: tr("钢与青柠 Steel & Lime"),
      mode: "mixed",
      fits: ["tool"],
      note: tr("（来自 Funnel 示例模组）钢灰结构 + 深青柠强调。"),
      dominant: { bg: "#f3f4f5", surface: "#fcfcfd", ink: "#191c1f" },
      secondary: { bg: "#2a3038", ink: "#eef0f2", tint: "#e5e8eb" },
      accent: { bg: "#4a6d0f", ink: "#ffffff" },
      semantic: { pos: "#2e6b45", neg: "#a63d2c", warn: "#825c0f" },
      fonts: { display: `"Public Sans", "Hiragino Sans", "PingFang SC", sans-serif`, ui: `"Public Sans", "Hiragino Sans", "PingFang SC", sans-serif`, num: `"IBM Plex Sans", "Hiragino Sans", "PingFang SC", "Microsoft YaHei", sans-serif` },
      radius: 4,
    },
  ],
});
