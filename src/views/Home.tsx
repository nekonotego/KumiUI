/**
 * 首页: what KumiUI does, in things you can touch.
 * Live thumbnails of every scenario (each in the palette it would get), and a strip of interaction components.
 */
import { useMemo, type CSSProperties } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { motion } from "motion/react";
import { compose } from "../engine/compose";
import { recipes } from "../engine/recipes";
import { choosePalette, palettes, paletteVars } from "../theme/palettes";
import { defs } from "../catalog/defs";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { useCountUp } from "../components/motion2";
import { Icon } from "../components/icons";
import { Thumb } from "./Thumb";
import { demoSpec } from "./Gallery";
import type { Row } from "../engine/infer";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

const SCENES: { intent: string; label: string; icon: string }[] = [
  { intent: tr("AI 助手应用"),
    label: tr("AI 助手"), icon: "message" },
  { intent: tr("团队工作台（交互动效）"),
    label: tr("团队工作台"), icon: "layers" },
  { intent: tr("电商订单后台"),
    label: tr("电商订单"), icon: "cart" },
  { intent: tr("我想看看自己的钱花到哪里去了"),
    label: tr("收支"), icon: "wallet" },
  { intent: tr("管客户和销售管道"),
    label: tr("客户管道"), icon: "deal" },
  { intent: tr("量化策略回测面板"),
    label: tr("量化回测"), icon: "chart" },
  { intent: tr("客服工单"),
    label: tr("客服工单"), icon: "message" },
  { intent: tr("SaaS 订阅指标"),
    label: tr("SaaS 指标"), icon: "trend-up" },
  { intent: tr("库存和补货"),
    label: tr("库存"), icon: "package" },
  { intent: tr("做一个产品官网，带价格和常见问题"),
    label: tr("产品官网"), icon: "globe" },
  { intent: tr("排班日程"),
    label: tr("排班日程"), icon: "calendar" },
];

function Count({ to, label }: { to: number; label: string }) {
  const v = useCountUp(to);
  return (
    <div className="hm-stat-i">
      <b className="num">{Math.round(v)}</b>
      <span>{label}</span>
    </div>
  );
}

function Live({ type, style, density, datasets }: { type: string; style: CSSProperties; density: string; datasets: Record<string, Row[]> }) {
  const { registry } = getRegistries();
  const spec = useMemo(() => demoSpec(type, datasets), [type, datasets]);
  return (
    <div className="k-theme hm-live" style={style} data-astryx-theme="stone" data-density={density}>
      <MotionRoot>
        <JSONUIProvider registry={registry} initialState={spec.state}>
          <Renderer spec={spec as any} registry={registry} />
        </JSONUIProvider>
      </MotionRoot>
    </div>
  );
}

export function Home(p: { datasets: Record<string, Row[]>; themeStyle: CSSProperties; density: string; onRun: (intent: string) => void; onGo: (view: "gallery" | "edit" | "projects" | "studio" | "import") => void }) {
  const thumbs = useMemo(
    () =>
      SCENES.map((s) => {
        const spec = compose(s.intent, p.datasets, { product: tr("我的工作台") }).spec;
        const kind = Object.values(spec.elements).some((e) => e.type === "Site") ? "marketing" : "tool";
        const pal = choosePalette(kind, s.intent);
        return { ...s, spec, pal, style: paletteVars(pal) as CSSProperties };
      }),
    [p.datasets],
  );
  const motionCount = Object.values(defs).filter((d) => d.meta.group === "motion").length;
  return (
    // the hero and headings use the app's own colours (one primary colour across the app); the palette paints only
    // the live components and thumbnails below, which is what it is there to show
    <div className="hm" data-astryx-theme="stone">
      <section className="hm-top">
        <div className="hm-intro">
          <span className="hm-eyebrow">{tr("开源 · 规则优先 · 人可以锁定任何一块")}</span>
          <h1 tabIndex={-1}>{tr("让 AI 做的页面，不再像 AI 做的。")}</h1>
          <p>{tr("说出要什么页面，组UI 先用固定规则和真实数据拼出来，再逐块判定哪里有“AI 味”、每处改了能加几分。你点一下就改，或者锁住不让 AI 碰。")}</p>
          <div className="hm-cta">
            <button
              className="k-btn primary hm-big"
              onClick={() => {
                p.onRun(SCENES[1].intent);
                p.onGo("studio");
              }}
            >
              {tr("用示例数据生成一页")}
            </button>
            <button className="k-btn hm-big" onClick={() => p.onGo("import")}>
              {tr("连接我的数据")}
            </button>
          </div>
          <div className="hm-proof">
            <Count to={Object.keys(defs).length} label={tr("个组件")} />
            <Count to={motionCount} label={tr("个交互动效")} />
            <Count to={recipes.length} label={tr("个场景")} />
            <Count to={palettes.length} label={tr("套配色")} />
          </div>
        </div>
        <ol className="hm-flow" aria-label={tr("怎么工作")}>
          <li>
            <b>{tr("描述")}</b>
            <span>{tr("一句话，或者丢一张表进来")}</span>
          </li>
          <li>
            <b>{tr("按规则组装")}</b>
            <span>{tr("看字段类型挑组件，配色按 60/30/10 分")}</span>
          </li>
          <li>
            <b>{tr("逐块判定")}</b>
            <span>{tr("每条问题附带改法和分数变化，能自动改的直接改")}</span>
          </li>
          <li>
            <b>{tr("人来定稿")}</b>
            <span>{tr("锁定、拖宽、换配色；不够好才请大模型")}</span>
          </li>
        </ol>
      </section>

      <section className="hm-sec">
        <header>
          <h2>{tr("同一份数据，两种做法")}</h2>
          <span>{tr("左边是常见 AI 工具的默认结果，右边是组UI。拖中间的线")}</span>
        </header>
        <Live type="CompareSlider" style={p.themeStyle} density={p.density} datasets={p.datasets} />
      </section>

      <section className="hm-sec">
        <header>
          <h2>{tr("动手试试")}</h2>
          <span>{tr("这些都是真组件，不是截图：拖、甩、扫、点")}</span>
        </header>
        <Live type="Dock" style={p.themeStyle} density={p.density} datasets={p.datasets} />
        <div className="hm-live-row">
          <Live type="ChatThread" style={p.themeStyle} density={p.density} datasets={p.datasets} />
          <Live type="Ticker" style={p.themeStyle} density={p.density} datasets={p.datasets} />
          <Live type="AgentRun" style={p.themeStyle} density={p.density} datasets={p.datasets} />
        </div>
      </section>

      <section className="hm-sec">
        <header>
          <h2>{tr("场景")}</h2>
          <span>{tr("点一个，用示例数据生成；每个场景会拿到不同的配色")}</span>
        </header>
        <div className="hm-grid">
          {thumbs.map((t, i) => (
            <motion.div key={t.intent} className="hm-card" onClick={() => p.onRun(t.intent)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.25 }} whileHover={{ y: -3 }}>
              <div className="hm-thumb" inert aria-hidden>
                <Thumb spec={t.spec} style={t.style} density="compact" width={300} height={190} pageWidth={1100} />
              </div>
              <button className="hm-card-t" onClick={() => p.onRun(t.intent)}>
                <Icon name={t.icon} size={14} />
                <b>{t.label}</b>
                <small>{t.pal.name}</small>
              </button>
            </motion.div>
          ))}
        </div>
      </section>
    </div>
  );
}
