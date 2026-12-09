/**
 * 审阅：AI and rules propose, the human decides.
 * Every candidate is a full page (arrangement × palette × model). Keep one, or reject with reasons.
 * Decisions go into the taste profile; learn.ts turns patterns into visible adjustments.
 */
import { useMemo, useState, type CSSProperties } from "react";
import { variantsOf } from "../editor/variants";
import { lint } from "../engine/lint";
import { score } from "../engine/score";
import type { Spec } from "../engine/spec";
import { api, lean } from "../lib/api";
import { REASONS, effective, type Feedback, type Reason, type Taste } from "../taste/taste";
import { strategyName } from "../taste/learn";
import { palettes, paletteVars, type Palette } from "../theme/palettes";
import { Thumb } from "./Thumb";
import { judgeLocal, CRIT_NAME } from "../engine/judge";

interface Candidate {
  id: string;
  candidate: string; // what feedback is recorded against
  title: string;
  why: string;
  spec: Spec;
  palette: Palette;
  density: "compact" | "comfortable";
  score: number;
}

/** The AI verdict is revealed only after the human decides, so it can't anchor the human choice. */
function AiAfter(p: { spec: Spec; intent: string; palette: Palette; human: "keep" | "reject" }) {
  const ai = useMemo(() => judgeLocal(p.spec, p.intent, p.palette), [p.spec, p.intent, p.palette]);
  const same = ai.verdict === p.human;
  return (
    <p className="rv-ai" data-same={same || undefined}>
      AI 评审：{ai.verdict === "keep" ? "采用" : "不要"}
      {ai.weakest.length ? `（最弱：${ai.weakest.map((k) => CRIT_NAME[k]).join("、")}）` : ""} · {same ? "和你一致" : "和你不一致，这条会用来校准评审"}
    </p>
  );
}

export function Review(p: {
  spec: Spec;
  intent: string;
  taste: Taste;
  palette: Palette;
  density: "compact" | "comfortable";
  modelReady: boolean;
  onAdopt: (spec: Spec, paletteId: string, density: "compact" | "comfortable") => void;
  onFeedback: (f: Omit<Feedback, "at" | "intent">, judged?: Spec) => void;
}) {
  const [cands, setCands] = useState<Candidate[]>([]);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Reason[]>([]);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState<Record<string, "keep" | "reject">>({});

  const make = async () => {
    setDone({});
    const eff = effective(p.taste);
    const sc = (s: Spec) => score(s, p.intent, lint(s, undefined, p.taste)).total;
    const list: Candidate[] = variantsOf(p.spec, p.intent, p.taste).map((v) => ({
      id: v.id,
      candidate: v.id === "current" ? "rules" : v.id,
      title: v.id === "current" ? "当前页面" : `排法：${v.name}`,
      why: v.why,
      spec: v.spec,
      palette: p.palette,
      density: v.density ?? p.density,
      score: v.score,
    }));
    // two other palettes the human allows and hasn't rejected
    const allowed = palettes.filter((x) => x.id !== p.palette.id && (!p.taste.palettes.length || p.taste.palettes.includes(x.id)) && !eff.avoidPalettes.includes(x.id));
    allowed.slice(0, 2).forEach((pal) => list.push({ id: `palette-${pal.id}`, candidate: "palette", title: `配色：${pal.name}`, why: pal.note, spec: p.spec, palette: pal, density: p.density, score: sc(p.spec) }));
    setCands(list);
    if (p.modelReady) {
      setMsg("正在请模型出一个方案…");
      try {
        const j = await api("/api/generate", { intent: p.intent, forceLLM: true, taste: p.taste, base: lean(p.spec) });
        const s: Spec = { ...j.spec, state: { ...p.spec.state, ...(j.spec.state ?? {}), data: p.spec.state?.data } };
        setCands((c) => [...c, { id: "llm", candidate: "llm", title: `模型方案（${j.model}）`, why: j.log.join("；"), spec: s, palette: p.palette, density: p.density, score: sc(s) }]);
        setMsg("");
      } catch (e) {
        setMsg(`模型方案没有生成：${(e as Error).message}`);
      }
    } else setMsg("没有连接模型，所以只有规则方案和配色方案。在 .env 里放 ANTHROPIC_API_KEY 后会多一个模型方案。");
  };

  return (
    <div className="rv">
      <div className="rv-head">
        <div>
          <h2>审阅</h2>
          <p className="pg-note">规则和模型出方案，你来定。每次「采用」或「不要 + 原因」都会记下来，攒够了就变成看得见、删得掉的偏好（在「设定」里）。</p>
        </div>
        <button className="k-btn primary" onClick={make}>
          生成候选
        </button>
      </div>
      {msg ? <p className="pg-note">{msg}</p> : null}
      <div className="rv-grid">
        {cands.map((c) => (
          <div className="rv-card" key={c.id} data-done={done[c.id]}>
            <Thumb spec={c.spec} style={paletteVars(c.palette) as CSSProperties} density={c.density} />
            <div className="rv-meta">
              <b>{c.title}</b>
              <span className="num">{c.score} 分</span>
            </div>
            <p className="rv-why">{c.why}</p>
            {done[c.id] ? (
              <>
                <p className="rv-done">{done[c.id] === "keep" ? "已采用" : "已记下"}</p>
                <AiAfter spec={c.spec} intent={p.intent} palette={c.palette} human={done[c.id] as "keep" | "reject"} />
              </>
            ) : rejecting === c.id ? (
              <div className="rv-reject">
                <div className="rv-reasons">
                  {REASONS.filter((r) => r !== "很好").map((r) => (
                    <button key={r} className="pg-chip" data-on={reasons.includes(r) || undefined} onClick={() => setReasons((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]))}>
                      {r}
                    </button>
                  ))}
                </div>
                <input className="k-search" style={{ width: "100%" }} placeholder="补充一句（可选），例如：标题太口语" value={note} onChange={(e) => setNote(e.target.value)} />
                <div className="rv-actions">
                  <button className="k-btn" onClick={() => setRejecting(null)}>取消</button>
                  <button
                    className="k-btn primary"
                    disabled={!reasons.length}
                    onClick={() => {
                      p.onFeedback({ candidate: c.candidate, palette: c.palette.id, decision: "reject", reasons, note: note || undefined }, c.spec);
                      setDone((d) => ({ ...d, [c.id]: "reject" }));
                      setRejecting(null);
                      setReasons([]);
                      setNote("");
                    }}
                  >
                    记下
                  </button>
                </div>
              </div>
            ) : (
              <div className="rv-actions">
                <button
                  className="k-btn"
                  onClick={() => {
                    setRejecting(c.id);
                    setReasons([]);
                  }}
                >
                  不要
                </button>
                <button
                  className="k-btn primary"
                  onClick={() => {
                    p.onFeedback({ candidate: c.candidate, palette: c.palette.id, decision: "keep", reasons: ["很好"] }, c.spec);
                    setDone((d) => ({ ...d, [c.id]: "keep" }));
                    p.onAdopt(c.spec, c.palette.id, c.density);
                  }}
                >
                  采用
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      {cands.length === 0 ? <p className="pg-note">点「生成候选」开始。候选包括：几种规则排法、两套你允许的其他配色、以及（连接模型时）一个模型方案。</p> : null}
      <p className="pg-note" style={{ marginTop: 16 }}>
        已记录 {p.taste.feedback.length} 次决定。常被采用的排法：
        {Object.entries(
          p.taste.feedback.filter((f) => f.decision === "keep").reduce<Record<string, number>>((m, f) => ((m[f.candidate] = (m[f.candidate] ?? 0) + 1), m), {}),
        )
          .sort((a, b) => b[1] - a[1])
          .map(([k, n]) => `${strategyName(k)} ×${n}`)
          .join("，") || "还没有"}
      </p>
    </div>
  );
}
