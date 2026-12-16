/**
 * Component attack: every catalog component under hostile data, then random combinations under every style preset.
 *
 *   npx vite scripts/adv --config vite.config.ts --port 5180 &      # the test bench (dev only)
 *   npx tsx scripts/adv/attack-components.ts [--only Kanban,DataTable] [--combos 40] [--out harness/adv.json] [--palettes] [--props]
 *
 * Per (component × data variant), in a real browser:
 *   crash (page error / nothing rendered), junk text (NaN, undefined, [object Object], Invalid Date, Infinity),
 *   phone overflow (390px), text clipped without a way to read it, axe WCAG 2.2 AA + best practices.
 * Combinations add what only appears when parts meet: duplicate ids, two h1 / unlabelled duplicate landmarks,
 * floating layers overlapping, page height, and findings no single part had on its own.
 */
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import "../../src/packs";   // pack components (and their scenes) are attacked like built-in ones
import { defs } from "../../src/catalog/defs";
import { recipes } from "../../src/engine/recipes";
import { defaultProps } from "../../src/editor/defaults";
import { fillNullable, withData, type Spec } from "../../src/engine/spec";
import { ZH } from "../../src/views/galleryCopy";
import { samples } from "../../src/data/samples";
import { compose } from "../../src/engine/compose";
import { lint } from "../../src/engine/lint";
import { palettes } from "../../src/theme/palettes";
import { LIBRARY } from "../../src/theme/library";
import { HERO_LAYOUTS } from "../../src/catalog/heroLayouts";
import { PRESETS } from "../../src/theme/surface";
import { encodeShare } from "../../src/lib/share";
import { findChrome, axeSource } from "../../src/check/page/node";

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const BASE = arg("--base") ?? "http://localhost:5180/lab.html";
const ONLY = arg("--only")?.split(",");
const COMBOS = Number(arg("--combos") ?? 40);
const OUT = arg("--out") ?? "harness/adv.json";
const SKIP = new Set(["Shell", "Page", "Row", "Site", "Screens", "Screen"]);

type Rows = Record<string, any[]>;
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const LONG_WORD = "Supercalifragilisticexpialidocious_customer_reference_0000000000000000";
const longStr = (s: string) => `${s} ${"非常长的中文内容用来测试换行和截断".repeat(3)} ${LONG_WORD}`;
const mapRows = (d: Rows, f: (r: any, i: number) => any): Rows => Object.fromEntries(Object.entries(d).map(([k, rows]) => [k, rows.map(f)]));
const mapVals = (r: any, f: (v: any, k: string) => any) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, f(v, k)]));

/** hostile data: the same component, fed what real customers' data looks like on a bad day */
const VARIANTS: Record<string, (d: Rows) => Rows> = {
  normal: (d) => d,
  empty: (d) => Object.fromEntries(Object.keys(d).map((k) => [k, []])),
  one: (d) => Object.fromEntries(Object.entries(d).map(([k, r]) => [k, r.slice(0, 1)])),
  many: (d) => Object.fromEntries(Object.entries(d).map(([k, r]) => [k, Array.from({ length: Math.min(600, r.length * 30) }, (_, i) => ({ ...r[i % r.length], id: `${r[i % r.length]?.id ?? "r"}-${i}` }))])),
  long: (d) => mapRows(d, (r) => mapVals(r, (v, k) => (typeof v === "string" && !/date|time|at$|day|id$/i.test(k) && !/^\d{4}-\d{2}/.test(v) ? longStr(v) : v))),
  huge: (d) => mapRows(d, (r, i) => mapVals(r, (v) => (typeof v === "number" ? (i % 2 ? -1 : 1) * v * 1e7 + 0.123456 : v))),
  nulls: (d) => mapRows(d, (r, i) => mapVals(r, (v, k) => (i % 2 && !/^id$/i.test(k) ? null : v))),
};

/** props a scene actually gives this component: the demo for components with no gallery demo (pack components) */
let fromScenes: Record<string, any> | null = null;
function sceneProps(type: string) {
  if (!fromScenes) {
    fromScenes = {};
    for (const r of recipes) {
      try {
        const sp = compose(r.label, samples as any, { only: r.id, product: "我的工作台" }).spec;
        for (const el of Object.values(sp.elements)) fromScenes[el.type] ??= el.props;
      } catch { /* a scene that needs data the samples lack */ }
    }
  }
  return fromScenes[type] ?? {};
}

function demo(type: string): Spec {
  const base = { ...defaultProps(type, samples as any), ...(ZH[type]?.demo ?? {}) };
  const props = fillNullable(type, Object.keys(base).length ? base : sceneProps(type));
  const elements: Spec["elements"] = { demo: { type, props, children: [] } };
  if (type === "Panel") { elements.demo.children = ["i1"]; elements.i1 = { type: "Input", props: fillNullable("Input", ZH.Input.demo!), children: [] }; }
  if (type === "Section" || type === "Band") { elements.demo.children = ["c"]; elements.c = { type: "BarList", props: fillNullable("BarList", { ...defaultProps("BarList", samples as any), limit: 5 }), children: [] }; }
  return withData({ root: "demo", elements }, samples as any);
}

/** props also get hostile text: titles/labels/descriptions are where customers paste long copy */
function hostileProps(spec: Spec, variant: string): Spec {
  const s = clone(spec);
  // lists and fields that come in through props (KeyValue items, booking days, files…) get the same treatment as datasets
  const nullHalf = (o: any, i: number) => (o && typeof o === "object" && !Array.isArray(o) && i % 2 ? Object.fromEntries(Object.entries(o).map(([k, v], j) => [k, j === 0 ? v : null])) : o);
  const deep = (v: any): any => {
    if (Array.isArray(v)) {
      if (variant === "empty") return [];
      if (variant === "one") return v.slice(0, 1).map(deep);
      if (variant === "many") return Array.from({ length: Math.min(200, Math.max(v.length, 1) * 25) }, (_, i) => deep(v[i % Math.max(v.length, 1)]));
      if (variant === "nulls") return v.map((x, i) => deep(nullHalf(x, i)));
      return v.map(deep);
    }
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)]));
    if (variant === "huge" && typeof v === "number") return v * 1e7 + 0.123456;
    return v;
  };
  for (const el of Object.values(s.elements)) {
    if (["Row", "Page", "Shell"].includes(el.type)) continue;
    if (variant === "long") { for (const [k, v] of Object.entries(el.props ?? {})) if (typeof v === "string" && /title|label|desc|text|heading|body|placeholder|cta|name/i.test(k)) (el.props as any)[k] = longStr(v); }
    else if (variant !== "normal") el.props = Object.fromEntries(Object.entries(el.props ?? {}).map(([k, v]) => [k, Array.isArray(v) || (v && typeof v === "object") ? deep(v) : variant === "huge" && typeof v === "number" ? v * 1e7 : v]));
  }
  return s;
}

const PROBE = `(() => {
  const root = document.querySelector('.pg-preview') || document.body;
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const text = root.innerText || '';
  const junk = [...new Set((text.match(/\\bNaN\\b|\\bundefined\\b|\\[object Object\\]|Invalid Date|\\bInfinity\\b|(?<![\\w-])null(?![\\w-])/g) || []))];
  const clipped = [];
  for (const e of root.querySelectorAll('*')) {
    if (!vis(e) || e.getBoundingClientRect().width <= 2) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 3);
    if (!own) continue;
    const cs = getComputedStyle(e);
    const cut = (e.scrollWidth > e.clientWidth + 2 && (cs.overflowX === 'hidden' || cs.overflow === 'hidden')) || (e.scrollHeight > e.clientHeight + 2 && cs.overflowY === 'hidden' && cs.webkitLineClamp === 'none');
    if (cut && cs.textOverflow !== 'ellipsis' && cs.webkitLineClamp === 'none' && !e.title && !e.closest('[title]')) clipped.push(e.tagName.toLowerCase() + '.' + ((e.getAttribute('class') || '').split(' ')[0]));
  }
  const ids = {}; for (const e of document.querySelectorAll('[id]')) ids[e.id] = (ids[e.id] || 0) + 1;
  const dupIds = Object.entries(ids).filter(([, n]) => n > 1).map(([k]) => k);
  const h1 = [...document.querySelectorAll('h1')].filter((e) => !e.classList.contains('k-sr')).length;
  const fixed = [...root.querySelectorAll('*')].filter((e) => vis(e) && ['fixed', 'sticky'].includes(getComputedStyle(e).position)).map((e) => { const r = e.getBoundingClientRect(); return { c: (e.getAttribute('class') || '').split(' ')[0], x: r.x, y: r.y, w: r.width, h: r.height, p: getComputedStyle(e).position }; });
  const overlap = [];
  for (let i = 0; i < fixed.length; i++) for (let j = i + 1; j < fixed.length; j++) { const a = fixed[i], b = fixed[j]; if (a.p === 'fixed' && b.p === 'fixed' && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlap.push(a.c + '×' + b.c); }
  return { h: Math.round(root.getBoundingClientRect().height), textLen: text.trim().length, junk, clipped: [...new Set(clipped)].slice(0, 6), clippedN: clipped.length,
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    wide: [...root.querySelectorAll('*')].filter((e) => { if (!vis(e) || e.getBoundingClientRect().right <= innerWidth + 1 || e.closest('[role=region]')) return false; for (let a = e.parentElement; a && a !== root; a = a.parentElement) { const o = getComputedStyle(a); if (o.overflowX !== 'visible' || o.overflow !== 'visible') return false; } return e.parentElement && e.parentElement.getBoundingClientRect().right <= innerWidth + 1; }).slice(0, 3).map((e) => e.tagName.toLowerCase() + '.' + ((e.getAttribute('class') || '').split(' ')[0]) + ' in ' + (e.parentElement.getAttribute('class') || e.parentElement.tagName) + ':' + Math.round(e.getBoundingClientRect().right) + ' ' + getComputedStyle(e.parentElement).overflowWrap + '/' + getComputedStyle(e.parentElement).width + '/' + getComputedStyle(e.parentElement.parentElement).display + ' ' + (e.textContent || '').slice(0, 40)), dupIds: dupIds.slice(0, 6), h1, overlap: [...new Set(overlap)] };
})()`;
const AXE = `axe.run(document.querySelector('.pg-preview') || document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } }).then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, at: v.nodes.slice(0, 2).map(n => n.target.join(' ')) })))`;

async function main() {
  const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const axe = axeSource();
  const errs: string[] = [];
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errs.push(String(e.message).slice(0, 160)));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|Download the React DevTools|Failed to load resource/.test(m.text())) errs.push("console: " + m.text().slice(0, 160)); });
  // missing files are reported by address; the bench has no public/ folder, so the CompareSlider demo images are expected to miss
  page.on("response", (r) => { if (r.status() >= 400 && !/\/compare\/|favicon/.test(r.url())) errs.push(`${r.status()} ${r.url().slice(0, 120)}`); });

  await page.goto(BASE, { waitUntil: "load" });
  await page.addScriptTag({ content: axe });
  let loads = 0;
  async function probe(spec: Spec, title: string, hash = "", width = 1440) {
    errs.length = 0;
    if (page.viewportSize()?.width !== width) await page.setViewportSize({ width, height: 900 });
    const code = await encodeShare({ spec, intent: title, palette: null, title });
    // fresh page every 150 renders so leaks from earlier components do not pile up
    if (++loads % 150 === 0) { await page.goto(BASE, { waitUntil: "load" }); await page.addScriptTag({ content: axe }); }
    await page.evaluate((h) => { document.body.dataset.ready = "0"; location.hash = h; }, `${code}${hash}&n=${loads}`);
    const ok = await page.waitForSelector("body[data-ready='1']", { timeout: 8000 }).then(() => true, () => false);
    await page.waitForTimeout(250);
    if (!ok) errs.push("页面 8 秒内没有渲染完");
    const p: any = await page.evaluate(PROBE);
    if (width > 400 && !(await page.evaluate("typeof axe !== 'undefined'"))) await page.addScriptTag({ content: axe });
    const ax: any[] = width > 400 ? await page.evaluate(AXE) : [];
    return { ...p, ax, errs: [...errs] };
  }

  /* ── --props: settings the single-component run does not reach, because it only draws each component's default
     demo: every first-screen layout (with and without pictures), a table with a fixed header and rows that open, a
     four-column masonry. Each under every kind of hostile data at 1440, 768 and 390. ── */
  if (process.argv.includes("--props")) {
    const pics = [0, 1, 2].map((i) => ({ src: "./compare/after.webp", alt: `示例图片 ${i + 1}` }));
    const table = demo("DataTable"), src = (table.elements.demo.props as any).source as string;
    const fields = Object.keys(((table.state as any).data?.[src] ?? [{}])[0] ?? {}).slice(0, 4);
    const cases: [string, Record<string, unknown>, string][] = [
      ...HERO_LAYOUTS.map((l): [string, Record<string, unknown>, string] => ["Hero", { layout: l }, `Hero · ${l}`]),
      ...(["product", "photo", "place", "film", "collage", "triptych"] as const).map((l): [string, Record<string, unknown>, string] => ["Hero", { layout: l, images: pics, facts: [{ label: "营业时间", value: "周一至周日 8:00–20:00，周二休息" }, { label: "地址", value: "东京都世田谷区三轩茶屋 1-2-3 青叶大楼 1 层" }] }, `Hero · ${l} + 图片`]),
      ["DataTable", { sticky: true, detail: fields }, "DataTable · sticky + detail"], ["Masonry", { columns: 4 }, "Masonry · 4 列"], ["Masonry", { columns: 2 }, "Masonry · 2 列"],
    ];
    const rows: string[] = []; let n = 0;
    for (const [type, over, name] of cases) {
      const base = demo(type); base.elements.demo.props = { ...base.elements.demo.props, ...over };
      for (const [v, f] of Object.entries(VARIANTS)) {
        const spec = hostileProps({ ...base, state: { ...base.state, data: f(clone((base.state as any).data)) } }, v);
        // hostileProps rewrites list props; the setting under test stays
        spec.elements.demo.props = { ...spec.elements.demo.props, ...(type === "Hero" ? { layout: over.layout } : type === "DataTable" ? { sticky: true, detail: fields } : { columns: over.columns }) };
        for (const w of [1440, 768, 390]) {
          n++;
          try {
            const r = await probe(spec, `${name} · ${v}`, "", w);
            const why = [r.errs?.length && `报错 ${r.errs[0]}`, r.h < 8 && "什么都没显示", r.junk?.length && `乱码 ${r.junk.join("/")}`, r.overflowX && `横向溢出 ${JSON.stringify(r.wide ?? "").slice(0, 120)}`, r.clippedN && `文字被截断 ${r.clippedN} 处 ${(r.clipped ?? []).slice(0, 2).join(" ")}`,
              ...(r.ax ?? []).filter((a: any) => ["critical", "serious"].includes(a.impact)).map((a: any) => `axe ${a.id}×${a.n} ${JSON.stringify(a.at ?? "").slice(0, 140)}`)].filter(Boolean);
            if (why.length) rows.push(`${name} · ${v} @${w}: ${why.join("；")}`);
          } catch (e) { rows.push(`${name} · ${v} @${w}: 打不开 ${String(e).slice(0, 100)}`); }
        }
      }
      process.stdout.write(".");
    }
    await browser.close();
    console.log(`\n── 设置组合：${cases.length} 种 × ${Object.keys(VARIANTS).length} 种数据 × 3 个宽度 = ${n} 次，${rows.length} 个问题\n` + rows.join("\n"));
    process.exit(rows.length ? 1 : 0);
  }

  /* ── --palettes: every built-in and library palette under pages that put status text, chips, tables and a hero on
     every background a palette has. checkPalette covers the pairs it knows; this finds the ones it does not. ── */
  if (process.argv.includes("--palettes")) {
    const pages = ["SaaS 订阅指标", "管客户和销售管道", "做一个产品官网，带价格和常见问题", "购物车页面", "文件管理", "客服工单"].map((it) => ({ it, spec: compose(it, samples as any, { product: "我的工作台" }).spec }));
    const rows: string[] = [];
    for (const pal of [...palettes, ...LIBRARY]) {
      for (const pg of pages) {
        const r = await probe(pg.spec, pg.it, `&pal=${pal.id}`);
        for (const a of r.ax.filter((x: any) => ["critical", "serious"].includes(x.impact))) rows.push(`${pal.id} · ${pg.it}: axe ${a.id}×${a.n} ${JSON.stringify(a.at ?? "").slice(0, 220)}`);
        if (r.errs.length) rows.push(`${pal.id} · ${pg.it}: ${r.errs[0]}`);
      }
      process.stdout.write(".");
    }
    await browser.close();
    console.log(`\n── 配色：${palettes.length + LIBRARY.length} 套 × ${pages.length} 页，${rows.length} 个问题\n` + rows.join("\n"));
    process.exit(rows.length ? 1 : 0);
  }

  const types = Object.keys(defs).filter((t) => !SKIP.has(t) && (!ONLY || ONLY.includes(t)));
  const comp: Record<string, Record<string, any>> = {};
  const t0 = Date.now();
  for (const type of types) {
    comp[type] = {};
    let base: Spec;
    try { base = demo(type); } catch (e) { comp[type].build = String(e).slice(0, 160); continue; }
    for (const [v, f] of Object.entries(VARIANTS)) {
      const spec = hostileProps({ ...base, state: { ...base.state, data: f(clone((base.state as any).data)) } }, v);
      try {
        const desk = await probe(spec, `${type} · ${v}`);
        const phone = await probe(spec, `${type} · ${v}`, "", 390);
        comp[type][v] = { ...desk, phoneOverflow: phone.overflowX, phoneWide: phone.overflowX ? phone.wide : undefined, phoneClipped: phone.clippedN, phoneErrs: phone.errs };
      } catch (e) { comp[type][v] = { fail: String(e).slice(0, 160) }; }
    }
    // a source that is still loading, or failed: the block keeps its place and says so (SourceGate)
    const src = (base.elements.demo?.props as any)?.source;
    if (typeof src === "string") for (const [v, st] of [["loading", "loading"], ["failed", { error: "连接超时" }]] as const) {
      const spec = clone(base) as any;
      delete spec.state.data[src];
      spec.state.ui = { ...spec.state.ui, sources: { [src]: st } };
      try {
        const desk = await probe(spec, `${type} · ${v}`);
        const phone = await probe(spec, `${type} · ${v}`, "", 390);
        const shown = await page.evaluate((busy) => busy ? !!document.querySelector(".pg-preview [aria-busy='true'], [aria-busy='true']") : /没有取到|didn't load|取得できませんでした/.test(document.body.innerText), v === "loading");
        comp[type][v] = { ...desk, phoneOverflow: phone.overflowX, phoneWide: phone.overflowX ? phone.wide : undefined, phoneClipped: phone.clippedN, phoneErrs: phone.errs, ...(shown ? {} : { errs: [...desk.errs, v === "loading" ? "加载中没有显示骨架" : "取数失败没有说明"] }) };
      } catch (e) { comp[type][v] = { fail: String(e).slice(0, 160) }; }
    }
    process.stdout.write(`${type} `);
  }
  console.log(`\n组件：${types.length} 个 × ${Object.keys(VARIANTS).length} 种数据，用时 ${Math.round((Date.now() - t0) / 1000)} 秒`);

  /* ── combinations: composer pages + random mixes, under every style preset ── */
  const INTENTS = ["电商订单后台", "AI 助手应用", "团队工作台（交互动效）", "我想看看自己的钱花到哪里去了", "管客户和销售管道", "量化策略回测面板", "客服工单", "SaaS 订阅指标", "库存和补货", "做一个产品官网，带价格和常见问题", "排班日程", "项目任务看板", "诊所在线预约", "餐厅订位", "订单详情页", "账号设置页", "联系我们表单"];
  const pool = types.filter((t) => !["Section", "Band", "Hero", "Footer", "Panel", "AppSidebar", "Tabs"].includes(t));
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const combos: { name: string; spec: Spec; parts: string[] }[] = INTENTS.map((it) => {
    const spec = compose(it, samples as any, { product: "我的工作台" }).spec;
    return { name: "组装：" + it, spec, parts: [...new Set(Object.values(spec.elements).map((e) => e.type))] };
  });
  for (let i = 0; combos.length < INTENTS.length + COMBOS; i++) {
    const n = 3 + Math.floor(rnd() * 4);
    const parts = Array.from({ length: n }, () => pool[Math.floor(rnd() * pool.length)]);
    const elements: Spec["elements"] = { page: { type: "Page", props: fillNullable("Page", { title: `随机组合 ${i + 1}` }), children: [] } };
    for (let k = 0; k < parts.length; k += 2) {
      const row = `row${k}`, pair = parts.slice(k, k + 2);
      elements[row] = { type: "Row", props: { spans: pair.length === 2 ? [6, 6] : [12] }, children: pair.map((_, j) => `c${k + j}`) };
      pair.forEach((t, j) => { const d = demo(t); elements[`c${k + j}`] = { ...d.elements.demo, children: [] }; });
      elements.page.children!.push(row);
    }
    combos.push({ name: `随机 ${i + 1}：${parts.join(" + ")}`, spec: withData({ root: "page", elements }, samples as any), parts: [...new Set(parts)] });
  }
  const combo: any[] = [];
  for (const c of combos) {
    for (const pre of PRESETS) {
      const pal = palettes[Math.floor(rnd() * palettes.length)];
      try {
        const r = await probe(c.spec, c.name, `&pal=${pal.id}&sur=${pre.id}`);
        const phone = await probe(c.spec, c.name, `&pal=${pal.id}&sur=${pre.id}`, 390);
        // findings no single part showed on its own (normal data, default style)
        const alone = new Set(c.parts.flatMap((t) => (comp[t]?.normal?.ax ?? []).map((a: any) => a.id)));
        const emergent = r.ax.filter((a: any) => !alone.has(a.id)).map((a: any) => a.id);
        combo.push({ name: c.name, preset: pre.id, palette: pal.id, lint: lint(c.spec, samples as any).filter((x) => x.severity === "error").map((x) => x.rule), ...r, phoneOverflow: phone.overflowX, emergent });
      } catch (e) { combo.push({ name: c.name, preset: pre.id, fail: String(e).slice(0, 160) }); }
    }
    process.stdout.write(".");
  }
  console.log(`\n组合：${combos.length} 页 × ${PRESETS.length} 种风格`);
  writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), comp, combo }, null, 1));
  await browser.close();
  summarize(comp, combo);
}

function summarize(comp: Record<string, Record<string, any>>, combo: any[]) {
  const rows: string[] = [];
  const bad = (r: any) => r && (r.fail || r.errs?.length || r.junk?.length || r.overflowX || r.phoneOverflow || r.clippedN || r.ax?.some((a: any) => ["critical", "serious"].includes(a.impact)) || (r.h < 8));
  for (const [t, vs] of Object.entries(comp)) for (const [v, r] of Object.entries(vs)) if (bad(r)) {
    const why = [r.fail && "打不开", r.errs?.length && `报错 ${r.errs[0]}`, r.h < 8 && "什么都没显示", r.junk?.length && `乱码 ${r.junk.join("/")}`, r.overflowX && "桌面横向溢出", r.phoneOverflow && "手机横向溢出",
      r.clippedN && `文字被截断 ${r.clippedN} 处 ${r.clipped?.slice(0, 2).join(" ")}`, ...(r.ax ?? []).filter((a: any) => ["critical", "serious"].includes(a.impact)).map((a: any) => `axe ${a.id}×${a.n}`)].filter(Boolean);
    rows.push(`${t} · ${v}: ${why.join("；")}`);
  }
  console.log(`\n── 单个组件：${rows.length} 个问题\n` + rows.join("\n"));
  const crow = combo.filter((c) => c.fail || c.errs?.length || c.overflowX || c.phoneOverflow || c.dupIds?.length || c.overlap?.length || c.emergent?.length || c.h1 > 1 || c.ax?.some((a: any) => ["critical", "serious"].includes(a.impact)));
  console.log(`\n── 组合：${crow.length}/${combo.length} 有问题`);
  const tally: Record<string, number> = {};
  for (const c of crow) for (const k of [c.fail && "打不开", c.errs?.length && "报错", c.overflowX && "桌面溢出", c.phoneOverflow && "手机溢出", c.dupIds?.length && "重复 id", c.overlap?.length && "浮层重叠", c.h1 > 1 && "多个 h1", ...(c.emergent ?? []).map((e: string) => "组合才出现：" + e), ...(c.ax ?? []).filter((a: any) => ["critical", "serious"].includes(a.impact)).map((a: any) => "axe " + a.id)].filter(Boolean) as string[]) tally[k] = (tally[k] ?? 0) + 1;
  for (const [k, n] of Object.entries(tally).sort((a, b) => b[1] - a[1])) console.log(`  ${n}\t${k}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
