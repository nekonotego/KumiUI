"""
Check ANY page (your Lovable / v0 / hand-made site, or a local file) for accessibility and the usual AI-made look.
No KumiUI components needed: it reads the rendered page like a reviewer would.

  python3 scripts/check_url.py https://your-site.example            → report in the terminal
  python3 scripts/check_url.py ./page.html --json out.json --shot out.png

1. axe-core, WCAG 2.2 AA (the same engine as the editor's 无障碍检查)
2. AI-look signals from computed styles and text (no LLM): gradient hero, gradient text, glow shadows, glass cards,
   pill eyebrows, emoji headings, three look-alike icon cards, hype copy, centered-everything, one overused font,
   purple/indigo dominance
Each finding says what it is, where (a CSS selector), and what to do instead.
"""
import argparse, json, os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AXE = os.path.join(ROOT, "node_modules", "axe-core", "axe.min.js")

SIGNALS = r"""
() => {
  const out = [];
  const sel = (el) => { let s = el.tagName.toLowerCase(); if (el.id) return s + '#' + el.id; if (el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.'); const p = el.parentElement; return p && p !== document.body ? (p.classList[0] ? '.' + p.classList[0] + ' > ' : '') + s : s; };
  const add = (id, level, where, what, fix) => out.push({ id, level, where, what, fix });
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0,0,1,1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0,0,1,1); return [...cx.getImageData(0,0,1,1).data]; };
  const hue = ([r,g,b]) => { r/=255; g/=255; b/=255; const mx = Math.max(r,g,b), mn = Math.min(r,g,b); if (mx - mn < .12) return null; let h = mx === r ? (g-b)/(mx-mn) : mx === g ? 2 + (b-r)/(mx-mn) : 4 + (r-g)/(mx-mn); return (h * 60 + 360) % 360; };
  const vis = [...document.body.querySelectorAll('*')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
  const vw = innerWidth;
  let purpleArea = 0, colorArea = 0, centered = 0, blocks = 0;
  const fonts = new Map();
  const HYPE = /\b(revolutioni[sz]e|supercharge|seamless(ly)?|unlock (your|the)|elevate|game[- ]chang|effortless(ly)?|cutting[- ]edge|next[- ]gen|empower|blazing[- ]fast|unleash)\b|革命性|颠覆|赋能|一键|无缝|极致|重新定义|全方位|一站式/i;
  for (const el of vis) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ');
    if (own) fonts.set(cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), (fonts.get(cs.fontFamily.split(',')[0].replace(/["']/g, '').trim()) || 0) + own.length);
    if (/gradient/.test(cs.backgroundImage) && r.width > vw * .6 && r.height > 200) add('gradient-hero', 'warn', sel(el), '整块大面积渐变背景', '用一个实色区块，把强调色留给按钮和关键数字');
    if (/gradient/.test(cs.backgroundImage) && (cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text')) add('gradient-text', 'warn', sel(el), '渐变文字', '标题用正常实色文字，靠字号和字重分主次');
    const sh = cs.boxShadow;
    if (sh && sh !== 'none') { const m = sh.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/i); const blur = (sh.match(/(\d+)px/g) || []).map(parseFloat); const c = m ? rgb(m[0]) : [0,0,0]; if (Math.max(...c.slice(0,3)) - Math.min(...c.slice(0,3)) > 60 && Math.max(...blur) >= 20) add('glow', 'warn', sel(el), '彩色发光阴影', '去掉发光；需要层次时用很淡的灰色阴影或一条细边线'); }
    if (cs.backdropFilter && cs.backdropFilter !== 'none' && cs.position !== 'fixed' && cs.position !== 'sticky' && r.height > 120) add('glass-card', 'note', sel(el), '内容卡片用了玻璃/磨砂效果', '玻璃只留给导航和弹层这种浮在上面的东西，内容卡片用实色');
    if (own && parseFloat(cs.borderRadius) >= 99 && cs.textTransform === 'uppercase' && r.top < 900) add('pill-eyebrow', 'note', sel(el), '首屏标题上方的全大写胶囊标签', '删掉，或改成一句具体的话放进副标题');
    if (/^H[1-3]$/.test(el.tagName) && /\p{Extended_Pictographic}/u.test(el.textContent)) add('emoji-heading', 'warn', sel(el), '标题里有 emoji：' + el.textContent.trim().slice(0, 30), '去掉 emoji，标题直接说用户能得到什么');
    if (own && HYPE.test(own)) add('hype-copy', 'warn', sel(el), '营销腔用词：' + own.match(HYPE)[0], '换成具体的事实，例如“导入 3 万行只要 2 秒”');
    const area = r.width * r.height, bg = rgb(cs.backgroundColor);
    if (bg[3] > 200 && area > 20000) { const h = hue(bg); if (h !== null) { colorArea += area; if (h >= 240 && h <= 290) purpleArea += area; } }
    if (['SECTION', 'HEADER', 'MAIN', 'DIV'].includes(el.tagName) && r.width > vw * .8 && r.height > 150 && el.children.length) { blocks++; if (cs.textAlign === 'center') centered++; }
  }
  // three (or more) look-alike siblings: icon + heading + short paragraph, same size
  for (const p of vis) {
    const kids = [...p.children].filter((k) => k.querySelector('svg,img,i') && k.querySelector('h2,h3,h4') && k.querySelector('p'));
    if (kids.length >= 3 && kids.length <= 4 && kids.length === p.children.length) {
      const w = kids.map((k) => Math.round(k.getBoundingClientRect().width));
      if (Math.max(...w) - Math.min(...w) < 8) add('icon-card-row', 'warn', sel(p), kids.length + ' 张一样的“图标 + 标题 + 一句话”卡片', '改成一个主要卖点配真实截图，其余写成带细线分隔的列表');
    }
  }
  if (colorArea && purpleArea / colorArea > .4) add('purple', 'warn', 'body', '大面积紫色/靛蓝（' + Math.round(100 * purpleArea / colorArea) + '% 的彩色面积）', '选一个和行业有关的主色；紫蓝渐变是最常见的 AI 默认配色');
  if (blocks >= 3 && centered / blocks > .7) add('all-centered', 'note', 'body', '大部分区块居中对齐', '正文和列表左对齐，只把少数短标题居中');
  const top = [...fonts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top && /^(Inter|Geist|Poppins|Space Grotesk)$/i.test(top[0])) add('default-font', 'note', 'body', '主字体是 ' + top[0], '可以用，但配一个有性格的标题字体，或者换掉');
  // de-duplicate by id + where
  const seen = new Set(); return out.filter((f) => { const k = f.id + f.where; if (seen.has(k)) return false; seen.add(k); return true; });
}
"""

# typography measured on the rendered page (docs/设计规范.md): how many sizes, the body size, the smallest text
# people actually read, characters per line (CJK counts 1em per char, Latin about 0.5em), and text colors
TYPE = r"""
() => {
  const sizes = new Map(), colors = new Map(); let total = 0, maxLine = 0, maxWhere = '', tight = 0;
  const sel = (el) => el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '');
  for (const el of document.body.querySelectorAll('*')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    if (!own) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (el.closest('svg,script,style,noscript,[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el), fs = Math.round(parseFloat(cs.fontSize) * 2) / 2, n = own.length;
    sizes.set(fs, (sizes.get(fs) || 0) + n); colors.set(cs.color, (colors.get(cs.color) || 0) + n); total += n;
    if (el.tagName === 'P' && el.textContent.trim().length >= 60) {
      const cjk = (el.textContent.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length / el.textContent.length > 0.3;
      const per = Math.round(r.width / (parseFloat(cs.fontSize) * (cjk ? 1 : 0.5)));
      const limit = cjk ? 48 : 90;
      if (per > limit && per / limit > maxLine / (maxWhere.startsWith('cjk') ? 48 : 90)) { maxLine = per; maxWhere = (cjk ? 'cjk ' : 'latin ') + sel(el); }
      const lh = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize); if (lh && lh < 1.4) tight++;
    }
  }
  const out = [];
  const share = (m) => [...m.entries()].filter(([, v]) => v / total >= 0.02).sort((a, b) => b[1] - a[1]);
  const S = share(sizes), C = share(colors);
  const body = S.length ? S[0][0] : 0;
  if (S.length > 8) out.push({ id: 'too-many-sizes', level: 'warn', what: `用了 ${S.length} 种字号（${S.map(([k]) => k).join(' / ')}px）`, fix: '收成 5–6 级的字号阶梯，靠大小和粗细分主次' });
  else if (S.length > 6) out.push({ id: 'many-sizes', level: 'note', what: `用了 ${S.length} 种字号`, fix: '5–6 级通常就够了' });
  if (body && body < 12) out.push({ id: 'body-too-small', level: 'warn', what: `正文主字号只有 ${body}px`, fix: '桌面正文 14–16px（密集工具界面最小 13px）' });
  else if (body && body < 14) out.push({ id: 'body-small', level: 'note', what: `正文主字号 ${body}px`, fix: '工具界面 14px、官网和长文 16px 更好读' });
  const tiny = [...sizes.entries()].filter(([k, v]) => k < 12 && v / total >= 0.05).reduce((a, [, v]) => a + v, 0);
  if (tiny) out.push({ id: 'tiny-text', level: 'warn', what: `${Math.round(100 * tiny / total)}% 的文字小于 12px`, fix: '最小用 12px，只给时间、单位这类辅助信息' });
  if (maxLine) out.push({ id: 'long-lines', level: 'warn', where: maxWhere.split(' ')[1], what: `段落一行约 ${maxLine} 个${maxWhere.startsWith('cjk') ? '字' : '字符'}`, fix: maxWhere.startsWith('cjk') ? '中文一行 40 字以内（最多 48）：给段落设 max-width: 40em' : '英文一行 50–75 个字符：给段落设 max-width: 65ch' });
  if (tight) out.push({ id: 'tight-leading', level: 'note', what: `${tight} 段正文行高小于 1.4`, fix: '正文行高 1.5–1.7' });
  if (C.length > 6) out.push({ id: 'many-text-colors', level: 'note', what: `正文用了 ${C.length} 种文字颜色`, fix: '每种底色上 3 种文字色（主、次、弱）加 1 种强调色' });
  return { sizes: S.map(([k]) => k), body, textColors: C.length, maxLine, findings: out };
}
"""

AXE_ZH = {
    "color-contrast": "文字和背景对比度不够", "image-alt": "图片没有替代文字", "button-name": "按钮没有名字（读屏念不出来）",
    "label": "输入框没有标签", "link-name": "链接没有名字", "html-has-lang": "页面没写语言", "document-title": "页面没有标题",
    "region": "内容不在地标区域里", "target-size": "点按区域太小（小于 24px）", "heading-order": "标题层级跳级", "landmark-one-main": "缺少 main 区域", "page-has-heading-one": "没有一级标题",
}

def _public(u):
    """True when every address the URL's host resolves to is a public one"""
    import ipaddress, socket, urllib.parse
    try:
        pr = urllib.parse.urlsplit(u)
        if pr.scheme not in ("http", "https") or not pr.hostname: return pr.scheme in ("data", "blob")
        addrs = {ai[4][0] for ai in socket.getaddrinfo(pr.hostname, pr.port or (443 if pr.scheme == "https" else 80))}
        return all(ipaddress.ip_address(x.split("%")[0]).is_global for x in addrs)
    except Exception:
        return False

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("target"); ap.add_argument("--json"); ap.add_argument("--shot"); ap.add_argument("--width", type=int, default=1440)
    a = ap.parse_args()
    url = a.target if "://" in a.target else "file://" + os.path.abspath(a.target)
    scheme = url.split("://", 1)[0].lower()
    # web pages and local files only; KUMI_URLCHECK_PUBLIC_ONLY=1 (set this whenever the checker is reachable by
    # other people) also refuses local files and every request to a private, loopback or link-local address,
    # including redirects and sub-resources
    public_only = os.environ.get("KUMI_URLCHECK_PUBLIC_ONLY") == "1"
    if scheme not in ("http", "https", "file") or (public_only and scheme == "file"):
        sys.exit(f"只检查 http(s) 网页{'' if public_only else '或本机 HTML 文件'}：{url}")
    with sync_playwright() as p:
        b = p.chromium.launch(); pg = b.new_page(viewport={"width": a.width, "height": 900})
        if public_only:
            pg.route("**/*", lambda route: route.abort() if not _public(route.request.url) else route.continue_())
            if not _public(url): sys.exit(f"拒绝检查内网或本机地址：{url}")
        pg.goto(url, wait_until="load"); pg.wait_for_timeout(1800)
        pg.add_script_tag(path=AXE)
        ax = pg.evaluate(r"""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});return r.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length,where:v.nodes[0].target.join(' '),help:v.help,fix:(v.nodes[0].failureSummary||'').replace(/^Fix (any|all) of the following:\s*/,'').split('\n')[0].trim(),helpUrl:v.helpUrl}))}""")
        sig = pg.evaluate(SIGNALS)
        typ = pg.evaluate(TYPE)
        if a.shot: pg.screenshot(path=a.shot, full_page=True)
        b.close()
    a11y_nodes = sum(v["nodes"] for v in ax)
    look = [s for s in sig if s["level"] == "warn"]
    score = max(0, 100 - min(50, a11y_nodes * 4) - min(50, len(look) * 7) - min(10, (len(sig) - len(look)) * 2))
    for v in ax: v["zh"] = AXE_ZH.get(v["id"], v["help"])
    rep = {"url": url, "score": score, "a11y": ax, "aiLook": sig, "type": typ}
    if a.json: json.dump(rep, open(a.json, "w"), ensure_ascii=False, indent=1)
    print(f"\n{url}\n得分 {score}/100 · 无障碍问题 {len(ax)} 类 {a11y_nodes} 处 · AI 味信号 {len(sig)} 个\n")
    if ax:
        print("无障碍（WCAG 2.2 AA，axe-core）")
        for v in ax: print(f"  ✗ {AXE_ZH.get(v['id'], v['help'])} × {v['nodes']}   {v['where']}")
    if sig:
        print("\nAI 味（看渲染后的样式和文字，不靠模型）")
        for s in sig: print(f"  {'✗' if s['level']=='warn' else '·'} {s['what']}   {s['where']}\n      → {s['fix']}")
    if not ax and not sig: print("没发现问题。自动检查只能查出一部分问题，读屏和键盘操作仍需要真人测。")

if __name__ == "__main__":
    main()
