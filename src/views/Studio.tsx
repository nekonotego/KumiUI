/**
 * 定制 (studio): the guided path from a generated page to a published one.
 *   0 方向   three whole directions far apart (arrangement + palette + surface + density), pick one or mix two
 *   1 模板   3–4 rule-made arrangements, each scored, with what changes vs the current one
 *   2 配色   4 palettes rendered on this page, with contrast/fit problems stated
 *   3 功能   components you can add or remove; each shows its consequence before and after you click
 *   4 质检   the design coach as a publish gate (like Lovable's scan-on-publish), then a share link
 * Feedback appears only when a choice changes something, and it states costs as well as gains.
 */
import { useMemo, useState, type CSSProperties } from "react";
import { motion, AnimatePresence } from "motion/react";
import { variantsOf } from "../editor/variants";
import { directionsFor, mix, type Direction } from "../engine/directions";
import { designBrief } from "../engine/brief";
import { coach, fixAll } from "../editor/coach";
import { insert, remove } from "../editor/ops";
import { defaultProps } from "../editor/defaults";
import { consequences, paletteEffects, type Effect } from "../engine/consequence";
import { profileAll, suggestComponents, type Row } from "../engine/infer";
import { walk, type Spec } from "../engine/spec";
import { choosePalette, palettes, paletteVars, type Palette } from "../theme/palettes";
import { MATERIALS, MOTIONS, SURFACES, recommendStyles, surfaceVars, type Material, type MotionLevel, type Surface } from "../theme/surface";
import { defs } from "../catalog/defs";
import { ZH } from "./galleryCopy";
import { Thumb } from "./Thumb";
import { Icon } from "../components/icons";
import { brandPalette, type Taste } from "../taste/taste";
import { colorsFromImage, parseHexList, rolesFromColors } from "../theme/brandImport";
import { encodeShare, shareUrl } from "../lib/share";
import { lean } from "../lib/api";

const STEPS = ["方向", "模板", "配色", "功能", "质检与发布"] as const;
const EXTRA = ["ChatThread", "AgentRun", "PromptBox", "Checklist", "NotificationCenter", "SlideOver", "WeekCalendar", "FeatureTabs", "Heatmap", "ProgressList", "GoalRing", "LiveFeed", "Ticker", "SortableList", "Inbox", "TabBar", "CommandMenu", "Upload", "ExpandGrid", "PeriodCompare", "Forecast", "Pivot", "Anomalies", "Waterfall", "SlaBoard"];

function Effects({ items, empty }: { items: Effect[]; empty?: string }) {
  if (!items.length) return empty ? <p className="st-fx-empty">{empty}</p> : null;
  return (
    <ul className="st-fx">
      {items.map((e, i) => (
        <li key={i} data-tone={e.tone}>
          <i />
          {e.text}
        </li>
      ))}
    </ul>
  );
}

export function Studio(p: {
  spec: Spec;
  onChange: (s: Spec) => void;
  intent: string;
  taste: Taste;
  datasets: Record<string, Row[]>;
  palette: Palette;
  setPaletteId: (id: string) => void;
  kind: string;
  density: string;
  material: Material;
  setMaterial: (m: Material) => void;
  motionLevel: MotionLevel;
  setMotionLevel: (m: MotionLevel) => void;
  surface: Surface;
  setSurface: (m: Surface) => void;
  setDensity: (d: "compact" | "comfortable") => void;
  toast: (m: string) => void;
  onEdit: () => void;
  setTaste: (t: Taste) => void;
}) {
  const [brandColors, setBrandColors] = useState<string[]>([]);
  const [hexText, setHexText] = useState("");
  const applyBrand = (cols: string[], name: string) => {
    const roles = rolesFromColors(cols);
    if (!roles) return p.toast("没有找到可用的颜色");
    setBrandColors(cols);
    const t = { ...p.taste, brand: { ...p.taste.brand, ...roles, enabled: true, name } };
    p.setTaste(t);
    const pal = brandPalette(t)!;
    p.setPaletteId(pal.id);
    const fx = paletteEffects(pal, p.kind, p.palette);
    const fixed = pal.accent.bg.toLowerCase() !== roles.accent.toLowerCase();
    setLastFx({ title: `用「${name}」的品牌色`, items: [...(fixed ? [{ tone: "note" as const, text: `logo 的主色 ${roles.accent} 在浅底上对比度不够，强调色自动加深到 ${pal.accent.bg}，按钮文字才读得清。` }] : []), ...fx] });
  };
  const [step, setStep] = useState(0);
  const [lastFx, setLastFx] = useState<{ title: string; items: Effect[] } | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const style = (pal: Palette) => paletteVars(pal) as CSSProperties;

  // 0 方向
  const dirs = useMemo(() => directionsFor(p.spec, p.intent, p.kind, p.taste, p.palette), [p.spec, p.intent, p.kind, p.taste, p.palette]);
  const [mixA, setMixA] = useState<Direction["id"]>("steady");
  const [mixB, setMixB] = useState<Direction["id"]>("distinct");
  const dirLook = (d: Direction) => ({ ...paletteVars(d.palette), ...surfaceVars(d.preset.material, d.preset.motion, d.preset.surface) }) as CSSProperties;
  const briefOf = (d: Direction) => {
    const kind = (["tool", "marketing", "content", "commerce"].includes(p.kind) ? p.kind : "tool") as "tool";
    const text = designBrief({ intent: p.intent, kind, palette: d.palette, preset: d.preset, density: d.density, direction: d.name });
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "DESIGN.md"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setLastFx({ title: `「${d.name}」的设计说明已下载`, items: [{ tone: "note", text: "放进 Lovable、v0 的项目说明，或放到代码仓库根目录给 Cursor、Claude Code 读。它们以后做的页面会用这套颜色、字号和间距。" }] });
  };
  const useDirection = (d: Direction) => {
    if (d.layout.id !== "current") p.onChange(d.layout.spec);
    p.setPaletteId(d.palette.id);
    p.setMaterial(d.preset.material); p.setSurface(d.preset.surface); p.setMotionLevel(d.preset.motion);
    p.setDensity(d.density);
    setLastFx({ title: `用「${d.name}」`, items: [{ tone: "note", text: d.pitch }, ...d.costs.map((t) => ({ tone: "bad" as const, text: t }))] });
    setStep(1);
  };

  // 1 模板
  const templates = useMemo(() => {
    const vs = variantsOf(p.spec, p.intent, p.taste).slice(0, 4);
    return vs.map((v) => ({ ...v, fx: v.id === "current" ? [] : consequences(p.spec, v.spec, p.intent, p.taste) }));
  }, [p.spec, p.intent, p.taste]);

  // 2 配色: the automatic pick + three that fit this kind of page, then anything else
  const pals = useMemo(() => {
    const auto = choosePalette(p.kind as never, p.intent);
    const rest = palettes.filter((x) => x.id !== auto.id).sort((a, b) => Number(b.fits.includes(p.kind as never)) - Number(a.fits.includes(p.kind as never)));
    const list = [p.palette, auto, ...rest].filter((x, i, arr) => arr.findIndex((y) => y.id === x.id) === i).slice(0, 4);
    return list.map((x) => ({ pal: x, fx: paletteEffects(x, p.kind, p.palette) }));
  }, [p.kind, p.intent, p.palette]);

  // 3 功能
  const present = useMemo(() => new Map([...walk(p.spec)].map(([k, e]) => [e.type, k])), [p.spec]);
  const candidates = useMemo(() => {
    const fromData = profileAll(p.datasets).flatMap((d) => suggestComponents(d).map((s) => s.component));
    return [...new Set([...fromData, ...EXTRA])].filter((t) => defs[t] && !["Page", "Row", "Shell"].includes(t)).slice(0, 26);
  }, [p.datasets]);
  const toggle = (type: string) => {
    const k = present.get(type);
    const next = k ? remove(p.spec, k) : { ...insert(p.spec, type, defaultProps(type, p.datasets), null).spec, state: p.spec.state };
    const fx = consequences(p.spec, next, p.intent, p.taste);
    setLastFx({ title: `${k ? "去掉" : "加上"}「${ZH[type]?.title ?? type}」`, items: fx });
    p.onChange(next);
  };
  const preview = (type: string) => {
    const k = present.get(type);
    const next = k ? remove(p.spec, k) : { ...insert(p.spec, type, defaultProps(type, p.datasets), null).spec, state: p.spec.state };
    return consequences(p.spec, next, p.intent, p.taste);
  };
  const [hover, setHover] = useState<string | null>(null);
  const hoverFx = useMemo(() => (hover ? preview(hover) : []), [hover, p.spec]);

  // 4 质检
  const ch = useMemo(() => coach(p.spec, p.intent, p.taste, p.datasets), [p.spec, p.intent, p.taste, p.datasets]);
  const errors = ch.issues.filter((i) => i.severity === "error");
  const gate = [
    { ok: errors.length === 0, text: errors.length ? `${errors.length} 个错误（结构或数据绑定出错，页面可能显示不对）` : "没有结构和数据错误" },
    { ok: ch.score >= p.taste.threshold, text: `得分 ${ch.score}，你设的分数线是 ${p.taste.threshold}` },
    { ok: !paletteEffects(p.palette, p.kind).some((e) => e.tone === "bad"), text: paletteEffects(p.palette, p.kind).find((e) => e.tone === "bad")?.text ?? "配色对比度和页面类型都没问题" },
    { ok: ch.issues.filter((i) => i.severity === "warn").length <= 2, text: `${ch.issues.filter((i) => i.severity === "warn").length} 条提醒（风格层面的 AI 味）` },
  ];
  const publish = async () => {
    const code = await encodeShare({ spec: lean(p.spec), intent: p.intent, palette: p.palette.id });
    const url = shareUrl(code);
    setLink(url);
    try {
      await navigator.clipboard.writeText(url);
      p.toast("分享链接已复制");
    } catch {
      p.toast("分享链接已生成");
    }
  };

  return (
    <div className="st">
      <ol className="st-steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button aria-current={i === step || undefined} data-done={i < step || undefined} onClick={() => setStep(i)}>
              <span className="num">{i + 1}</span>
              {s}
            </button>
          </li>
        ))}
      </ol>

      <AnimatePresence mode="wait">
        <motion.section key={step} className="st-body" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          {step === 0 ? (
            <>
              <header className="st-h">
                <h2>先挑一个方向</h2>
                <p>同一页、同一份数据，按三种思路整体排好。挑一个再细调；也可以把一个的排法和另一个的外观拼起来。在别的工具里做页面时，下载设计说明给它照着做。</p>
              </header>
              <div className="st-grid st-dirs">
                {dirs.map((d) => (
                  <article key={d.id} className="st-card">
                    <div className="st-thumb">
                      <div inert aria-hidden>
                        <Thumb spec={d.layout.spec} style={dirLook(d)} density={d.density} width={300} height={200} pageWidth={1100} />
                      </div>
                      <button className="st-thumb-hit" aria-label={`用「${d.name}」这个方向`} onClick={() => useDirection(d)} />
                    </div>
                    <div className="st-card-h"><b>{d.name}</b><span className="st-why">适合：{d.forWhom}</span></div>
                    <p className="st-why">{d.pitch}</p>
                    <Effects items={d.costs.map((t) => ({ tone: "bad" as const, text: t }))} empty="没有明显的代价。" />
                    <div className="st-dir-acts">
                      <button className="k-btn" onClick={() => useDirection(d)}>用这个方向</button>
                      <button className="k-btn" onClick={() => briefOf(d)} aria-label={`下载设计说明：${d.name}（DESIGN.md）`}>下载设计说明</button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="st-mix">
                <label>排法取自
                  <select value={mixA} onChange={(e) => setMixA(e.target.value as Direction["id"])}>{dirs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                </label>
                <label>外观取自
                  <select value={mixB} onChange={(e) => setMixB(e.target.value as Direction["id"])}>{dirs.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
                </label>
                <button className="k-btn" onClick={() => useDirection(mix(dirs.find((d) => d.id === mixA)!, dirs.find((d) => d.id === mixB)!))}>拼起来用</button>
              </div>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <header className="st-h">
                <h2>选一个布局</h2>
                <p>都是同一份数据按规则排出来的。分数是检查器打的，下面写的是换过去会发生什么。</p>
              </header>
              <div className="st-grid">
                {templates.map((v) => (
                  <article key={v.id} className="st-card" data-on={v.id === "current" || undefined}>
                    <div className="st-thumb">
                      <div inert aria-hidden>
                        <Thumb spec={v.spec} style={style(p.palette)} density={v.density ?? p.density} width={300} height={200} pageWidth={1100} />
                      </div>
                      <button className="st-thumb-hit"
                      aria-label={`使用「${v.name}」`}
                      onClick={() => {
                        if (v.id === "current") return;
                        p.onChange(v.spec);
                        setLastFx({ title: `换成「${v.name}」`, items: v.fx });
                      }}
                     />
                    </div>
                    <div className="st-card-h">
                      <b>{v.name}</b>
                      <span className="num st-score" data-low={v.score < p.taste.threshold || undefined}>
                        {v.score}
                      </span>
                    </div>
                    <p className="st-why">{v.why}</p>
                    {v.id === "current" ? <p className="st-fx-empty">当前使用</p> : <Effects items={v.fx.slice(0, 3)} empty="和当前相比没有实质差别，只是排列不同。" />}
                  </article>
                ))}
              </div>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <header className="st-h">
                <h2>选一套配色</h2>
                <p>60% 主色、30% 结构色、10% 强调色。对比度不够或者和页面类型不搭，会直接写出来。</p>
              </header>
              <div className="st-grid">
                <article className="st-card st-brand">
                  <div className="st-brand-drop">
                    <b>
                      从 logo 导入品牌色 <small className="st-pro">实验</small>
                    </b>
                    <p className="st-why">上传 logo（PNG/JPG/SVG），提取主色，生成一套 60/30/10 配色，并自动修正对比度。</p>
                    <label className="k-btn">
                      选择 logo
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          applyBrand(await colorsFromImage(f), f.name.replace(/\.[^.]+$/, ""));
                        }}
                      />
                    </label>
                    <div className="st-hex">
                      <input placeholder="或者粘贴颜色：#0f766e #111827 …" value={hexText} onChange={(e) => setHexText(e.target.value)} />
                      <button className="k-btn" disabled={!parseHexList(hexText).length} onClick={() => applyBrand(parseHexList(hexText), "我的品牌")}>
                        生成
                      </button>
                    </div>
                    {brandColors.length ? (
                      <div className="st-found">
                        {brandColors.map((c) => (
                          <i key={c} style={{ background: c }} title={c} />
                        ))}
                        <span className="num">{brandColors.join(" ")}</span>
                      </div>
                    ) : null}
                  </div>
                </article>
                {pals.map(({ pal, fx }) => (
                  <article key={pal.id} className="st-card" data-on={pal.id === p.palette.id || undefined}>
                    <div className="st-thumb">
                      <div inert aria-hidden>
                        <Thumb spec={p.spec} style={style(pal)} density={p.density} width={300} height={200} pageWidth={1100} />
                      </div>
                      <button className="st-thumb-hit"
                      aria-label={`使用「${pal.name}」`}
                      onClick={() => {
                        p.setPaletteId(pal.id);
                        setLastFx(fx.length ? { title: `换成「${pal.name}」`, items: fx } : null);
                      }}
                     />
                    </div>
                    <div className="st-card-h">
                      <b>{pal.name}</b>
                      <span className="st-sw">
                        <i style={{ background: pal.dominant.bg, flex: 6 }} />
                        <i style={{ background: pal.secondary.bg, flex: 3 }} />
                        <i style={{ background: pal.accent.bg, flex: 1 }} />
                      </span>
                    </div>
                    <p className="st-why">{pal.note}</p>
                    <Effects items={fx} empty={pal.id === p.palette.id ? "当前使用" : undefined} />
                  </article>
                ))}
              </div>
              <header className="st-h st-h2">
                <h2>质感和动效</h2>
                <p>按页面类型和你以前的选择推荐三种组合，点一下整套换上。想细调可以展开“自己逐项选”。</p>
              </header>
              <div className="st-recs">
                {recommendStyles(p.kind, p.intent, p.taste.feedback.filter((f) => f.reasons.includes("太像AI")).length).slice(0, 3).map((r) => {
                  const on = p.material === r.material && p.surface === r.surface && p.motionLevel === r.motion;
                  return (
                    <article key={r.id} className="st-card st-rec" data-on={on || undefined}>
                      <div className="st-thumb">
                        <div inert aria-hidden>
                          <Thumb spec={p.spec} style={{ ...style(p.palette), ...surfaceVars(r.material, "quiet", r.surface) } as CSSProperties} density={p.density} width={300} height={200} pageWidth={1100} />
                        </div>
                        <button className="st-thumb-hit"
                        aria-label={`使用「${r.name}」`}
                        onClick={() => {
                          p.setMaterial(r.material);
                          p.setSurface(r.surface);
                          p.setMotionLevel(r.motion);
                          setLastFx({ title: `质感：${r.name}`, items: [{ tone: "good", text: r.why }, ...SURFACES.find((x) => x.id === r.surface)!.effects.slice(1).map((text) => ({ tone: "note" as const, text }))] });
                        }}
                       />
                      </div>
                      <div className="st-card-h">
                        <b>{r.name}</b>
                        {r.recommended ? <small className="st-recbadge">推荐</small> : null}
                      </div>
                      <p className="st-why">{r.why}</p>
                      <p className="st-why st-rec-parts">{MATERIALS.find((m) => m.id === r.material)!.name} · {SURFACES.find((m) => m.id === r.surface)!.name} · {MOTIONS.find((m) => m.id === r.motion)!.name}</p>
                    </article>
                  );
                })}
              </div>
              <details className="st-more">
                <summary>自己逐项选</summary>
              <div className="st-surf st-surf3">
                <fieldset>
                  <legend>表面（内容卡片）</legend>
                  {SURFACES.map((m) => (
                    <label key={m.id} className="st-opt" data-on={p.surface === m.id || undefined}>
                      <input type="radio" name="surface" checked={p.surface === m.id} onChange={() => { p.setSurface(m.id); setLastFx({ title: `表面：${m.name}`, items: m.effects.map((text, i) => ({ tone: i === 0 ? "good" : "note", text })) }); }} />
                      <span className={`st-srf st-srf-${m.id}`} aria-hidden><i /><i /></span>
                      <b>{m.name}</b>
                      <small>{m.effects[0]}</small>
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>材质（浮层）</legend>
                  {MATERIALS.map((m) => (
                    <label key={m.id} className="st-opt" data-on={p.material === m.id || undefined}>
                      <input type="radio" name="material" checked={p.material === m.id} onChange={() => { p.setMaterial(m.id); setLastFx({ title: `材质：${m.name}`, items: m.effects.map((text, i) => ({ tone: i === 0 ? "good" : "note", text })) }); }} />
                      <span className={`st-mat st-mat-${m.id}`} aria-hidden><i /><b /></span>
                      <b>{m.name}</b>
                      <small>{m.effects[0]}</small>
                    </label>
                  ))}
                </fieldset>
                <fieldset>
                  <legend>动效</legend>
                  {MOTIONS.map((m) => (
                    <label key={m.id} className="st-opt" data-on={p.motionLevel === m.id || undefined}>
                      <input type="radio" name="motion" checked={p.motionLevel === m.id} onChange={() => { p.setMotionLevel(m.id); setLastFx({ title: `动效：${m.name}`, items: m.effects.map((text, i) => ({ tone: i === 0 ? "good" : "note", text })) }); }} />
                      <span className={`st-mot st-mot-${m.id}`} aria-hidden><i /><i /><i /></span>
                      <b>{m.name}</b>
                      <small>{m.effects[0]}</small>
                    </label>
                  ))}
                </fieldset>
              </div>
              </details>
            </>
          ) : null}

          {step === 3 ? (
            <div className="st-feat">
              <div>
                <header className="st-h">
                  <h2>加减功能</h2>
                  <p>鼠标停在一项上，右边会先告诉你加上（或去掉）之后会怎样；点了才真的改。</p>
                </header>
                <div className="st-chips">
                  {candidates.map((t) => {
                    const on = present.has(t);
                    return (
                      <button key={t} className="st-chip" data-on={on || undefined} data-pro={defs[t]?.pack === "pro" || undefined} onMouseEnter={() => setHover(t)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(t)} onClick={() => toggle(t)}>
                        <Icon name={on ? "check" : "add"} size={13} />
                        {ZH[t]?.title ?? t}
                        {defs[t]?.pack === "pro" ? <small>Pro</small> : null}
                      </button>
                    );
                  })}
                </div>
              </div>
              <aside className="st-side">
                {hover ? (
                  <>
                    <b>
                      {present.has(hover) ? "去掉" : "加上"}「{ZH[hover]?.title ?? hover}」会怎样
                    </b>
                    <p className="st-why">{ZH[hover]?.use}</p>
                    <Effects items={hoverFx} empty="对检查结果和版面没有明显影响。" />
                  </>
                ) : (
                  <p className="st-fx-empty">把鼠标移到左边任意一项上。</p>
                )}
              </aside>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="st-pub">
              <div>
                <header className="st-h">
                  <h2>发布前质检</h2>
                  <p>和 Lovable 发布前自动扫一遍安全问题一样，这里发布前扫一遍设计问题。可以直接发布，但没过的项会写在这里。</p>
                </header>
                <ul className="st-gate">
                  {gate.map((g, i) => (
                    <li key={i} data-ok={g.ok || undefined}>
                      <Icon name={g.ok ? "done" : "warning"} size={16} />
                      {g.text}
                    </li>
                  ))}
                </ul>
                <div className="st-actions">
                  {ch.suggestions.some((s) => s.kind === "fix" && (s.delta ?? 0) > 0) ? (
                    <button
                      className="k-btn"
                      onClick={() => {
                        const r = fixAll(p.spec, p.intent, p.taste, p.datasets);
                        p.onChange(r.spec);
                        setLastFx({ title: "全部修复", items: [{ tone: "good", text: `改了 ${r.applied.length} 处：${r.applied.join("、")}` }] });
                      }}
                    >
                      全部修复
                    </button>
                  ) : null}
                  <button className="k-btn" onClick={p.onEdit}>
                    在编辑器里逐块改
                  </button>
                  <button className="k-btn primary" onClick={publish}>
                    {gate.every((g) => g.ok) ? "发布并复制链接" : "仍然发布"}
                  </button>
                </div>
                {link ? (
                  <div className="st-link">
                    <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
                    <a className="k-btn" href={link} target="_blank" rel="noreferrer">
                      打开
                    </a>
                    <p className="st-why">链接里存的是页面结构，不含数据；打开的人看到的是同一个页面，可以“复制一份”接着改。</p>
                  </div>
                ) : null}
              </div>
              <aside className="st-side">
                <b>还能改的地方</b>
                <Effects items={ch.suggestions.slice(0, 6).map((s) => ({ tone: s.kind === "ai" ? "note" : "bad", text: `${s.title}：${s.detail}${s.delta ? `（+${s.delta}）` : ""}` }))} empty="没有发现问题。" />
              </aside>
            </div>
          ) : null}
        </motion.section>
      </AnimatePresence>

      <AnimatePresence>
        {lastFx && lastFx.items.length ? (
          <motion.div className="st-toast" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
            <div className="st-toast-h">
              <b>{lastFx.title}</b>
              <button className="k-iconbtn" aria-label="关闭" onClick={() => setLastFx(null)}>
                <Icon name="close" size={14} />
              </button>
            </div>
            <Effects items={lastFx.items} />
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="st-nav">
        <button className="k-btn" disabled={step === 0} onClick={() => setStep(step - 1)}>
          上一步
        </button>
        <span className="st-nav-score">
          当前 <b className="num">{ch.score}</b> 分
        </span>
        {step < 3 ? (
          <button className="k-btn primary" onClick={() => setStep(step + 1)}>
            下一步：{STEPS[step + 1]}
          </button>
        ) : (
          <span />
        )}
      </div>
    </div>
  );
}
