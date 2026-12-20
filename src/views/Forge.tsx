/**
 * 组件工坊 · 手感对照: the same controls under the three feels (quiet / crisp / springy) and three palettes, to press by
 * hand. What a press does is set by surface.ts (feelVars) and kumi.css ("feel"); scripts/adv/press.ts checks that every
 * control answers. The picks and reasons an outside judge gave (harness/taste/feel-picks.json) are shown underneath.
 */
import { useMemo, type CSSProperties } from "react";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { paletteById, paletteVars } from "../theme/palettes";
import { FEELS, surfaceVars, type Feel } from "../theme/surface";
import { samples } from "../data/samples";
import { demoSpec } from "./Gallery";
import picks from "../../harness/taste/feel-picks.json";
import batch1 from "../../harness/taste/forge1-picks.json";
import batch2 from "../../harness/taste/forge2-picks.json";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

/** a calm tool palette, a warm shop palette, a dark one */
const PALETTES = ["ledger", "lib-moss-sand", "nightdesk"];
const PARTS = ["Button", "Switch", "Quantity", "ChoiceGroup", "Pagination"];

const FEEL_TEXT: Record<Feel, [string, string]> = {
  quiet: [tr("安静"), tr("不移动，只变深一档。适合表格、后台、诊所。")],
  crisp: [tr("清脆"), tr("下沉 1 像素、变深，马上弹回。适合工具和大多数官网。")],
  springy: [tr("有弹性"), tr("轻轻缩一下，松开时稍微过头再回来。适合面向普通人的应用、甜品店、儿童、健身。")],
};
const PAL_TEXT: Record<string, string> = {
  ledger: tr("安静的工具配色"),
  "lib-moss-sand": tr("暖色的店铺配色"),
  nightdesk: tr("深色配色"),
};

type Pick = { palette: string; component: string; feel: Feel; reason: string; judge: string; at: string };

export function Forge() {
  const { registry } = getRegistries();
  const specs = useMemo(() => PARTS.map((t) => demoSpec(t, samples as any)), []);
  const specsFor = useMemo(() => Object.fromEntries(["ProductCard", "SizePicker", "DeliveryCutoff", "CouponCode", "SeatPrice", "ProductZoom"].map((t) => [t, demoSpec(t, samples as any)])), []);
  const list = (picks as { picks: Pick[] }).picks;
  const rules = [picks, batch1, batch2].flatMap((x) => (x as { rules?: { rule: string; from: string }[] }).rules ?? []);
  return (
    <div className="fg">
      <header className="fg-head">
        <h2>{tr("手感对照")}</h2>
        <p>{tr("同样的控件，三种手感、三套配色。按住看变化，松开看它怎么回来。")}</p>
      </header>
      {PALETTES.map((id) => {
        const pal = paletteById(id);
        return (
          <section key={id} className="fg-pal" aria-labelledby={`fg-${id}`}>
            <h3 id={`fg-${id}`}>{PAL_TEXT[id] ?? pal.name}</h3>
            <div className="fg-row">
              {FEELS.map((f) => {
                const style = { ...paletteVars(pal), ...surfaceVars("solid", f === "quiet" ? "quiet" : f === "crisp" ? "standard" : "expressive", "flat", f) } as CSSProperties;
                return (
                  <div key={f} className="fg-cell k-theme" style={style} data-astryx-theme="stone" data-density="comfortable" data-feel={f}>
                    <p className="fg-feel"><b>{FEEL_TEXT[f][0]}</b><span>{FEEL_TEXT[f][1]}</span></p>
                    <div className="fg-btns">
                      <button type="button" className="k-btn primary">{tr("预约")}</button>
                      <button type="button" className="k-btn">{tr("看菜单")}</button>
                    </div>
                    <MotionRoot>
                      {specs.map((s, i) => (
                        <JSONUIProvider key={i} registry={registry} initialState={s.state}>
                          <Renderer spec={s as any} registry={registry} />
                        </JSONUIProvider>
                      ))}
                    </MotionRoot>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      <section className="fg-pal" aria-labelledby="fg-batch1">
        <h3 id="fg-batch1">{tr("工坊做出的新组件")}</h3>
        <p className="fg-note">{tr("每个组件都过了工坊的全部检查。评审从三种版式里挑了默认的一种，下面是它的理由和随后改掉的问题。")}</p>
        <div className="fg-row">
          {(["ProductCard", "SizePicker", "DeliveryCutoff", "CouponCode", "SeatPrice", "ProductZoom"] as const).map((t) => {
            const spec = specsFor[t];
            return (
              <div key={t} className="fg-cell k-theme" style={{ ...paletteVars(paletteById("lib-moss-sand")), ...surfaceVars("solid", "standard", "flat") } as CSSProperties} data-astryx-theme="stone" data-density="comfortable">
                <MotionRoot>
                  <JSONUIProvider registry={registry} initialState={spec.state}>
                    <Renderer spec={spec as any} registry={registry} />
                  </JSONUIProvider>
                </MotionRoot>
              </div>
            );
          })}
        </div>
        <ul className="fg-batch">
          {[...batch1.components, ...batch2.components].map((c) => (
            <li key={c.component}><b>{tr("{component}：默认用 {look}", { component: c.component, look: c.default })}</b><span>{c.reason}</span>{c.fixed.length ? <small>{tr("改掉了：{list}", { list: c.fixed.join("；") })}</small> : null}</li>
          ))}
        </ul>
      </section>
      <section className="fg-picks" aria-labelledby="fg-picks">
        <h3 id="fg-picks">{tr("评审的选择和理由")}</h3>
        {list.length ? (
          <ul>
            {list.map((p, i) => (
              <li key={i}><b>{tr("{palette}的 {component}：{feel}", { palette: PAL_TEXT[p.palette] ?? p.palette, component: p.component, feel: FEEL_TEXT[p.feel]?.[0] ?? p.feel })}</b><span>{p.reason}</span><small>{p.judge}</small></li>
            ))}
          </ul>
        ) : <p>{tr("还没有评审。")}</p>}
        {rules.length ? (
          <>
            <h3>{tr("理由变成的规则")}</h3>
            <ul>{rules.map((r, i) => <li key={i}><b>{r.rule}</b><span>{tr("来自：{reason}", { reason: r.from })}</span></li>)}</ul>
          </>
        ) : null}
      </section>
    </div>
  );
}
