"""
Render audit: what the page REALLY looks like, not what the spec says.

  npm run build && npm run audit            (serves dist/ on :4173 itself)
  python3 scripts/audit_render.py --url http://localhost:5173/   (against `npm run dev`)

For every example page × palette it:
  1. screenshots the page and classifies each pixel to the nearest palette role
     → measured share of 60 (dominant+surface) / 30 (secondary+tint) / 10 (accent)
  2. runs deterministic DOM / computed-style checks for known AI tells
     (method after Adrian Krebs' Show HN study: Playwright + computed styles, no LLM judging)

Writes docs/audit-report.md and audit.json.
"""
import argparse, asyncio, json, os, subprocess, sys, time
import numpy as np
from PIL import Image
from io import BytesIO
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXAMPLES = ["收支", "客户", "策略", "官网", "导入", "工作台"]

DOM_CHECKS = r"""
() => {
  const root = document.querySelector('.k-theme');
  const out = { fonts: [], gradients: 0, glows: 0, sideTabs: 0, allCaps: 0, emoji: 0, bigRadius: 0, lowContrast: 0, textSamples: 0 };
  const OVERUSED = /\b(Inter|Geist|Space Grotesk|Instrument Serif|Poppins)\b/i;
  // normalise any CSS color (oklab(), color-mix(), rgb()) to [r,g,b,a] through a canvas
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const hex = (c) => { if (!c || c === 'transparent') return [0,0,0,0]; cx.clearRect(0,0,1,1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0,0,1,1); const d = cx.getImageData(0,0,1,1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const shadowColor = (sh) => { const m = sh.match(/(rgba?|oklab|oklch|color-mix)\([^)]*\)\)?|#[0-9a-f]{3,8}/i); return m ? hex(m[0]) : [0,0,0,1]; };
  const lum = ([r,g,b]) => { const f = (v) => { v/=255; return v <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4 }; return .2126*f(r)+.7152*f(g)+.0722*f(b); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = hex(getComputedStyle(e).backgroundColor); if (c[3] > .9) return c; } return [255,255,255,1]; };
  const fam = new Set();
  for (const el of root.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (el.offsetParent === null && cs.position !== 'fixed') continue;
    fam.add(cs.fontFamily.split(',')[0].replace(/"/g,'').trim());
    if (/gradient/.test(cs.backgroundImage)) out.gradients++;
    const sh = cs.boxShadow;
    if (sh && sh !== 'none') {
      const blur = (sh.match(/(\d+)px/g) || []).map(x => parseInt(x));
      const col = shadowColor(sh);
      const colored = Math.max(col[0],col[1],col[2]) - Math.min(col[0],col[1],col[2]) > 40;
      if (colored && (blur[2] || 0) > 12) out.glows++;
    }
    const bl = parseFloat(cs.borderLeftWidth), bt = parseFloat(cs.borderTopWidth);
    const rad = parseFloat(cs.borderTopLeftRadius);
    if ((bl >= 3 && cs.borderLeftStyle !== 'none') || (bt >= 3 && cs.borderTopStyle !== 'none' && rad > 2)) out.sideTabs++;
    if (rad > 16 && el.offsetWidth > 120 && el.offsetHeight > 60) out.bigRadius++;
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
    if (own) {
      if (cs.textTransform === 'uppercase' && own.length > 3) out.allCaps++;
      if (/\p{Extended_Pictographic}/u.test(own)) out.emoji++;
      const fg = hex(cs.color), bg = bgOf(el);
      if (fg[3] > .5) {
        const a = lum(fg), b = lum(bg); const r = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
        const large = parseFloat(cs.fontSize) >= 18.6 || (parseFloat(cs.fontSize) >= 14 && parseInt(cs.fontWeight) >= 600);
        out.textSamples++;
        if (r < (large ? 3 : 4.5)) out.lowContrast++;
      }
    }
  }
  out.fonts = [...fam].filter(Boolean);
  out.overusedFont = out.fonts.filter(f => OVERUSED.test(f));
  const v = (n) => { const c = hex(getComputedStyle(root).getPropertyValue(n).trim()); return '#' + c.slice(0,3).map(x => x.toString(16).padStart(2,'0')).join(''); };
  out.roles = { dom: v('--c-dom'), surface: v('--c-surface'), sec: v('--c-sec'), tint: v('--c-sec-tint'), acc: v('--c-acc'), accWeak: v('--c-acc-weak'), ink: v('--c-ink') };
  return out;
}
"""

def to_rgb(h):
    h = h.strip().lstrip('#')
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4)) if len(h) >= 6 else None

def ratios(png: bytes, roles: dict):
    img = Image.open(BytesIO(png)).convert('RGB')
    img = img.resize((img.width // 2, img.height // 2))
    a = np.asarray(img).reshape(-1, 3).astype(np.int32)
    groups = {"60": ["dom", "surface"], "30": ["sec", "tint"], "10": ["acc", "accWeak"], "text": ["ink"]}
    cols, labels = [], []
    for g, ks in groups.items():
        for k in ks:
            c = to_rgb(roles.get(k, ""))
            if c: cols.append(c); labels.append(g)
    cols = np.array(cols)
    d = ((a[:, None, :] - cols[None, :, :]) ** 2).sum(-1)
    nearest = d.argmin(1)
    close = d.min(1) < 22 ** 2  # within ~22 RGB units: everything else = antialiasing, charts, images
    counts = {g: 0 for g in groups}
    for i, lab in enumerate(labels):
        counts[lab] += int(((nearest == i) & close).sum())
    other = int((~close).sum())
    roles_total = counts["60"] + counts["30"] + counts["10"]
    share = {g: round(100 * counts[g] / max(1, roles_total), 1) for g in ("60", "30", "10")}
    return share, round(100 * other / len(a), 1), round(100 * counts["text"] / len(a), 1)

def verdict(share):
    """60/30/10 is a ceiling for accent, not a quota: data tools sit at 1-5% accent (see DESIGN.md)."""
    notes = []
    if share["60"] < 50: notes.append("主色偏少")
    if share["30"] < 12: notes.append("结构色偏少")
    if share["30"] > 40: notes.append("结构色偏多")
    if share["10"] > 12: notes.append("强调色超过 10%")
    if share["10"] < 1.5: notes.append("强调色太少，主操作不突出")
    return "，".join(notes) or "在 60/30/10 范围内"

async def run(url, palettes):
    rows = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1440, "height": 900})
        await pg.goto(url); await pg.wait_for_timeout(900)
        for pal in palettes:
            await pg.select_option(".pg-pal select", pal)
            for i, name in enumerate(EXAMPLES):
                await pg.locator(".pg-chip").nth(i).click(); await pg.wait_for_timeout(700)
                el = pg.locator(".k-theme").first
                png = await el.screenshot()
                dom = await pg.evaluate(DOM_CHECKS)
                share, other, text = ratios(png, dom["roles"])
                pal_name = await pg.locator(".pg-pal select option:checked").inner_text()
                rows.append({"page": name, "palette": pal_name, "share": share, "otherPct": other, "textPct": text, "verdict": verdict(share),
                             **{k: dom[k] for k in ("gradients", "glows", "sideTabs", "allCaps", "emoji", "bigRadius", "lowContrast", "textSamples", "overusedFont", "fonts")}})
                print(f"{pal_name:<22} {name:<4} 60/30/10 = {share['60']:>5} / {share['30']:>5} / {share['10']:>4}  {rows[-1]['verdict']}  | 渐变{dom['gradients']} 发光{dom['glows']} 侧条{dom['sideTabs']} 大写{dom['allCaps']} emoji{dom['emoji']} 大圆角{dom['bigRadius']} 低对比{dom['lowContrast']}/{dom['textSamples']}")
        await b.close()
    return rows

def report(rows):
    lines = ["# 渲染审计报告", "", "由 `scripts/audit_render.py` 自动生成。每个页面在浏览器里真实渲染后：",
             "1. 截图，把每个像素归到最近的配色角色，算出 60 / 30 / 10 的实际占比（只统计落在角色色附近的像素；文字、抗锯齿、图表线条另计）",
             "2. 读 DOM 和计算样式，检查已知的 AI 特征（渐变、彩色发光阴影、3px 以上侧边彩条、全大写、emoji、超大圆角、低对比度文字、过度使用的字体）", "",
             "| 配色 | 页面 | 60 | 30 | 10 | 判断 | 渐变 | 发光 | 侧条 | 全大写 | emoji | 大圆角 | 低对比文字 |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        s = r["share"]
        lines.append(f"| {r['palette']} | {r['page']} | {s['60']} | {s['30']} | {s['10']} | {r['verdict']} | {r['gradients']} | {r['glows']} | {r['sideTabs']} | {r['allCaps']} | {r['emoji']} | {r['bigRadius']} | {r['lowContrast']}/{r['textSamples']} |")
    fonts = sorted({f for r in rows for f in r["fonts"]})
    lines += ["", f"出现过的字体：{', '.join(fonts)}", f"过度使用的字体（Inter / Geist / Space Grotesk / Instrument Serif / Poppins）：{'无' if not any(r['overusedFont'] for r in rows) else '有'}"]
    return "\n".join(lines) + "\n"

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url")
    ap.add_argument("--palettes", default="", help="comma list of palette ids; default: auto + all")
    a = ap.parse_args()
    srv = None
    url = a.url
    if not url:
        srv = subprocess.Popen([sys.executable, "-m", "http.server", "4179"], cwd=os.path.join(ROOT, "dist"), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1); url = "http://localhost:4179/"
    pals = a.palettes.split(",") if a.palettes else ["", "ledger", "graphite", "harbor", "matcha", "nightdesk", "brick", "lagoon", "brass"]
    try:
        rows = asyncio.run(run(url, pals))
    finally:
        if srv: srv.terminate()
    open(os.path.join(ROOT, "audit.json"), "w").write(json.dumps(rows, ensure_ascii=False, indent=1))
    open(os.path.join(ROOT, "docs", "audit-report.md"), "w").write(report(rows))
    print("→ docs/audit-report.md, audit.json")
