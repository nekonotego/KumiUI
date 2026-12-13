/** 设定：the human layer, all in one place. Every field here changes what the rules and the AI produce. */
import { useEffect, useRef, useState } from "react";
import { CRIT_NAME } from "../engine/judge";
import type { CriterionId } from "../engine/evaluator";
import { api, isDemo } from "../lib/api";
import { defs } from "../catalog/defs";
import { packRules, type Level } from "../kit";
import { LOCKED_RULES, RULE_INFO } from "../engine/ruleInfo";
import { brandPalette, DEFAULT_TASTE, effective, type Taste } from "../taste/taste";
import { checkPalette, palettes } from "../theme/palettes";
import { trIn } from "../i18n/ui";
const tr = trIn("views");
import { reasonLabel } from "./Review";

export function TasteView({ taste, onChange }: { taste: Taste; onChange: (t: Taste) => void }) {
  const set = <K extends keyof Taste>(k: K, v: Taste[K]) => onChange({ ...taste, [k]: v });
  const brand = brandPalette(taste);
  const eff = effective(taste);
  const file = useRef<HTMLInputElement>(null);
  const rules: [string, string, Level][] = [
    ...Object.entries(RULE_INFO).map(([id, t]) => [id, t, (id.startsWith("A") && !["A01", "A02", "A04", "A05", "A06", "A16", "A18", "A20"].includes(id) ? "warn" : "error") as Level] as [string, string, Level]),
    ...packRules.map((r) => [r.id, tr("{title}（模组）", { title: r.title }), r.level] as [string, string, Level]),
  ];
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const comps = Object.keys(defs).filter((n) => !["Shell", "Page", "Row", "Site"].includes(n));

  return (
    <div className="tv">
      <section>
        <h3>{tr("品牌色（60 / 30 / 10）")}</h3>
        <label className="ed-check">
          <input type="checkbox" checked={taste.brand.enabled} onChange={(e) => set("brand", { ...taste.brand, enabled: e.target.checked })} />{" "}{tr("用我的品牌色（会成为默认配色）")}
        </label>
        <div className="tv-colors">
          {(
            [
              ["dominant", tr("60 主色")],
              ["secondary", tr("30 结构色")],
              ["accent", tr("10 强调色")],
              ["ink", tr("正文色")],
            ] as [ "dominant" | "secondary" | "accent" | "ink", string][]
          ).map(([k, label]) => (
            <label key={k}>
              <input type="color" value={taste.brand[k]} onChange={(e) => set("brand", { ...taste.brand, [k]: e.target.value })} />
              <span>{label}</span>
              <span className="num">{taste.brand[k]}</span>
            </label>
          ))}
          <label>
            <span>{tr("名称")}</span>
            <input className="k-search" value={taste.brand.name} onChange={(e) => set("brand", { ...taste.brand, name: e.target.value })} />
          </label>
        </div>
        {brand ? (
          <div className="tv-brand">
            <div className="pg-ratio" style={{ width: 260 }}>
              <span style={{ flex: 60, background: brand.dominant.bg }} />
              <span style={{ flex: 30, background: brand.secondary.bg }} />
              <span style={{ flex: 10, background: brand.accent.bg }} />
            </div>
            <span className="pg-pal-meta">
              {brand.accent.bg !== taste.brand.accent ? tr("强调色对比度不够，已自动加深为 {color}。", { color: brand.accent.bg }) : ""}
              {checkPalette(brand).join(tr("；")) || tr("对比度检查通过")}
            </span>
          </div>
        ) : null}
      </section>

      <section>
        <h3>{tr("自动挑配色时只用这些")}</h3>
        <div className="tv-checks">
          {palettes.map((p) => (
            <label key={p.id} className="ed-check">
              <input type="checkbox" checked={!taste.palettes.length || taste.palettes.includes(p.id)} onChange={() => set("palettes", toggle(taste.palettes.length ? taste.palettes : palettes.map((x) => x.id), p.id))} />
              <span className="tv-sw" style={{ background: p.secondary.bg }} />
              <span className="tv-sw" style={{ background: p.accent.bg }} /> {p.name}
              {eff.avoidPalettes.includes(p.id) ? <span className="k-neg">{tr("（已学到：避开）")}</span> : null}
            </label>
          ))}
        </div>
      </section>

      <section className="tv-row">
        <label>
          {tr("密度")}
          <select className="k-search" value={taste.density} onChange={(e) => set("density", e.target.value as Taste["density"])}>
            <option value="auto">{eff.density === "compact" ? tr("自动（紧凑）") : tr("自动（宽松）")}</option>
            <option value="comfortable">{tr("宽松")}</option>
            <option value="compact">{tr("紧凑")}</option>
          </select>
        </label>
        <label>
          {tr("每页最多行数")}
          <input className="k-search" type="number" min={3} max={12} value={taste.maxRows} onChange={(e) => set("maxRows", Number(e.target.value))} />
        </label>
        <label>
          {tr("交给模型的分数线")}
          <input className="k-search" type="number" min={0} max={100} value={taste.threshold} onChange={(e) => set("threshold", Number(e.target.value))} />
        </label>
        <label>
          {tr("文案语气")}
          <select className="k-search" value={taste.tone} onChange={(e) => set("tone", e.target.value as Taste["tone"])}>
            <option value="plain">{tr("平实具体")}</option>
            <option value="formal">{tr("正式")}</option>
            <option value="friendly">{tr("友好（不卖萌）")}</option>
          </select>
        </label>
      </section>

      <section>
        <h3>{tr("组件")}</h3>
        <p className="pg-note">{tr("禁用：规则和 AI 都不会用，出现了就报错（T01）。偏好：告诉 AI 优先考虑。")}</p>
        <div className="tv-comps">
          {comps.map((n) => (
            <span key={n} className="tv-comp">
              <span>{n}</span>
              <button className="pg-chip" data-on={taste.banned.includes(n) || undefined} onClick={() => set("banned", toggle(taste.banned, n))}>{tr("禁用")}</button>
              <button className="pg-chip" data-on={taste.preferred.includes(n) || undefined} onClick={() => set("preferred", toggle(taste.preferred, n))}>{tr("偏好")}</button>
            </span>
          ))}
        </div>
      </section>

      <section>
        <h3>{tr("检查规则强度")}</h3>
        <p className="pg-note">{tr("结构类规则（S/L00–L02/D）不能关，页面会坏。其余可以改成关闭、提醒或错误。错误会扣更多分，更容易触发交给模型。")}</p>
        <div className="tv-rules">
          {rules.map(([id, title, def]) => (
            <label key={id}>
              <span className="num">{id}</span>
              <span>{title}</span>
              <select
                className="k-search"
                disabled={LOCKED_RULES.has(id)}
                value={taste.ruleLevels[id] ?? "default"}
                onChange={(e) => {
                  const v = e.target.value;
                  const next = { ...taste.ruleLevels };
                  if (v === "default") delete next[id];
                  else next[id] = v as Level;
                  set("ruleLevels", next);
                }}
              >
                <option value="default">{def === "error" ? tr("默认（错误）") : tr("默认（提醒）")}</option>
                {/* "关闭" here is a rule level (Off), not the close button; the empty {s} keeps the two dictionary keys apart */}
                <option value="off">{tr("关闭{s}", { s: "" })}</option>
                <option value="warn">{tr("提醒")}</option>
                <option value="error">{tr("错误")}</option>
              </select>
            </label>
          ))}
        </div>
      </section>

      <section>
        <h3>{tr("给 AI 的话")}</h3>
        <textarea className="ed-json" rows={3} placeholder={tr("例如：我们的用户是会计，数字一律保留两位小数；不要用「洞察」这个词。")} value={taste.notes} onChange={(e) => set("notes", e.target.value)} />
      </section>

      <Agreement />

      <section>
        <h3>{tr("从你的选择中学到的")}</h3>
        <p className="pg-note">{tr("来自「审阅」和编辑器里的采用 / 不要。每一条都可以删掉，删掉的不会再学回来。共 {n} 次决定。每次决定连同当时的页面一起存进本机数据库，用来校准自动评审（", { n: taste.feedback.length })}<code>npm run harness</code>{tr("）；")}<a href="/api/judgments?format=jsonl" download="judgments.jsonl">{tr("导出为数据集")}</a>{tr("。")}</p>
        {taste.learned.filter((l) => !taste.dismissed.includes(l.id)).length === 0 ? <p className="pg-note">{tr("还没有。至少要两三次同样的选择才会形成一条。")}</p> : null}
        <ul className="tv-learned">
          {taste.learned
            .filter((l) => !taste.dismissed.includes(l.id))
            .map((l) => (
              <li key={l.id}>
                <span>{l.text}</span>
                <button className="k-btn ed-mini" onClick={() => set("dismissed", [...taste.dismissed, l.id])}>
                  {tr("删掉")}
                </button>
              </li>
            ))}
        </ul>
      </section>

      <section className="tv-row">
        <button
          className="k-btn"
          onClick={() => {
            const a = document.createElement("a");
            a.href = URL.createObjectURL(new Blob([JSON.stringify(taste, null, 2)], { type: "application/json" }));
            a.download = "kumi.taste.json";
            a.click();
          }}
        >
          {tr("导出 kumi.taste.json")}
        </button>
        <button className="k-btn" onClick={() => file.current?.click()}>{tr("导入")}</button>
        <input
          ref={file}
          type="file"
          accept="application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) onChange({ ...DEFAULT_TASTE, ...JSON.parse(await f.text()) });
          }}
        />
        <button className="k-btn" onClick={() => onChange({ ...taste, feedback: [], learned: [], dismissed: [] })}>{tr("清空决定记录")}</button>
        <button className="k-btn" onClick={() => onChange(structuredClone(DEFAULT_TASTE))}>{tr("全部恢复默认")}</button>
      </section>
    </div>
  );
}

/** How often the rules-only AI judge agrees with the human, and where it doesn't (fed from the judgments table). */
function Agreement() {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    api<any[]>("/api/judgments", undefined, "GET").then(setRows).catch(() => setRows([]));
  }, []);
  const withAi = (rows ?? []).filter((r) => r.scores?.ai?.verdict);
  const agree = withAi.filter((r) => r.scores.ai.verdict === r.decision);
  const dis = withAi.filter((r) => r.scores.ai.verdict !== r.decision).slice(0, 6);
  return (
    <section>
      <h3>{tr("AI 评审和你的选择")}</h3>
      <p className="pg-note">{tr("在「审阅」里每做一次决定，AI 评审也会对同一个页面给出判断（你做完决定后才显示）。两者不一致的地方，就是规则该补的地方；在终端运行")}{" "}<code>npm run harness</code>{" "}{tr("会按这些记录校准评审。")}</p>
      {rows === null ? <p className="pg-note">{tr("读取中…")}</p> : withAi.length === 0 ? (
        <p className="pg-note">{isDemo() ? tr("在线演示不保存判断；本地运行后这里会有数据。") : tr("还没有记录。去「审阅」生成候选，做几次采用 / 不要。")}</p>
      ) : (
        <>
          <div className="tv-agree">
            <div><b>{withAi.length}</b><span>{tr("次判断")}</span></div>
            <div><b>{Math.round((agree.length / withAi.length) * 100)}%</b><span>{tr("AI 和你一致")}</span></div>
            <div><b>{withAi.length - agree.length}</b><span>{tr("次不一致")}</span></div>
          </div>
          {dis.length ? (
            <ul className="tv-dis">
              {dis.map((r) => (
                <li key={r.id}>
                  {tr("「{intent}」你选了{mine}{why}，AI 说{ai}", {
                    intent: r.intent,
                    mine: r.decision === "keep" ? tr("采用") : tr("不要"),
                    why: r.reasons?.length && r.decision === "reject" ? tr("（{list}）", { list: r.reasons.map(reasonLabel).join(tr("、")) }) : "",
                    ai: r.scores.ai.verdict === "keep" ? tr("采用") : tr("不要"),
                  })}
                  {r.scores.ai.weakest?.length ? tr("（它觉得最弱：{list}）", { list: r.scores.ai.weakest.map((k: CriterionId) => CRIT_NAME[k]).join(tr("、")) }) : ""}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
