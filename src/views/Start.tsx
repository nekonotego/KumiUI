/**
 * 首页 = the product's front door: say what you want, see what was heard, answer the few questions that change the
 * page, watch the page take shape, then open it. The preview on the right is the real output of the composer, drawn
 * with the catalog's own components: the page explains the product by being it.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { compose } from "../engine/compose";
import { lint } from "../engine/lint";
import { missingLabel, parseOffers, understand, wantsSite, type Facts, type Goal, type Question } from "../engine/intake";
import type { Trade } from "../theme/trades";
import { choosePalette, paletteVars, type Palette } from "../theme/palettes";
import "../theme/library";
import { paletteOptions } from "../engine/brief";
import type { Row } from "../engine/infer";
import { Thumb } from "./Thumb";
import { homeSpec } from "./homeSpec";
import { JSONUIProvider, Renderer } from "@json-render/react";
import { getRegistries } from "../registry";
import { MotionRoot } from "../components/motion";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

type Go = (v: "gate" | "pricing" | "gallery" | "projects") => void;
const EXAMPLES: string[] = [tr("一家咖啡店的官网"), tr("牙科诊所的网站，可以在线预约"), tr("摄影工作室的作品集网站"), tr("电商订单后台"), tr("客服工单，要搜索和分页"), tr("SaaS 订阅指标")];
// a chosen trade is added to the request as a word the trade table reads, so the palette and layout follow it
// i18n-skip-start
const TRADE_WORD: Partial<Record<Trade, string>> = { "consumer-product": "brand", devtool: "developer", ai: "AI", fintech: "fintech" };
// i18n-skip-end
const SITE = tr("网站");

/** three made-up businesses for the pictures on this page. They are marked as examples wherever they are shown. */
const DEMOS: { label: string; intent: string; facts: Facts }[] = [
  { label: tr("咖啡店"), intent: tr("一家咖啡店的官网"), facts: { name: tr("青叶咖啡"), about: tr("三轩茶屋的自家烘焙咖啡店，每天现烤。"), goal: "visit", offers: [{ name: tr("手冲 今日豆子"), price: "¥650" }, { name: tr("拿铁"), price: "¥580" }, { name: tr("肉桂卷"), price: "¥420" }], hours: tr("周三至周一 8:00–20:00，周二休息"), address: tr("东京都世田谷区三轩茶屋 2-14-3"), phone: "03-1234-5678" } },
  { label: tr("牙科诊所"), intent: tr("牙科诊所的网站，可以在线预约"), facts: { name: tr("枫叶牙科"), about: tr("一般牙科和儿童牙科，周六也看诊。"), goal: "book", offers: [{ name: tr("初诊检查"), price: "¥3,300" }, { name: tr("洗牙"), price: "¥5,500" }], hours: tr("周一至周六 9:30–18:30"), address: tr("横滨市青叶区美丽丘 1-5-2"), phone: "045-123-4567" } },
  { label: tr("摄影工作室"), intent: tr("摄影工作室的作品集网站"), facts: { name: tr("北窗摄影"), about: tr("给小店和手艺人拍照：菜单、空间、人物。"), goal: "contact", offers: [{ name: tr("半天拍摄"), price: "¥48,000" }, { name: tr("整天拍摄"), price: "¥88,000" }] } },
];
const FREE_HEROES = ["editorial", "split", "centred", "statement"] as const;
const HERO_NAME: Record<(typeof FREE_HEROES)[number], string> = { editorial: tr("文字主导"), split: tr("左右分栏"), centred: tr("居中"), statement: tr("大字宣言") };
const TASKS: { label: string; demo?: number; intent?: string }[] = [{ label: tr("店铺的网站"), demo: 0 }, { label: tr("订单后台"), intent: tr("电商订单后台") }, { label: tr("预约申请"), demo: 1 }];

/** a live page drawn to the width of its box */
function Live({ spec, style, density, ratio = 0.9 }: { spec: Parameters<typeof Thumb>[0]["spec"]; style: CSSProperties; density?: string; ratio?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  useEffect(() => {
    const el = box.current; if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setW(Math.max(240, Math.round(el.clientWidth))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return <div ref={box} className="start-live">{/* drawn at its real size, never scaled down: text in the proof must be as readable as text anywhere else */}
    <Thumb spec={spec} style={style} density={density} width={w} height={Math.round(Math.max(w * ratio, 420))} pageWidth={w} /></div>;
}

/** the hero's stage: real pages for three kinds of business, switched by tabs */
function Stage({ datasets }: { datasets: Record<string, Row[]> }) {
  const [at, setAt] = useState(0);
  // three different jobs, so the stage shows more of the catalog than one price list: a shop's site, a back office, a booking flow
  const pages = useMemo(() => TASKS.map((t) => { const d = t.demo != null ? DEMOS[t.demo] : null; const intent = d?.intent ?? t.intent!;
    const spec = compose(intent, datasets, d ? { facts: d.facts } : {}).spec; return { spec, style: paletteVars(choosePalette(d ? "marketing" : "tool", intent)) as CSSProperties }; }), [datasets]);
  return (
    <div className="start-stage">
      <div className="start-stage-bar" role="tablist" aria-label={tr("示例页面")}>
        {TASKS.map((d, i) => <button key={d.label} role="tab" aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}
          onKeyDown={(e) => { const n = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (n) { const j = (at + n + TASKS.length) % TASKS.length; setAt(j); (e.currentTarget.parentElement?.children[j] as HTMLElement | undefined)?.focus(); } }}>{d.label}</button>)}
        <span>{tr("示例 · 由 KumiUI 生成")}</span>
      </div>
      <div role="tabpanel" aria-label={TASKS[at].label} className="start-stage-body" tabIndex={0} key={at}><Live spec={pages[at].spec} style={pages[at].style} /></div>
    </div>
  );
}

/** the four steps, each shown with the real thing it produces for one example request (not a drawing of it) */
function Steps({ datasets }: { datasets: Record<string, Row[]> }) {
  const eg = tr("一家咖啡店的官网，叫「青叶咖啡」，不要分页");
  const u = useMemo(() => understand(eg), [eg]);
  const page = useMemo(() => { const d = DEMOS[0]; const r = compose(d.intent, datasets, { facts: d.facts }); return { n: Object.keys(r.spec.elements).length, errors: lint(r.spec).filter((x) => x.severity === "error").length, warns: lint(r.spec).filter((x) => x.severity === "warn").length }; }, [datasets]);
  return (
    <section className="start-steps" aria-labelledby="start-s">
      <h2 id="start-s" className="k-site">{tr("一句话是怎么变成页面的")}</h2>
      <p className="start-steps-eg">{tr("例子：")}<q>{eg}</q></p>
      <ol>
        <li><b>{tr("听")}</b><span>{tr("先把听到的列出来，听错了在动手之前就能改。")}</span>
          <dl className="start-heard">{u.heard.slice(0, 4).map((h) => <div key={h.label}><dt>{h.label}</dt><dd>{h.value}</dd></div>)}</dl></li>
        <li><b>{tr("问")}</b><span>{tr("只问会改变页面的问题；请求里说过的不再问。")}</span>
          <ul className="start-steps-q">{u.questions.slice(0, 4).map((q) => <li key={q.key}>{q.ask}</li>)}</ul></li>
        <li><b>{tr("拼")}</b><span>{tr("用目录里的组件拼出来，内容只来自你。")}</span>
          <p className="start-steps-n"><b className="num">{page.n}</b>{tr("个元素组成了上面那个咖啡店页面")}</p></li>
        <li><b>{tr("查")}</b><span>{tr("页面定义先过规则检查；浏览器里的检查另外跑。")}</span>
          <p className="start-steps-n"><b className="num">{page.errors}</b>{tr("个错误，{n} 条提醒", { n: page.warns })}</p></li>
      </ol>
    </section>
  );
}

/** "the same page, your call": palette, first screen and density changed live on one page */
function Freedom({ datasets }: { datasets: Record<string, Row[]> }) {
  const d = DEMOS[2]; // a different business from the stage above
  const pals = useMemo<Palette[]>(() => { const first = choosePalette("marketing", d.intent); return [first, ...paletteOptions("marketing", d.intent, first.id, 3)]; }, [d.intent]);
  const [pal, setPal] = useState(0);
  const [hero, setHero] = useState<string>(FREE_HEROES[0]);
  const [dense, setDense] = useState(false);
  const spec = useMemo(() => compose(d.intent, datasets, { facts: d.facts, hero }).spec, [d, datasets, hero]);
  return (
    <section className="start-free" aria-labelledby="start-f">
      <div className="start-free-ctl k-site">
        <h2 id="start-f">{tr("内容是你的，样子也由你定")}</h2>
        <p>{tr("同一份内容，换配色、换首屏的排法、换疏密，页面立刻跟着变。配色的文字对比度事先都算过；整页在浏览器里的检查用“检查网页”来跑。")}</p>
        <fieldset><legend>{tr("配色")}</legend>
          <div className="start-swatches">{pals.map((x, i) => (
            <label key={x.id} data-on={i === pal || undefined}><input type="radio" name="free-pal" checked={i === pal} onChange={() => setPal(i)} />
              <i style={{ background: x.dominant.bg }} /><i style={{ background: x.secondary.bg }} /><i style={{ background: x.accent.bg }} /><span>{x.name}</span></label>))}</div>
        </fieldset>
        <fieldset><legend>{tr("首屏的排法")}</legend>
          <div className="start-chips">{FREE_HEROES.map((h) => <label key={h} data-on={h === hero || undefined}><input type="radio" name="free-hero" checked={h === hero} onChange={() => setHero(h)} /><span>{HERO_NAME[h]}</span></label>)}</div>
        </fieldset>
        <fieldset><legend>{tr("疏密")}</legend>
          <div className="start-chips">{[false, true].map((c) => <label key={String(c)} data-on={c === dense || undefined}><input type="radio" name="free-den" checked={c === dense} onChange={() => setDense(c)} /><span>{c ? tr("紧凑") : tr("宽松")}</span></label>)}</div>
        </fieldset>
      </div>
      <div className="start-stage"><div className="start-stage-bar"><span>{tr("示例 · 由 KumiUI 生成")}</span></div><Live spec={spec} style={paletteVars(pals[pal]) as CSSProperties} density={dense ? "compact" : "comfortable"} /></div>
    </section>
  );
}

export function Start(p: { datasets: Record<string, Row[]>; density: string; themeStyle: CSSProperties; onRun: (intent: string, facts?: Facts) => void; onGo: Go }) {
  const home = useMemo(() => homeSpec(), []);
  const { registry } = getRegistries();
  // our own page wears a palette from the library, like any customer's page would
  const pageStyle = useMemo(() => ({ ...p.themeStyle, ...paletteVars(choosePalette("marketing", "design studio")), "--font-display": "var(--font-ui)" }) as CSSProperties, [p.themeStyle]);
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [facts, setFacts] = useState<Facts>({});
  const [offerText, setOfferText] = useState("");

  const heardRef = useRef<HTMLHeadingElement>(null);
  // after "Start", reading continues at what was heard (keyboard and screen-reader users land there too)
  useEffect(() => { if (!asked) return; heardRef.current?.focus({ preventScroll: true }); heardRef.current?.closest("section")?.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [asked]);
  const request = useMemo(() => {
    if (!asked) return "";
    const site = understand(asked, facts).site;
    const trade = facts.trade ? ` ${TRADE_WORD[facts.trade] ?? facts.trade}` : "";
    const word = site && !wantsSite(asked) ? " " + SITE : "";
    return asked + trade + word;
  }, [asked, facts]);
  const u = useMemo(() => (asked ? understand(request, facts) : null), [asked, request, facts]);
  // the questions as first asked: answering one must not make its field disappear while the person is typing in it
  const questions = useMemo(() => (asked ? understand(asked, {}).questions : []), [asked]);
  const built = useMemo(() => {
    if (!asked) return null;
    const r = compose(request, p.datasets, u?.site ? { facts } : {});
    const kind = Object.values(r.spec.elements).some((e) => e.type === "Site") ? "marketing" : "tool";
    const pal = choosePalette(kind, request);
    return { ...r, style: paletteVars(pal) as CSSProperties, palette: pal.name, errors: lint(r.spec).filter((x) => x.severity === "error").length };
  }, [asked, request, facts, u?.site, p.datasets]);

  const set = (k: Question["key"], v: string) => {
    if (k === "offers") { setOfferText(v); setFacts((f) => ({ ...f, offers: parseOffers(v) })); }
    else if (k === "trade") setFacts((f) => ({ ...f, trade: (v || undefined) as Trade | undefined }));
    else if (k === "goal") setFacts((f) => ({ ...f, goal: (v || undefined) as Goal | undefined }));
    else setFacts((f) => ({ ...f, [k]: v }));
  };
  const val = (k: Question["key"]): string => (k === "offers" ? offerText : String((facts as Record<string, unknown>)[k] ?? ""));
  const begin = (t: string) => { const x = t.trim(); if (!x) return; setText(x); setAsked(x); setFacts({}); setOfferText(""); };

  return (
    <div className="start">
      <section className="start-top" aria-labelledby="start-h">
        <div className="start-top-in">
          <div className="start-top-text k-site">
            <p className="start-eyebrow">{tr("给小店老板，和替客户做网站的人")}</p>
            <h1 id="start-h">{tr("说出你要的页面。先确认听懂了，再做。")}</h1>
            <p>{tr("写一句你要什么。KumiUI 先告诉你它听到了什么、还差什么，再只用你给的内容拼出页面。你拿到的是：可以预览和修改的页面，以及能交给 Claude Code、Cursor 写成代码的页面定义和设计说明。")}</p>
            <form className="start-ask" onSubmit={(e) => { e.preventDefault(); begin(text); }}>
              <label htmlFor="start-in">{tr("你要什么页面？")}</label>
              <div className="start-ask-row">
                <textarea id="start-in" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("例如：一家咖啡店的官网，要能看到价目和营业时间")}
                  onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); begin(text); } }} />
                <button type="submit" className="k-btn primary lp-big">{tr("开始")}</button>
              </div>
            </form>
            <ul className="start-eg" aria-label={tr("例子")}>
              {EXAMPLES.map((x) => <li key={x}><button type="button" onClick={() => begin(x)}>{x}</button></li>)}
            </ul>
          </div>
          <Stage datasets={p.datasets} />
        </div>
      </section>

      {u && built ? (
        <section className="start-work" aria-labelledby="start-w">
          <div className="start-left k-site">
            <h2 id="start-w" ref={heardRef} tabIndex={-1}>{tr("我听到的是")}</h2>
            <dl className="start-heard">
              {u.heard.map((h) => <div key={h.label}><dt>{h.label}</dt><dd>{h.value}</dd></div>)}
            </dl>
            {questions.length ? (
              <>
                <h2>{tr("再告诉我这几件事（都可以先不填）")}</h2>
                <div className="start-qs">
                  {questions.map((q) => (
                    <div className="start-q" key={q.key}>
                      {q.kind === "choice" ? (
                        <fieldset>
                          <legend>{q.ask}</legend>
                          <div className="start-chips">
                            {q.options!.map((o) => (
                              <label key={o.value} data-on={val(q.key) === o.value || undefined}>
                                <input type="radio" name={`q-${q.key}`} checked={val(q.key) === o.value} onChange={() => set(q.key, o.value)} />
                                <span>{o.label}</span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                      ) : (
                        <>
                          <label htmlFor={`q-${q.key}`}>{q.ask}</label>
                          {q.kind === "lines"
                            ? <textarea id={`q-${q.key}`} rows={3} value={val(q.key)} placeholder={q.placeholder} onChange={(e) => set(q.key, e.target.value)} />
                            : <input id={`q-${q.key}`} value={val(q.key)} placeholder={q.placeholder} onChange={(e) => set(q.key, e.target.value)} />}
                        </>
                      )}
                      <small>{q.why}</small>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
          </div>
          <div className="start-right">
            <h2>{tr("页面现在长这样")}</h2>
            <div className="start-stage"><Live spec={built.spec} style={built.style} density={p.density} /></div>
            <ul className="start-facts">
              <li>{tr("配色：{name}", { name: built.palette })}</li>
              <li>{built.errors ? tr("页面定义的规则检查：{n} 个错误", { n: built.errors }) : tr("页面定义的规则检查：通过。浏览器里的检查还没跑，打开页面后可以跑。")}</li>
              {u.site ? <li data-warn={u.missing.length > 0 || undefined}>{u.missing.length ? tr("还没给、所以页面上没有的：{list}", { list: u.missing.map(missingLabel).join("、") }) : tr("访客会找的内容都有了")}</li> : null}
            </ul>
            <button type="button" className="k-btn primary lp-big" onClick={() => p.onRun(request, u.site ? facts : undefined)}>{tr("打开这个页面，继续改")}</button>
          </div>
        </section>
      ) : null}

      <Steps datasets={p.datasets} />

      <Freedom datasets={p.datasets} />

      <div className="start-page k-theme" style={pageStyle} data-astryx-theme="stone" data-density="comfortable">
        <MotionRoot>
          <JSONUIProvider registry={registry} initialState={home.state}>
            <Renderer spec={home as never} registry={registry} />
          </JSONUIProvider>
        </MotionRoot>
      </div>

      <section className="start-more" aria-label={tr("其他入口")}>
        <button type="button" className="k-btn" onClick={() => p.onGo("gate")}>{tr("我已经有网页，只想检查")}</button>
        <button type="button" className="k-btn" onClick={() => p.onGo("gallery")}>{tr("看全部组件")}</button>
        <button type="button" className="k-btn" onClick={() => p.onGo("projects")}>{tr("我保存的页面")}</button>
        <button type="button" className="k-btn" onClick={() => p.onGo("pricing")}>{tr("价格")}</button>
      </section>
    </div>
  );
}
