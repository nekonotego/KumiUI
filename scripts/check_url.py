"""
Check ANY page (your Lovable / v0 / hand-made site, or a local file). No KumiUI components needed: it reads the
rendered page like a reviewer would, at desktop width and again at phone width.

  python3 scripts/check_url.py https://your-site.example                 → report in the terminal
  python3 scripts/check_url.py --json out.json --shot out.jpg --lang en -- ./page.html

What it checks (no LLM):
 1. accessibility: axe-core, WCAG 2.2 AA; every finding mapped to WCAG / EN 301 549 (EAA) / JIS X 8341-3 clauses.
    Contrast that axe cannot compute (text on images or translucent layers) is reported for a human to confirm.
 2. phone width (390px): viewport tag, sideways scrolling, tap targets, text size
 3. numbers that do not add up: shares over 100%, a table total that differs from its rows, mixed date formats or
    currencies in one column, negative rates
 4. left-over placeholders: lorem ipsum, John Doe-style quotes, made-up customer logos, links to "#", stale years,
    "click here" links, vague buttons
 5. forms and interaction: errors shown only by colour, status shown only by a coloured dot, focus outline removed,
    endless animation without a reduced-motion alternative, charts with no text, images without a size
 6. typography: number of sizes, body size, tiny text, characters per line (CJK and Latin), line height, text colours
 7. the usual AI-made look: gradient hero, gradient text, glow, glass content cards, pill eyebrows, emoji headings,
    three look-alike icon cards, hype copy, centred everything, purple dominance, one overused font
Messages in zh (default), en or ja (--lang). Each finding: what, where (CSS selector), how to fix, standard clause.
"""
import argparse, datetime, json, os, re, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AXE = os.path.join(ROOT, "node_modules", "axe-core", "axe.min.js")

# ── browser probes: return {id, level, where, a:{args}}; all wording happens in Python (MSG) ─────────────────────
PROBE = r"""
(year) => {
  const out = [];
  const sel = (el) => { let s = el.tagName.toLowerCase(); if (el.id) return s + '#' + el.id; if (el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.'); const p = el.parentElement; return p && p !== document.body ? (p.classList[0] ? '.' + p.classList[0] + ' > ' : p.tagName.toLowerCase() + ' > ') + s : s; };
  const add = (id, level, where, a = {}) => out.push({ id, level, where, a });
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { cx.clearRect(0,0,1,1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0,0,1,1); return [...cx.getImageData(0,0,1,1).data]; };
  const hue = ([r,g,b]) => { r/=255; g/=255; b/=255; const mx = Math.max(r,g,b), mn = Math.min(r,g,b); if (mx - mn < .12) return null; let h = mx === r ? (g-b)/(mx-mn) : mx === g ? 2 + (b-r)/(mx-mn) : 4 + (r-g)/(mx-mn); return (h * 60 + 360) % 360; };
  const vis = [...document.body.querySelectorAll('*')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.closest('[aria-hidden="true"],[inert],script,style,noscript'); });
  const ownText = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
  const vw = innerWidth;
  const EMOJI = /\p{Extended_Pictographic}/u;
  const HYPE = /\b(revolutioni[sz]e|supercharge|seamless(ly)?|unlock (your|the)|elevate|game[- ]chang|effortless(ly)?|cutting[- ]edge|next[- ]gen|empower|blazing[- ]fast|unleash)\b|革命性|颠覆|赋能|一键|无缝|极致|重新定义|全方位|一站式|助力|革新的|シームレス|次世代/i;
  const VAGUE_CTA = /^(get started|start now|try (it )?(now|free)|learn more|立即体验|开始使用|了解更多|立即试用|今すぐ始める|はじめる|詳しく)$/i;
  const VAGUE_LINK = /^(click here|here|read more|more|learn more|点击这里|点这里|这里|了解更多|こちら|ここ|詳しくはこちら)$/i;
  let purpleArea = 0, colorArea = 0, centered = 0, blocks = 0;
  const fonts = new Map();

  // ── look + copy ──
  for (const el of vis) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect(), own = ownText(el);
    if (own) { const f = cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(); fonts.set(f, (fonts.get(f) || 0) + own.length); }
    if (/gradient/.test(cs.backgroundImage) && r.width > vw * .6 && r.height > 200) add('gradient-hero', 'warn', sel(el));
    if (/gradient/.test(cs.backgroundImage) && (cs.backgroundClip === 'text' || cs.webkitBackgroundClip === 'text')) add('gradient-text', 'warn', sel(el));
    const sh = cs.boxShadow;
    if (sh && sh !== 'none') { const m = sh.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/i); const blur = (sh.match(/(\d+)px/g) || []).map(parseFloat); const c = m ? rgb(m[0]) : [0,0,0]; if (Math.max(...c.slice(0,3)) - Math.min(...c.slice(0,3)) > 60 && Math.max(...blur) >= 20) add('glow', 'warn', sel(el)); }
    if (cs.backdropFilter && cs.backdropFilter !== 'none' && cs.position !== 'fixed' && cs.position !== 'sticky' && r.height > 120) add('glass-card', 'note', sel(el));
    if (own && parseFloat(cs.borderRadius) >= 99 && (cs.textTransform === 'uppercase' || parseFloat(cs.letterSpacing) >= 1) && r.top < 900 && own.length < 40) add('pill-eyebrow', 'note', sel(el));
    const headingish = /^H[1-6]$/.test(el.tagName) || el.getAttribute('role') === 'heading' || el.tagName === 'HEADER' || (own && parseFloat(cs.fontSize) >= 20 && parseInt(cs.fontWeight) >= 600);
    if (headingish && own && EMOJI.test(own)) add('emoji-heading', 'warn', sel(el), { text: own.slice(0, 30) });
    if (own && HYPE.test(own)) add('hype-copy', 'warn', sel(el), { word: own.match(HYPE)[0] });
    if ((el.tagName === 'BUTTON' || (el.tagName === 'A' && /btn|button|cta/i.test(el.className))) && VAGUE_CTA.test(el.textContent.trim())) add('vague-cta', 'note', sel(el), { text: el.textContent.trim() });
    const area = r.width * r.height, bg = rgb(cs.backgroundColor);
    if (bg[3] > 200 && area > 20000) { const h = hue(bg); if (h !== null) { colorArea += area; if (h >= 240 && h <= 290) purpleArea += area; } }
    if (['SECTION', 'HEADER', 'MAIN', 'DIV', 'FOOTER'].includes(el.tagName) && r.width > vw * .8 && r.height > 60 && el.children.length) { blocks++; if (cs.textAlign === 'center') centered++; }
  }
  for (const p of vis) {
    const kids = [...p.children].filter((k) => k.querySelector('svg,img,i') && k.querySelector('h2,h3,h4') && k.querySelector('p'));
    if (kids.length >= 3 && kids.length <= 4 && kids.length === p.children.length) {
      const w = kids.map((k) => Math.round(k.getBoundingClientRect().width));
      if (Math.max(...w) - Math.min(...w) < 8) add('icon-card-row', 'warn', sel(p), { n: kids.length });
    }
  }
  if (colorArea && purpleArea / colorArea > .4) add('purple', 'warn', 'body', { pct: Math.round(100 * purpleArea / colorArea) });
  if ((blocks >= 3 && centered / blocks > .7) || getComputedStyle(document.body).textAlign === 'center') add('all-centered', 'note', 'body');
  const top = [...fonts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (top && /^(Inter|Geist|Poppins|Space Grotesk)$/i.test(top[0])) add('default-font', 'note', 'body', { font: top[0] });

  // ── left-over placeholders ──
  const bodyText = document.body.innerText;
  for (const el of vis) {
    const own = ownText(el); if (!own) continue;
    if (/lorem ipsum|dolor sit amet/i.test(own)) add('lorem', 'error', sel(el));
    if (/\b(John|Jane) (Doe|Smith)\b|\b(CEO|CTO|Founder) (at|of) (Company|Acme)\b|某(科技|互联网)?公司|张总|李总|王总|山田太郎|田中太郎/i.test(own)) add('fake-person', 'warn', sel(el), { text: own.slice(0, 40) });
  }
  const FAKE_CO = /^(acme( corp)?|globex|initech|umbrella( corp)?|contoso|hooli|stark industries|wayne enterprises|cyberdyne|example (inc|corp))$/i;
  const fakeCos = vis.filter((el) => { const t = ownText(el); return t && FAKE_CO.test(t); });
  if (fakeCos.length >= 2) add('fake-logos', 'warn', sel(fakeCos[0].parentElement || fakeCos[0]), { names: fakeCos.slice(0, 4).map((e) => ownText(e)).join(', ') });
  const dead = vis.filter((el) => el.tagName === 'A' && /^(#|javascript:(void\(0\))?;?)$/i.test((el.getAttribute('href') || '').trim()));
  if (dead.length) add('dead-link', 'warn', sel(dead[0]), { n: dead.length });
  const ym = bodyText.match(/(?:©|\(c\)|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/i);
  if (ym && +ym[1] < year - 1) add('stale-year', 'note', 'footer', { y: ym[1] });
  for (const el of vis) if (el.tagName === 'A' && VAGUE_LINK.test(el.textContent.trim()) && !el.getAttribute('aria-label')) { add('vague-link', 'warn', sel(el), { text: el.textContent.trim() }); break; }

  // ── numbers that do not add up ──
  const num = (s) => { const m = String(s).replace(/[,\s]/g, '').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; };
  const PCT_RE = /(\d+(?:\.\d+)?)\s*%/g;
  const SHARE_WORD = /share|by channel|breakdown|split|mix|占比|构成|分布|内訳|割合|構成/i;
  for (const el of vis) {
    const own = ownText(el); if (!own) continue;
    const ps = [...own.matchAll(PCT_RE)].map((m) => +m[1]);
    const ctx = (el.previousElementSibling?.textContent || '') + ' ' + (el.parentElement?.firstElementChild?.textContent || '');
    if (ps.length >= 3 && SHARE_WORD.test(ctx + own)) { const s = ps.reduce((a, b) => a + b, 0); if (s > 101.5) add('pct-sum', 'error', sel(el), { sum: Math.round(s * 10) / 10 }); }
    if (/(rate|ratio|率|比率)/i.test(el.parentElement?.textContent.slice(0, 40) || '') && /^-\d+(\.\d+)?\s*%$/.test(own)) add('negative-rate', 'warn', sel(el), { v: own });
  }
  const DATE_FMT = [[/^\d{4}-\d{2}-\d{2}/, 'YYYY-MM-DD'], [/^\d{1,2}\/\d{1,2}\/\d{4}/, 'MM/DD/YYYY'], [/^\d{1,2}\/\d{1,2}(\s|$)/, 'MM/DD'], [/^\d{4}年\d{1,2}月\d{1,2}日/, 'YYYY年M月D日'], [/^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2},? \d{4}/i, 'Mon D, YYYY'], [/^\d{1,2}\.\d{1,2}\.\d{4}/, 'DD.MM.YYYY']];
  const CUR = /^[-+]?\s*([$¥€£₩]|US\$|RMB|JPY|USD|CNY)/;
  for (const t of document.querySelectorAll('table')) {
    const rows = [...t.rows].map((r) => [...r.cells].map((c) => c.textContent.trim()));
    if (rows.length < 3) continue;
    const width = Math.max(...rows.map((r) => r.length));
    for (let c = 0; c < width; c++) {
      const col = rows.slice(1).map((r) => r[c]).filter((x) => x);
      const fmts = new Set(col.map((v) => (DATE_FMT.find(([re]) => re.test(v)) || [])[1]).filter(Boolean));
      if (fmts.size >= 2) add('mixed-dates', 'warn', sel(t), { col: rows[0][c] || c + 1, fmts: [...fmts].join(' / ') });
      const curs = new Set(col.map((v) => (v.match(CUR) || [])[1]).filter(Boolean).map((x) => x.replace('US$', '$')));
      if (curs.size >= 2) add('mixed-currency', 'error', sel(t), { col: rows[0][c] || c + 1, curs: [...curs].join(' / ') });
    }
    const ti = rows.findIndex((r) => r.some((x) => /^(total|sum|合计|总计|合計|小計)$/i.test(x)));
    if (ti > 1) {
      const last = rows[ti].length - 1, stated = num(rows[ti][last]);
      const items = rows.slice(1, ti).map((r) => num(r[r.length - 1])).filter((x) => !isNaN(x));
      const s = items.reduce((a, b) => a + b, 0);
      if (!isNaN(stated) && items.length >= 2 && Math.abs(s - stated) > Math.max(0.01, Math.abs(stated) * 0.005)) add('total-mismatch', 'error', sel(t), { stated: rows[ti][last], sum: s.toLocaleString('en-US', { maximumFractionDigits: 2 }) });
    }
  }

  // ── forms, status, focus, motion, charts, images ──
  for (const el of vis) {
    const cs = getComputedStyle(el);
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName)) {
      const c = rgb(cs.borderTopColor), h = hue(c);
      if (h !== null && (h < 15 || h > 345) && c[0] > 150 && el.getAttribute('aria-invalid') !== 'true' && !el.getAttribute('aria-describedby')) add('error-color-only', 'error', sel(el));
    }
  }
  for (const el of vis) {
    if ((el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') && /^[☰≡×✕✖⋮⋯…→←↑↓+\-<>›‹»«]$/.test(el.textContent.trim()) && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.getAttribute('title')) { add('symbol-button', 'error', sel(el), { text: el.textContent.trim() }); break; }
  }
  for (const el of vis) {
    const own = ownText(el);
    if (own && /^[●•■◆▲]$/.test(own) && !el.getAttribute('aria-label') && !el.getAttribute('title') && hue(rgb(getComputedStyle(el).color)) !== null) { add('color-only', 'error', sel(el)); break; }
  }
  // placeholder used as the only label (axe accepts a placeholder as a name, but it disappears once you type)
  for (const el of vis) {
    if (!['INPUT', 'TEXTAREA'].includes(el.tagName) || !el.getAttribute('placeholder') || ['hidden', 'submit', 'button'].includes(el.type)) continue;
    const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.getAttribute('title');
    if (!labelled) { add('placeholder-label', 'warn', sel(el), { v: el.getAttribute('placeholder').slice(0, 20) }); }
  }
  // a big headline number starting with "+": a total or a change? (e.g. "+2350" under "Subscriptions")
  for (const el of vis) {
    const own = ownText(el);
    if (own && /^\+\s?\d[\d,.]*[kKmM万]?$/.test(own) && parseFloat(getComputedStyle(el).fontSize) >= 20) { add('ambiguous-number', 'note', sel(el), { v: own }); break; }
  }
  // skip link: recommended for public-service sites (GOV.UK); WCAG 2.4.1 is already met by a <main> landmark
  const firstLinks = [...document.querySelectorAll('a[href^="#"]')].slice(0, 3);
  if (document.querySelector('nav, header') && !firstLinks.some((a) => /skip|跳到|跳过|本文へ|スキップ|main|content/i.test(a.textContent + a.getAttribute('href')))) add('no-skip-link', 'note', 'body');
  let focusRemoved = false, focusVisible = false, reduced = false;
  for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch { continue; }
    const walk = (rs) => { for (const r of rs) {
      if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) reduced = true;
      if (r.cssRules) walk(r.cssRules);
      if (r.selectorText && /:focus(?!-visible|-within)/.test(r.selectorText) && /outline(-style)?\s*:\s*(none|0)/.test(r.cssText)) focusRemoved = true;
      if (r.selectorText && /:focus-visible/.test(r.selectorText) && /(outline|box-shadow)\s*:/.test(r.cssText)) focusVisible = true;
    } }; walk(rules); }
  if (focusRemoved && !focusVisible) add('no-focus-style', 'error', 'css :focus');
  const endless = document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity);
  if (endless.length && !reduced) add('motion', 'warn', endless[0].effect.target ? sel(endless[0].effect.target) : 'page', { n: endless.length });
  for (const s of vis.filter((e) => e.tagName === 'svg')) {
    const r = s.getBoundingClientRect();
    if (r.width >= 200 && r.height >= 80 && s.querySelectorAll('rect,path,circle,line,polyline').length >= 3 && !s.querySelector('title,desc') && !s.getAttribute('aria-label') && !s.getAttribute('aria-labelledby')) { add('chart-text', 'error', sel(s)); break; }
  }
  const noSize = vis.filter((e) => e.tagName === 'IMG' && !e.getAttribute('width') && !e.getAttribute('height') && getComputedStyle(e).aspectRatio === 'auto');
  if (noSize.length) add('img-dimensions', 'note', sel(noSize[0]), { n: noSize.length });
  const seen = new Set(); return out.filter((f) => { const k = f.id + f.where; if (seen.has(k)) return false; seen.add(k); return true; });
}
"""

# typography (docs/设计规范.md): sizes, body size, tiny text, characters per line, line height, text colours
TYPE = r"""
() => {
  const sizes = new Map(), colors = new Map(); let total = 0, maxLine = 0, maxCjk = false, maxWhere = '', tight = 0;
  const sel = (el) => el.tagName.toLowerCase() + (el.classList[0] ? '.' + el.classList[0] : '');
  for (const el of document.body.querySelectorAll('*')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
    if (!own) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (el.closest('svg,script,style,noscript,[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el), fs = Math.round(parseFloat(cs.fontSize) * 2) / 2, n = own.length;
    sizes.set(fs, (sizes.get(fs) || 0) + n); colors.set(cs.color, (colors.get(cs.color) || 0) + n); total += n;
    if (el.tagName === 'P' && el.textContent.trim().length >= 60) {
      const cjk = (el.textContent.match(/[぀-ヿ㐀-鿿가-힯]/g) || []).length / el.textContent.length > 0.3;
      const per = Math.round(r.width / (parseFloat(cs.fontSize) * (cjk ? 1 : 0.5)));
      const limit = cjk ? 48 : 90;
      if (per > limit && per / limit > maxLine / (maxCjk ? 48 : 90)) { maxLine = per; maxCjk = cjk; maxWhere = sel(el); }
      const lh = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize); if (lh && lh < 1.4) tight++;
    }
  }
  const out = [];
  const share = (m) => [...m.entries()].filter(([, v]) => v / total >= 0.02).sort((a, b) => b[1] - a[1]);
  const S = share(sizes), C = share(colors);
  const body = S.length ? S[0][0] : 0;
  if (S.length > 8) out.push({ id: 'too-many-sizes', level: 'warn', where: 'page', a: { n: S.length, list: S.map(([k]) => k).join(' / ') } });
  else if (S.length > 6) out.push({ id: 'many-sizes', level: 'note', where: 'page', a: { n: S.length } });
  if (body && body < 12) out.push({ id: 'body-too-small', level: 'warn', where: 'page', a: { px: body } });
  else if (body && body < 14) out.push({ id: 'body-small', level: 'note', where: 'page', a: { px: body } });
  const tiny = [...sizes.entries()].filter(([k, v]) => k < 12 && v / total >= 0.05).reduce((a, [, v]) => a + v, 0);
  if (tiny) out.push({ id: 'tiny-text', level: 'warn', where: 'page', a: { pct: Math.round(100 * tiny / total) } });
  const small = [...sizes.entries()].filter(([k, v]) => k <= 12 && v / total >= 0.08).reduce((a, [, v]) => a + v, 0);
  if (!tiny && small && body >= 14) out.push({ id: 'small-labels', level: 'note', where: 'page', a: { pct: Math.round(100 * small / total) } });
  if (maxLine) out.push({ id: maxCjk ? 'long-lines-cjk' : 'long-lines', level: 'warn', where: maxWhere, a: { n: maxLine } });
  if (tight) out.push({ id: 'tight-leading', level: 'note', where: 'page', a: { n: tight } });
  if (C.length > 6) out.push({ id: 'many-text-colors', level: 'note', where: 'page', a: { n: C.length } });
  return { sizes: S.map(([k]) => k), body, textColors: C.length, maxLine, findings: out };
}
"""

# phone width (390 px)
MOBILE = r"""
() => {
  const out = [];
  const sel = (el) => { let s = el.tagName.toLowerCase(); if (el.id) return s + '#' + el.id; if (el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.'); return s; };
  if (!document.querySelector('meta[name="viewport"]')) out.push({ id: 'no-viewport', level: 'error', where: 'head', a: {} });
  const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 2) {
    const wide = [...document.body.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > W + 2 && getComputedStyle(e).position !== 'fixed');
    const worst = wide.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    out.push({ id: 'h-overflow', level: 'error', where: worst ? sel(worst) : 'body', a: { w: document.documentElement.scrollWidth, vw: W } });
  }
  // only what a finger can actually hit: skip inert / hidden previews and things that ignore pointer events
  const targets = [...document.querySelectorAll('a[href],button,[role=button],input:not([type=hidden]),select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && !e.closest('[inert],[aria-hidden="true"]') && getComputedStyle(e).pointerEvents !== 'none' && getComputedStyle(e).visibility !== 'hidden'; });
  const center = (r) => [r.left + r.width / 2, r.top + r.height / 2];
  const distToRect = ([x, y], r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  const undersized = targets.filter((e) => {
    const r = e.getBoundingClientRect();
    // WCAG 2.5.8 inline exception: a link inside a sentence (its parent has text of its own around it)
    const p = e.parentElement; const inline = p && [...p.childNodes].some((n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.textContent));
    return !inline && (r.height < 24 || r.width < 24);
  });
  // WCAG 2.5.8 spacing exception: a 24px circle on the target's centre must not touch another target (or another
  // undersized target's circle); an isolated small link passes
  const small = undersized.filter((e) => {
    const c = center(e.getBoundingClientRect());
    return targets.some((o) => o !== e && (distToRect(c, o.getBoundingClientRect()) < 12 || (undersized.includes(o) && Math.hypot(c[0] - center(o.getBoundingClientRect())[0], c[1] - center(o.getBoundingClientRect())[1]) < 24)));
  });
  if (small.length) out.push({ id: 'tap-target', level: 'warn', where: sel(small[0]), a: { n: small.length } });
  // comfort (not a WCAG AA failure): targets under 32px that sit within 8px of another one are easy to mis-tap
  const cramped = targets.filter((e) => !small.includes(e) && (() => { const r = e.getBoundingClientRect(); if (r.height >= 32 && r.width >= 32) return false;
    const p = e.parentElement; if (p && [...p.childNodes].some((n) => n.nodeType === 3 && /[\p{L}\p{N}]/u.test(n.textContent))) return false;
    return targets.some((o) => o !== e && distToRect(center(r), o.getBoundingClientRect()) < Math.max(r.width, r.height) / 2 + 8); })());
  if (cramped.length >= 2) out.push({ id: 'tap-comfort', level: 'note', where: sel(cramped[0]), a: { n: cramped.length } });
  return out;
}
"""

# ── wording ──────────────────────────────────────────────────────────────────────────────────────────────────────
MSG = {
 "zh": {
  "gradient-hero": ("整块大面积渐变背景", "用一个实色区块，把强调色留给按钮和关键数字"),
  "gradient-text": ("渐变文字", "标题用正常实色文字，靠字号和字重分主次"),
  "glow": ("彩色发光阴影", "去掉发光；需要层次时用很淡的灰色阴影或一条细边线"),
  "glass-card": ("内容卡片用了玻璃/磨砂效果", "玻璃只留给导航和弹层这种浮在上面的东西，内容卡片用实色"),
  "pill-eyebrow": ("首屏标题上方的胶囊标签", "删掉，或改成一句具体的话放进副标题"),
  "emoji-heading": ("标题里有 emoji：{text}", "去掉 emoji，标题直接说用户能得到什么"),
  "hype-copy": ("营销腔用词：{word}", "换成具体的事实，例如“导入 3 万行只要 2 秒”"),
  "vague-cta": ("按钮文字太笼统：{text}", "写清楚点了会发生什么，例如“导入第一份数据”"),
  "icon-card-row": ("{n} 张一样的“图标 + 标题 + 一句话”卡片", "改成一个主要卖点配真实截图，其余写成带细线分隔的列表"),
  "purple": ("大面积紫色/靛蓝（{pct}% 的彩色面积）", "选一个和行业有关的主色；紫蓝渐变是最常见的 AI 默认配色"),
  "all-centered": ("大部分区块居中对齐", "正文和列表左对齐，只把少数短标题居中"),
  "default-font": ("主字体是 {font}", "可以用，但配一个有性格的标题字体，或者换掉"),
  "lorem": ("占位文字 Lorem ipsum 还没删", "换成真实内容；没有内容就先删掉这一块"),
  "fake-person": ("像是编出来的证言或人名：{text}", "用真实客户的名字和可以核实的数字，或者先不放证言"),
  "fake-logos": ("“客户 logo” 是虚构公司：{names}", "只放真的客户；没有就删掉这一行"),
  "dead-link": ("{n} 个链接或按钮指向 #，点了没反应", "填上真实地址，或者先去掉"),
  "stale-year": ("版权年份停在 {y}", "改成当前年份，或用自动生成的年份"),
  "vague-link": ("链接文字“{text}”看不出去哪里", "链接文字写清楚目的地，例如“查看价格”"),
  "pct-sum": ("占比加起来是 {sum}%", "检查数据：互斥的分类加起来应该是 100%；如果可以重叠，要写明"),
  "negative-rate": ("比率是负数：{v}", "检查算法；负的退款率、转化率通常是算错了"),
  "mixed-dates": ("「{col}」这一列日期格式混用：{fmts}", "同一列统一一种格式，例如 2026-12-01"),
  "mixed-currency": ("「{col}」这一列混用了币种：{curs}", "统一币种，或单独加一列币种并分开合计"),
  "total-mismatch": ("合计写的是 {stated}，明细加起来是 {sum}", "合计用公式从明细算出来，不要手填"),
  "error-color-only": ("输入框只用红色边框表示出错", "在输入框旁边写出错误原因，并设 aria-invalid"),
  "symbol-button": ("按钮只有符号“{text}”，读屏会念成符号名", "加 aria-label 写清作用，例如 aria-label=\"打开菜单\""),
  "placeholder-label": ("输入框只有占位文字「{v}」，没有标签", "加 <label for> 或 aria-label；占位文字一输入就消失，不能代替标签"),
  "ambiguous-number": ("大号数字「{v}」带加号，看不出是总数还是增量", "写清楚：总数不加号；增量写成“比上月 +2,350”"),
  "no-skip-link": ("没有“跳到正文”链接", "在页首加一个“跳到正文”链接（键盘用户不用每页都按过导航）；公共服务网站通常要求有"),
  "tap-comfort": ("手机上 {n} 个可点的东西又小又挤，容易点错", "常用操作做到 44×44px，相邻的之间留 8px 以上"),
  "color-only": ("状态只用颜色圆点表示", "在圆点旁边加文字（例如“已发货”），色弱和读屏用户才分得清"),
  "no-focus-style": ("去掉了焦点框（:focus 设成 outline: none），又没有补 :focus-visible", "保留焦点框，或用 :focus-visible 画一个清楚的焦点样式"),
  "motion": ("{n} 个无限循环的动画，没有照顾“减少动态效果”设置", "加 @media (prefers-reduced-motion: reduce) 关掉动画，或让动画几秒后停下"),
  "chart-text": ("图表没有文字说明，读屏用户拿不到数据", "给 svg 加 role=\"img\" 和 aria-label，或在图下放一句结论 / 数据表"),
  "img-dimensions": ("{n} 张图片没有设宽高，加载时页面会跳", "给 img 写 width 和 height（或 CSS aspect-ratio）"),
  "no-viewport": ("没有 viewport 设置，手机上会缩成一小块", "在 <head> 里加 <meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"),
  "h-overflow": ("手机宽度下页面横向溢出（内容宽 {w}px，屏幕 {vw}px）", "给最宽的元素设 max-width: 100%，图片用 width: 100%; height: auto"),
  "tap-target": ("手机上 {n} 个可点的东西太小（小于 24px）", "点按区域至少 24×24px，常用操作做到 44×44px，并拉开间距"),
  "too-many-sizes": ("用了 {n} 种字号（{list}px）", "收成 5–6 级的字号阶梯，靠大小和粗细分主次"),
  "many-sizes": ("用了 {n} 种字号", "5–6 级通常就够了"),
  "body-too-small": ("正文主字号只有 {px}px", "桌面正文 14–16px（密集工具界面最小 13px）"),
  "body-small": ("正文主字号 {px}px", "工具界面 14px、官网和长文 16px 更好读"),
  "tiny-text": ("{pct}% 的文字小于 12px", "最小用 12px，只给时间、单位这类辅助信息"),
  "small-labels": ("{pct}% 的文字是 12px 的小字", "标签和说明至少 12px，关键标签用正文字号"),
  "long-lines-cjk": ("段落一行约 {n} 个字", "中文一行 40 字以内（最多 48）：给段落设 max-width: 40em"),
  "long-lines": ("段落一行约 {n} 个字符", "英文一行 50–75 个字符：给段落设 max-width: 65ch"),
  "tight-leading": ("{n} 段正文行高小于 1.4", "正文行高 1.5–1.7，中日文 1.7 左右更好读"),
  "many-text-colors": ("正文用了 {n} 种文字颜色", "每种底色上 3 种文字色（主、次、弱）加 1 种强调色"),
  "contrast-review": ("{n} 处文字压在图片或半透明底上，自动工具算不出对比度", "人工确认对比度 ≥ 4.5:1；稳妥的做法是在文字下面垫一层实色"),
  "click-only": ("{n} 个元素看起来能点（鼠标是手形），键盘却到不了", "改成 <button> 或 <a href>；非要用 div 就加 tabindex=\"0\"、role=\"button\" 和 Enter / 空格键处理"),
  "mouse-only": ("按钮用鼠标能打开，用键盘按 Enter 打不开", "用真正的 <button>；自定义按钮要处理 Enter 和空格键"),
  "key-trap": ("键盘焦点卡在一个地方出不去", "检查这里的键盘事件，别拦截 Tab；弹窗以外的地方不要困住焦点"),
  "label-in-name": ("按钮上写的是「{vis}」，读屏和语音控制听到的却是「{name}」", "aria-label 要包含看得见的文字（最好以它开头），或者干脆去掉 aria-label"),
  "struck-price": ("{n} 个划线原价，读屏念起来和现价一样", "在原价前加读屏能念的文字，例如 <span class=\"sr-only\">原价</span>，或用 aria-label"),
  "dialog-role": ("弹窗没有 dialog 角色，读屏不知道打开了一个对话框", "用 <dialog> 并以 showModal() 打开，或加 role=\"dialog\" aria-modal=\"true\""),
  "dialog-name": ("弹窗没有名字", "用 aria-labelledby 指向弹窗标题"),
  "dialog-focus": ("弹窗打开后，焦点还留在后面的页面上", "打开时把焦点移进弹窗（第一个输入框或关闭按钮）；<dialog>.showModal() 会自动做"),
  "dialog-leak": ("弹窗开着时，按 Tab 会跑到后面的页面", "把焦点限制在弹窗里：用 <dialog>.showModal()，或给背景加 inert"),
  "dialog-esc": ("按 Esc 关不掉弹窗", "按 Esc 关闭弹窗（<dialog> 自带）"),
  "dialog-return": ("关掉弹窗后，焦点没有回到打开它的按钮", "关闭时把焦点还给原来的按钮，键盘用户才不会迷路"),
  "no-expanded": ("按钮「{text}」打开了菜单，但没告诉读屏“已展开 / 已收起”", "按钮加 aria-expanded，打开时设 true、关上时设 false"),
  "focus-invisible": ("{n} 个可以用键盘停留的地方，焦点落上去时看不出来", "给 :focus-visible 画清楚的焦点框，例如 outline: 2px solid 加 outline-offset"),
  "focus-hidden": ("{n} 次按 Tab 时，焦点落到了看不见的元素上", "把看不见的元素移出键盘顺序（display:none、inert 或 tabindex=\"-1\"）"),
  "h-overflow-tablet": ("平板宽度（820px）下页面横向溢出（内容宽 {w}px）", "检查 768–1024px 之间的断点，给宽元素设 max-width: 100%"),
 },
 "en": {
  "gradient-hero": ("Large gradient background block", "Use one solid colour block and keep the accent colour for buttons and key numbers"),
  "gradient-text": ("Gradient text", "Use solid text; build hierarchy with size and weight"),
  "glow": ("Coloured glow shadow", "Remove the glow; for depth use a faint grey shadow or a thin border"),
  "glass-card": ("Glass / frosted effect on a content card", "Keep glass for floating layers (navigation, popovers); content cards should be solid"),
  "pill-eyebrow": ("Pill-shaped eyebrow label above the headline", "Remove it, or turn it into a concrete sentence in the subheading"),
  "emoji-heading": ("Emoji in a heading: {text}", "Drop the emoji; say what the user gets"),
  "hype-copy": ("Hype wording: {word}", "Replace with a concrete fact, e.g. “imports 30,000 rows in 2 seconds”"),
  "vague-cta": ("Vague button text: {text}", "Say what happens on click, e.g. “Import your first file”"),
  "icon-card-row": ("{n} look-alike “icon + heading + one line” cards", "Lead with one main point and a real screenshot; list the rest with thin separators"),
  "purple": ("Purple / indigo dominates ({pct}% of the coloured area)", "Pick a colour that fits the business; purple-blue gradients are the most common AI default"),
  "all-centered": ("Most blocks are centre-aligned", "Left-align body text and lists; centre only a few short headings"),
  "default-font": ("Main font is {font}", "Fine, but pair it with a heading font with character, or replace it"),
  "lorem": ("Lorem ipsum placeholder text left in", "Replace with real content, or remove the block until you have it"),
  "fake-person": ("Looks like a made-up testimonial or name: {text}", "Use a real customer and a number that can be checked, or leave testimonials out"),
  "fake-logos": ("“Customer logos” are fictional companies: {names}", "Show real customers only, or remove the row"),
  "dead-link": ("{n} links or buttons point to # and do nothing", "Add the real destination or remove them"),
  "stale-year": ("Copyright year is {y}", "Use the current year (or generate it)"),
  "vague-link": ("Link text “{text}” does not say where it goes", "Name the destination, e.g. “See pricing”"),
  "pct-sum": ("Shares add up to {sum}%", "Check the data: exclusive categories must add up to 100%; say so if they overlap"),
  "negative-rate": ("Negative rate: {v}", "Check the formula; a negative refund or conversion rate is usually a bug"),
  "mixed-dates": ("Column “{col}” mixes date formats: {fmts}", "Use one format per column, e.g. 2026-12-01"),
  "mixed-currency": ("Column “{col}” mixes currencies: {curs}", "Use one currency, or add a currency column and total each separately"),
  "total-mismatch": ("Total says {stated}, the rows add up to {sum}", "Compute the total from the rows instead of typing it"),
  "error-color-only": ("An input shows an error only with a red border", "Write the error next to the field and set aria-invalid"),
  "symbol-button": ("Button text is only the symbol “{text}”; screen readers read the symbol's name", "Add an aria-label that says what it does, e.g. aria-label=\"Open menu\""),
  "placeholder-label": ("Input has only the placeholder “{v}” as its label", "Add a <label for> or aria-label; placeholders vanish once you type"),
  "ambiguous-number": ("Big number “{v}” has a plus sign: total or change?", "Make it explicit: no sign for totals; write changes as “+2,350 vs last month”"),
  "no-skip-link": ("No “skip to main content” link", "Add one at the top so keyboard users can jump past the navigation; public-service sites usually require it"),
  "tap-comfort": ("{n} tap targets on phones are small and close together; easy to mis-tap", "Make common actions 44×44px with at least 8px between them"),
  "color-only": ("Status is shown only by a coloured dot", "Add a word next to the dot (e.g. “Shipped”) for colour-blind and screen-reader users"),
  "no-focus-style": ("Focus outline removed (:focus { outline: none }) with no :focus-visible replacement", "Keep the outline, or draw a clear :focus-visible style"),
  "motion": ("{n} endless animations ignore the “reduce motion” setting", "Add @media (prefers-reduced-motion: reduce) to stop them, or let them stop after a few seconds"),
  "chart-text": ("Chart has no text alternative; screen-reader users get no data", "Give the svg role=\"img\" and an aria-label, or put a one-line takeaway / data table under it"),
  "img-dimensions": ("{n} images have no width/height; the page jumps while loading", "Set width and height on img (or CSS aspect-ratio)"),
  "no-viewport": ("No viewport meta tag; the page shrinks to a tiny block on phones", "Add <meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"> to <head>"),
  "h-overflow": ("Scrolls sideways at phone width (content {w}px, screen {vw}px)", "Give the widest element max-width: 100%; images width: 100%; height: auto"),
  "tap-target": ("{n} tap targets are too small on phones (under 24px)", "At least 24×24px, 44×44px for common actions, with space between them"),
  "too-many-sizes": ("{n} font sizes in use ({list}px)", "Reduce to a 5–6 step scale; build hierarchy with size and weight"),
  "many-sizes": ("{n} font sizes in use", "5–6 steps are usually enough"),
  "body-too-small": ("Body text is only {px}px", "14–16px on desktop (13px minimum for dense tools)"),
  "body-small": ("Body text is {px}px", "14px for tools, 16px for sites and long reading is easier"),
  "tiny-text": ("{pct}% of the text is under 12px", "12px minimum, and only for meta information like times and units"),
  "small-labels": ("{pct}% of the text is small 12px type", "Labels and help text at least 12px; key labels at body size"),
  "long-lines-cjk": ("Paragraph lines run to about {n} characters", "Keep CJK lines within 40 characters (48 max): max-width: 40em"),
  "long-lines": ("Paragraph lines run to about {n} characters", "Keep lines at 50–75 characters: max-width: 65ch"),
  "tight-leading": ("{n} paragraphs have a line height under 1.4", "Use 1.5–1.7 for body text (about 1.7 for CJK)"),
  "many-text-colors": ("{n} text colours in use", "Three text colours per background (primary, secondary, muted) plus one accent"),
  "contrast-review": ("{n} pieces of text sit on an image or translucent layer; contrast cannot be computed automatically", "Check by eye for at least 4.5:1; safest is a solid backing behind the text"),
  "click-only": ("{n} elements look clickable (pointer cursor) but the keyboard can't reach them", "Use <button> or <a href>; if it must be a div, add tabindex=\"0\", role=\"button\" and Enter/Space handling"),
  "mouse-only": ("The button opens with a mouse click but not with Enter", "Use a real <button>; custom buttons must handle Enter and Space"),
  "key-trap": ("Keyboard focus gets stuck in one place", "Check the key handlers here and don't swallow Tab; only a modal may hold focus"),
  "label-in-name": ("The button shows “{vis}” but screen readers and voice control hear “{name}”", "Make the aria-label contain the visible text (ideally start with it), or drop the aria-label"),
  "struck-price": ("{n} struck-through old prices sound the same as the current price to a screen reader", "Add text a screen reader can read, e.g. <span class=\"sr-only\">Was</span>, or an aria-label"),
  "dialog-role": ("The popup has no dialog role, so screen readers don't know a dialog opened", "Use <dialog> opened with showModal(), or add role=\"dialog\" aria-modal=\"true\""),
  "dialog-name": ("The dialog has no name", "Point aria-labelledby at the dialog's heading"),
  "dialog-focus": ("When the popup opens, focus stays on the page behind it", "Move focus into the dialog when it opens (first field or the close button); <dialog>.showModal() does this"),
  "dialog-leak": ("With the popup open, Tab moves focus to the page behind it", "Keep focus inside: use <dialog>.showModal(), or make the background inert"),
  "dialog-esc": ("Esc doesn't close the popup", "Close it on Esc (<dialog> does this for you)"),
  "dialog-return": ("After closing the popup, focus doesn't go back to the button that opened it", "Return focus to the opening button on close"),
  "no-expanded": ("“{text}” opens a menu but never says expanded / collapsed", "Add aria-expanded to the button: true when open, false when closed"),
  "focus-invisible": ("{n} keyboard stops show no visible focus", "Draw a clear :focus-visible style, e.g. outline: 2px solid with an outline-offset"),
  "focus-hidden": ("{n} Tab presses land on something you can't see", "Take hidden elements out of the tab order (display:none, inert or tabindex=\"-1\")"),
  "h-overflow-tablet": ("At tablet width (820px) the page scrolls sideways (content {w}px wide)", "Check breakpoints between 768 and 1024px and give wide elements max-width: 100%"),
 },
 "ja": {
  "gradient-hero": ("大きなグラデーション背景", "単色のブロックにし、アクセントカラーはボタンと重要な数字だけに使う"),
  "gradient-text": ("グラデーション文字", "見出しは単色にし、大きさと太さで強弱をつける"),
  "glow": ("色付きの発光する影", "発光をやめ、奥行きは薄いグレーの影か細い線で"),
  "glass-card": ("コンテンツのカードにすりガラス効果", "ガラスはナビやポップオーバーなど浮いている要素だけに。カードは単色で"),
  "pill-eyebrow": ("見出しの上のピル型ラベル", "削除するか、具体的な一文にしてサブ見出しへ"),
  "emoji-heading": ("見出しに絵文字：{text}", "絵文字を外し、ユーザーが得られることを直接書く"),
  "hype-copy": ("誇大な言い回し：{word}", "具体的な事実に置き換える（例：「3万行を2秒で取り込み」）"),
  "vague-cta": ("ボタンの文言があいまい：{text}", "押すと何が起きるかを書く（例：「最初のファイルを取り込む」）"),
  "icon-card-row": ("同じ形の「アイコン＋見出し＋一文」カードが {n} 枚", "主な価値を1つ、実際の画面と一緒に。残りは区切り線つきのリストに"),
  "purple": ("紫・藍色が大部分（色面積の {pct}%）", "業種に合った色を選ぶ。紫〜青のグラデーションはAIの定番配色"),
  "all-centered": ("ほとんどのブロックが中央揃え", "本文とリストは左揃え、中央揃えは短い見出しだけに"),
  "default-font": ("主なフォントは {font}", "使ってもよいが、個性のある見出し用フォントと組み合わせるか変更する"),
  "lorem": ("ダミーテキスト（Lorem ipsum）が残っている", "実際の内容に置き換えるか、ブロックごと外す"),
  "fake-person": ("架空と思われる推薦文・人名：{text}", "実在の顧客と確認できる数字を使う。なければ載せない"),
  "fake-logos": ("「導入企業ロゴ」が架空の会社：{names}", "実際の顧客だけを載せる。なければ行ごと削除"),
  "dead-link": ("{n} 個のリンク・ボタンが # を指していて何も起きない", "正しいリンク先を入れるか、外す"),
  "stale-year": ("著作権表示の年が {y} のまま", "今年に直すか、自動で出す"),
  "vague-link": ("リンク文字「{text}」では行き先がわからない", "行き先を書く（例：「料金を見る」）"),
  "pct-sum": ("割合の合計が {sum}%", "データを確認。重ならない区分なら合計は100%。重なるならそう明記する"),
  "negative-rate": ("率がマイナス：{v}", "計算式を確認。マイナスの返品率・転換率はたいてい計算ミス"),
  "mixed-dates": ("「{col}」列で日付の形式が混在：{fmts}", "列ごとに形式を統一（例：2026-12-01）"),
  "mixed-currency": ("「{col}」列で通貨が混在：{curs}", "通貨を統一するか、通貨列を分けて別々に合計"),
  "total-mismatch": ("合計は {stated}、明細の合計は {sum}", "合計は手入力せず明細から計算する"),
  "error-color-only": ("入力欄のエラーを赤枠だけで示している", "欄の近くにエラー内容を文字で書き、aria-invalid を付ける"),
  "symbol-button": ("ボタンが記号「{text}」だけで、読み上げでは記号名になる", "aria-label で役割を書く（例：aria-label=\"メニューを開く\"）"),
  "placeholder-label": ("入力欄がプレースホルダー「{v}」だけでラベルがない", "<label for> か aria-label を付ける。プレースホルダーは入力すると消える"),
  "ambiguous-number": ("大きな数字「{v}」にプラス記号：合計か増減か不明", "合計なら記号なし、増減なら「前月比 +2,350」のように書く"),
  "no-skip-link": ("「本文へスキップ」リンクがない", "先頭に置くと、キーボード利用者が毎回ナビを飛ばせる。公共サービスのサイトでは通常必須"),
  "tap-comfort": ("スマホでタップできる要素が {n} 個、小さく密集していて押し間違えやすい", "よく使う操作は 44×44px、隣との間隔は 8px 以上"),
  "color-only": ("状態を色の丸だけで示している", "丸の横に文字（例：「発送済み」）を添える"),
  "no-focus-style": ("フォーカス枠を消している（:focus { outline: none }）のに :focus-visible の代わりがない", "フォーカス枠を残すか、:focus-visible ではっきりした枠を描く"),
  "motion": ("無限ループのアニメーションが {n} 個、「視差効果を減らす」設定に対応していない", "@media (prefers-reduced-motion: reduce) で止めるか、数秒で止まるようにする"),
  "chart-text": ("グラフに代替テキストがなく、読み上げではデータが伝わらない", "svg に role=\"img\" と aria-label を付けるか、下に結論の一文か表を置く"),
  "img-dimensions": ("{n} 枚の画像に幅・高さがなく、読み込み中にレイアウトがずれる", "img に width と height（または CSS の aspect-ratio）を指定"),
  "no-viewport": ("viewport の指定がなく、スマホでは小さく縮んで表示される", "<head> に <meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"> を追加"),
  "h-overflow": ("スマホ幅で横にはみ出す（内容 {w}px、画面 {vw}px）", "一番広い要素に max-width: 100%、画像は width: 100%; height: auto"),
  "tap-target": ("スマホでタップできる要素が {n} 個小さすぎる（24px 未満）", "24×24px 以上、よく使う操作は 44×44px、間隔も空ける"),
  "too-many-sizes": ("文字サイズが {n} 種類（{list}px）", "5〜6段階のスケールにまとめ、大きさと太さで強弱をつける"),
  "many-sizes": ("文字サイズが {n} 種類", "5〜6段階で十分なことが多い"),
  "body-too-small": ("本文の文字サイズが {px}px しかない", "デスクトップの本文は 14〜16px（密度の高い業務画面でも 13px 以上）"),
  "body-small": ("本文の文字サイズは {px}px", "業務画面は 14px、サイトや長文は 16px が読みやすい"),
  "tiny-text": ("文字の {pct}% が 12px 未満", "最小 12px。時刻や単位などの補助情報だけに"),
  "small-labels": ("文字の {pct}% が 12px の小さな文字", "ラベルや説明は 12px 以上、大事なラベルは本文サイズで"),
  "long-lines-cjk": ("段落の1行が約 {n} 文字", "日本語は1行40字以内（最大48字）：max-width: 40em"),
  "long-lines": ("段落の1行が約 {n} 文字", "英文は1行50〜75文字：max-width: 65ch"),
  "tight-leading": ("{n} 段落の行間が 1.4 未満", "本文の行間は 1.5〜1.7、日本語は 1.7 前後が読みやすい"),
  "many-text-colors": ("文字色が {n} 色", "背景ごとに文字色3色（主・副・弱）＋アクセント1色"),
  "contrast-review": ("{n} か所の文字が画像や半透明の上にあり、コントラストを自動計算できない", "4.5:1 以上かを目視で確認。文字の下に単色の帯を敷くのが確実"),
  "click-only": ("{n} 個の要素がクリックできそう（手の形のカーソル）なのに、キーボードで届かない", "<button> か <a href> に。div のままなら tabindex=\"0\"・role=\"button\"・Enter/スペースの処理を付ける"),
  "mouse-only": ("マウスでは開くが、Enter キーでは開かないボタン", "本物の <button> を使う。独自ボタンは Enter とスペースを処理する"),
  "key-trap": ("キーボードのフォーカスが一か所から抜けられない", "ここのキー処理で Tab を止めていないか確認。フォーカスを閉じ込めてよいのはモーダルだけ"),
  "label-in-name": ("ボタンの表示は「{vis}」なのに、読み上げや音声操作では「{name}」になる", "aria-label に表示中の文字を含める（先頭が望ましい）か、aria-label を外す"),
  "struck-price": ("取り消し線の元値 {n} 件が、読み上げでは今の価格と区別できない", "<span class=\"sr-only\">通常価格</span> のように読み上げ用の文字を添えるか、aria-label を付ける"),
  "dialog-role": ("ポップアップに dialog の役割がなく、読み上げでは開いたことがわからない", "<dialog> を showModal() で開くか、role=\"dialog\" aria-modal=\"true\" を付ける"),
  "dialog-name": ("ダイアログに名前がない", "aria-labelledby でダイアログの見出しを指す"),
  "dialog-focus": ("ポップアップが開いても、フォーカスが後ろのページに残る", "開いたらフォーカスを中へ移す（最初の入力欄か閉じるボタン）。<dialog>.showModal() なら自動"),
  "dialog-leak": ("ポップアップを開いたまま Tab を押すと、後ろのページに移ってしまう", "フォーカスを中に閉じ込める：<dialog>.showModal() か、背景に inert"),
  "dialog-esc": ("Esc でポップアップが閉じない", "Esc で閉じる（<dialog> なら標準で閉じる）"),
  "dialog-return": ("閉じた後、フォーカスが開いたボタンに戻らない", "閉じるときに開いたボタンへフォーカスを戻す"),
  "no-expanded": ("「{text}」でメニューが開くが、開閉の状態を読み上げに伝えていない", "ボタンに aria-expanded を付け、開いたら true、閉じたら false"),
  "focus-invisible": ("キーボードで止まる {n} か所で、フォーカスが見えない", ":focus-visible にはっきりした枠を付ける（例：outline: 2px solid と outline-offset）"),
  "focus-hidden": ("Tab を {n} 回押すと、見えない要素にフォーカスが当たる", "見えない要素は Tab 順から外す（display:none、inert、tabindex=\"-1\"）"),
  "h-overflow-tablet": ("タブレット幅（820px）で横にはみ出す（内容の幅 {w}px）", "768〜1024px のブレークポイントを確認し、幅の広い要素に max-width: 100%"),
 },
}
# axe rule names in zh / ja (English uses axe's own help text)
AXE_NAME = {
 "zh": {"color-contrast": "文字和背景对比度不够", "image-alt": "图片没有替代文字", "button-name": "按钮没有名字（读屏念不出来）", "label": "输入框没有标签",
        "select-name": "下拉框没有标签", "link-name": "链接没有名字", "html-has-lang": "页面没写语言", "document-title": "页面没有标题", "region": "内容不在地标区域里",
        "target-size": "点按区域太小（小于 24px）", "heading-order": "标题层级跳级", "landmark-one-main": "缺少 main 区域", "page-has-heading-one": "没有一级标题",
        "scrollable-region-focusable": "可滚动区域键盘进不去", "bypass": "没有“跳到正文”的方式", "list": "列表结构不对", "listitem": "列表项不在列表里",
        "label-content-name-mismatch": "按钮上看得见的文字不在它的读屏名字里（语音控制会找不到）", "aria-dialog-name": "弹窗没有名字", "nested-interactive": "可点的东西套在另一个可点的东西里",
        "link-in-text-block": "正文里的链接只靠颜色区分", "frame-title": "内嵌框架没有标题", "duplicate-id-aria": "被引用的 id 重复了"},
 "ja": {"color-contrast": "文字と背景のコントラスト不足", "image-alt": "画像に代替テキストがない", "button-name": "ボタンに名前がない（読み上げられない）", "label": "入力欄にラベルがない",
        "select-name": "セレクトにラベルがない", "link-name": "リンクに名前がない", "html-has-lang": "ページの言語が指定されていない", "document-title": "ページにタイトルがない", "region": "ランドマークの外にある内容",
        "target-size": "タップ領域が小さい（24px 未満）", "heading-order": "見出しレベルが飛んでいる", "landmark-one-main": "main 領域がない", "page-has-heading-one": "h1 がない",
        "scrollable-region-focusable": "スクロール領域にキーボードで入れない", "bypass": "本文へスキップする手段がない", "list": "リスト構造が正しくない", "listitem": "リスト項目がリストの外にある",
        "label-content-name-mismatch": "ボタンの表示文字が読み上げ名に含まれていない（音声操作で見つからない）", "aria-dialog-name": "ダイアログに名前がない", "nested-interactive": "操作できる要素の中に別の操作できる要素がある",
        "link-in-text-block": "本文中のリンクが色だけで区別されている", "frame-title": "iframe にタイトルがない", "duplicate-id-aria": "参照されている id が重複している"},
}
AXE_FIX = {
 "en": {"color-contrast": "Raise the contrast between text and background to at least 4.5:1 (3:1 for large text)", "image-alt": "Give the img an alt that says what it shows; use alt=\"\" for decoration",
        "button-name": "Give the button visible text or an aria-label", "label": "Pair the input with a <label for> or add an aria-label; a placeholder is not a label",
        "select-name": "Pair the select with a <label for>", "link-name": "Give the link text or an aria-label", "html-has-lang": "Set the page language: <html lang=\"en\"> (ja, zh-CN …)",
        "scrollable-region-focusable": "Give the scrolling area tabindex=\"0\", role=\"region\" and an aria-label", "target-size": "Make the tap area at least 24×24px",
        "bypass": "Add a “skip to main content” link, or mark the content with <main>", "region": "Put the content inside landmarks such as header, main and footer",
        "heading-order": "Do not skip heading levels (h2 → h3, not h2 → h4)", "landmark-one-main": "Wrap the main content in <main>", "page-has-heading-one": "Give the page one <h1>"},
 "zh": {"color-contrast": "文字和背景对比度提高到 4.5:1 以上（大字 3:1）", "image-alt": "给 img 写 alt：说明图片内容；装饰图写 alt=\"\"", "button-name": "给按钮加文字或 aria-label",
        "label": "给输入框配 <label for>，或加 aria-label；占位文字不能代替标签", "select-name": "给下拉框配 <label for>", "link-name": "给链接加文字或 aria-label",
        "html-has-lang": "<html lang=\"zh-CN\">（日文 ja、英文 en）", "scrollable-region-focusable": "给可滚动区域加 tabindex=\"0\"、role=\"region\" 和 aria-label",
        "target-size": "点按区域至少 24×24px", "bypass": "在页首加“跳到正文”链接，或用 <main> 标出正文", "region": "把内容放进 header / main / footer 等地标里",
        "heading-order": "标题不要跳级（h2 下面接 h3，不要直接 h4）", "landmark-one-main": "用 <main> 包住正文", "page-has-heading-one": "每页一个 <h1>",
        "label-content-name-mismatch": "让 aria-label 以看得见的文字开头，或者去掉 aria-label", "aria-dialog-name": "用 aria-labelledby 指向弹窗标题", "nested-interactive": "把里面的按钮或链接移出来",
        "link-in-text-block": "给正文里的链接加下划线", "frame-title": "给 iframe 加 title", "duplicate-id-aria": "每个 id 只用一次"},
 "ja": {"color-contrast": "コントラストを 4.5:1 以上に（大きな文字は 3:1）", "image-alt": "img に alt を書く。装飾画像は alt=\"\"", "button-name": "ボタンに文字か aria-label を付ける",
        "label": "入力欄に <label for> か aria-label を付ける。プレースホルダーはラベルの代わりにならない", "select-name": "セレクトに <label for> を付ける", "link-name": "リンクに文字か aria-label を付ける",
        "html-has-lang": "<html lang> でページの言語を指定（日本語なら ja、英語なら en）", "scrollable-region-focusable": "スクロール領域に tabindex=\"0\"・role=\"region\"・aria-label を付ける",
        "target-size": "タップ領域を 24×24px 以上に", "bypass": "先頭に「本文へスキップ」リンクを置くか、<main> で本文を示す", "region": "内容を header / main / footer などのランドマークに入れる",
        "heading-order": "見出しレベルを飛ばさない（h2 の次は h3）", "landmark-one-main": "本文を <main> で囲む", "page-has-heading-one": "ページに h1 を1つ",
        "label-content-name-mismatch": "aria-label を表示中の文字で始めるか、aria-label を外す", "aria-dialog-name": "aria-labelledby でダイアログの見出しを指す", "nested-interactive": "内側のボタンやリンクを外に出す",
        "link-in-text-block": "本文中のリンクに下線を付ける", "frame-title": "iframe に title を付ける", "duplicate-id-aria": "id は1つにつき1回だけ使う"},
}

# WCAG success criteria for our own checks (axe findings carry their own tags)
OWN_SC = {"tap-comfort": ["2.5.5"], "no-skip-link": ["2.4.1"], "placeholder-label": ["3.3.2", "1.3.1"], "symbol-button": ["4.1.2", "2.4.6"], "error-color-only": ["3.3.1", "1.4.1"], "color-only": ["1.4.1"], "no-focus-style": ["2.4.7"], "motion": ["2.2.2"], "chart-text": ["1.1.1"],
          "no-viewport": ["1.4.10"], "h-overflow": ["1.4.10"], "tap-target": ["2.5.8"], "vague-link": ["2.4.4"], "contrast-review": ["1.4.3"],
          "long-lines": ["1.4.8"], "long-lines-cjk": ["1.4.8"],
          "click-only": ["2.1.1"], "mouse-only": ["2.1.1"], "key-trap": ["2.1.2"], "label-in-name": ["2.5.3"], "struck-price": ["1.3.1"],
          "dialog-role": ["4.1.2"], "dialog-name": ["4.1.2"], "dialog-focus": ["2.4.3"], "dialog-leak": ["2.4.3"], "dialog-return": ["2.4.3"],
          "no-expanded": ["4.1.2"], "focus-invisible": ["2.4.7"], "focus-hidden": ["2.4.7"], "h-overflow-tablet": ["1.4.10"]}
SC_LEVEL = {"1.1.1": "A", "1.3.1": "A", "1.4.1": "A", "1.4.3": "AA", "1.4.4": "AA", "1.4.8": "AAA", "1.4.10": "AA", "1.4.11": "AA", "1.4.12": "AA",
            "2.1.1": "A", "2.1.2": "A", "2.2.2": "A", "2.4.3": "A", "2.5.3": "A", "2.4.1": "A", "2.4.2": "A", "2.4.4": "A", "2.4.6": "AA", "2.4.7": "AA", "2.5.5": "AAA", "2.5.8": "AA", "3.1.1": "A", "3.3.1": "A", "3.3.2": "A", "4.1.2": "A"}
WCAG21 = {"1.3.4", "1.3.5", "1.3.6", "1.4.10", "1.4.11", "1.4.12", "1.4.13", "2.1.4", "2.2.6", "2.3.3", "2.5.1", "2.5.2", "2.5.3", "2.5.4", "2.5.5", "2.5.6", "4.1.3"}
WCAG22 = {"2.4.11", "2.4.12", "2.4.13", "2.5.7", "2.5.8", "3.2.6", "3.3.7", "3.3.8", "3.3.9"}

def standards(scs, level_hint=None):
    """WCAG 2.2 SC → also EN 301 549 v3.2.1 clause 9.x (EAA, = WCAG 2.1 A/AA) and JIS X 8341-3:2016 (= WCAG 2.0)"""
    out = []
    for sc in scs:
        lv = SC_LEVEL.get(sc, level_hint or "")
        parts = [f"WCAG 2.2 {sc}" + (f" ({lv})" if lv else "")]
        if sc not in WCAG22 and lv in ("A", "AA"): parts.append(f"EN 301 549 9.{sc}")
        if sc not in WCAG21 and sc not in WCAG22 and lv in ("A", "AA"): parts.append(f"JIS X 8341-3 {sc}")
        out.append(" · ".join(parts))
    return out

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

AXE_RUN = r"""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']},rules:{'region':{enabled:true},'bypass':{enabled:true}}});
 const pick=(v)=>({id:v.id,impact:v.impact,nodes:v.nodes.length,where:v.nodes[0].target.join(' '),help:v.help,tags:v.tags,fix:(v.nodes[0].failureSummary||'').replace(/^Fix (any|all) of the following:\s*/,'').split('\n')[0].trim(),helpUrl:v.helpUrl});
 return {violations:r.violations.filter(v=>v.tags.some(t=>/^wcag/.test(t))||['region','bypass','landmark-one-main','page-has-heading-one','heading-order','scrollable-region-focusable'].includes(v.id)).map(pick),
         reviewContrast:(r.incomplete.find(v=>v.id==='color-contrast')||{nodes:[]}).nodes.length,
         reviewWhere:((r.incomplete.find(v=>v.id==='color-contrast')||{nodes:[{target:['']}]}).nodes[0]||{target:['']}).target.join(' ')}}"""

# ── interaction pass: actually press Tab, open menus and dialogs, press Esc ─────────────────────────────────────
# axe reads the page as it is; many of the failures people hit (focus left behind an open popup, a menu button
# that never says it is open, a card you can only click with a mouse) only show up when you operate the page.
PATH_JS = r"""(el) => { const p = []; for (let e = el; e && e.parentElement; e = e.parentElement) p.unshift([e.tagName.toLowerCase(), [...e.parentElement.children].indexOf(e)]); return p; }"""
SEL_JS = r"""(el) => { if (!el || el === document.body || el === document.documentElement) return 'body';
  let s = el.tagName.toLowerCase(); if (el.id) return s + '#' + el.id; if (el.classList.length) s += '.' + [...el.classList].slice(0, 2).join('.');
  const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24); return t ? `${s} "${t}"` : s; }"""

FOCUS_NOW = r"""() => { const el = document.activeElement; if (!el || el === document.body) return null;
  const sel = """ + SEL_JS + r""";
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  const look = (c) => [c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0 ? c.outlineStyle + c.outlineWidth + c.outlineColor : '', c.boxShadow, c.borderColor, c.backgroundColor, c.color, c.textDecorationLine].join('|');
  // the ring may be drawn by a wrapper (:focus-within), so compare three levels up as well
  const chain = []; for (let e = el, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) chain.push(e);
  const lookAll = () => chain.map((e) => look(getComputedStyle(e))).join('#');
  const on = lookAll(); el.setAttribute('data-kumi-f', '1');
  const ringOn = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
  el.blur(); const off = lookAll(); el.focus({ preventScroll: true });
  const hidden = !r.width || !r.height || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0 || r.right < 0 || r.bottom < -window.scrollY || r.left > document.documentElement.scrollWidth;
  return { sel: sel(el), visibleStyle: ringOn || on !== off, hidden, inOverlay: !!el.closest('[data-kumi-ov]') }; }"""

STATIC_KEYS = r"""() => {
  const sel = """ + SEL_JS + r""";
  const out = [];
  const focusable = 'a[href],button,input,select,textarea,summary,label,[tabindex],[role=button],[role=link],[contenteditable=true]';
  // looks clickable (pointer cursor) but the keyboard can never reach it
  const clickOnly = [...document.body.querySelectorAll('div,span,li,img,td,tr,article,section,p,h1,h2,h3,h4')].filter((e) => {
    if (e.closest(focusable) || e.closest('[inert],[aria-hidden="true"]')) return false;
    const cs = getComputedStyle(e); if (cs.cursor !== 'pointer') return false;
    if (e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer' && !e.parentElement.closest(focusable)) return false;   // report the outermost only
    if (e.querySelector(focusable)) return false;   // a card that contains its own link/button is fine
    const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8;
  });
  const path = """ + PATH_JS + r""";
  if (clickOnly.length) out.push({ id: 'click-only', level: 'error', where: sel(clickOnly[0]), a: { n: clickOnly.length }, fx: { els: clickOnly.map((e) => ({ path: path(e), onclick: e.getAttribute('onclick') || '' })) } });
  // struck-through old price: a screen reader reads both prices the same way
  const price = /[$€£¥￥₩]\s?\d|\d\s?(円|元|€|USD|EUR|JPY)/;
  const struck = [...document.body.querySelectorAll('*')].filter((e) => {
    if (e.children.length || !price.test(e.textContent)) return false;
    const strike = e.closest('del,s,strike') || getComputedStyle(e).textDecorationLine.includes('line-through');
    if (!strike) return false;
    const ctx = (e.closest('del,s,strike') || e).parentElement;
    return !/(原价|原價|定価|通常|was|regular|original|before|before price|former|元の価格|セール前)/i.test((ctx && ctx.textContent) + ' ' + (e.getAttribute('aria-label') || ''));
  });
  if (struck.length) out.push({ id: 'struck-price', level: 'warn', where: sel(struck[0]), a: { n: struck.length }, fx: { els: struck.map((e) => path(e.closest('del,s,strike') || e)) } });
  return out; }"""

# large fixed/absolute layers that cover the page, plus anything that says it is a dialog
OVERLAYS = r"""(mark) => { const vw = innerWidth, vh = innerHeight; const out = [];
  for (const e of document.body.querySelectorAll('*')) {
    const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const isDlg = e.matches('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]');
    const big = (cs.position === 'fixed' || cs.position === 'sticky') && (r.width * Math.min(r.height, vh)) / (vw * vh) >= 0.25 && !(r.top <= 1 && r.height < vh * 0.2);
    if (!isDlg && !big) continue;
    if (out.some((o) => o.contains(e))) continue;
    out.push(e);
  }
  if (mark) out.forEach((e, i) => e.setAttribute('data-kumi-ov', String(i)));
  return out.length; }"""

OVERLAY_INFO = r"""() => { const sel = """ + SEL_JS + r""";
  const ovs = [...document.querySelectorAll('[data-kumi-ov]')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width && r.height && cs.display !== 'none' && cs.visibility !== 'hidden'; });
  // prefer the dialog itself over its backdrop wrapper
  const o = ovs.map((e) => e.querySelector('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]') || e)[0]; if (!o) return null;
  const role = o.matches('dialog,[role=dialog],[role=alertdialog]') || o.getAttribute('aria-modal') === 'true';
  const lb = o.getAttribute('aria-labelledby'); const named = !!(o.getAttribute('aria-label') || (lb && document.getElementById(lb) && document.getElementById(lb).textContent.trim()) || o.getAttribute('title'));
  const path = """ + PATH_JS + r""";
  const h = o.querySelector('h1,h2,h3,h4,h5,h6,legend,[role=heading]');
  const close = [...o.querySelectorAll('button,[role=button],a')].find((b) => /^(close|dismiss|cancel|no thanks|×|✕|✖|x|关闭|關閉|取消|閉じる|キャンセル)$/i.test(((b.getAttribute('aria-label') || b.textContent) || '').trim()));
  return { sel: sel(o), role, named, focusInside: o.contains(document.activeElement), visible: true, fx: { dlg: path(o), heading: h ? path(h) : null, close: close ? path(close) : null } }; }"""

OPEN_HINT = re.compile(r"(menu|nav|cart|bag|basket|filter|size|guide|open|more|account|search|setting|share|newsletter|language|☰|≡|⋯|…|メニュー|カート|絞り込み|設定|検索|もっと|共有|菜单|购物车|筛选|设置|搜索|更多|分享)", re.I)
DANGER = re.compile(r"(delete|remove|pay|buy|checkout|order|submit|send|sign ?out|log ?out|confirm|削除|購入|注文|送信|ログアウト|确认|删除|购买|支付|下单|提交|发送|退出)", re.I)
TRIGGERS = r"""() => { const sel = """ + SEL_JS + r""";
  return [...document.querySelectorAll('button,[role=button],[aria-haspopup],[aria-expanded],[aria-controls]')].filter((e) => {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || e.closest('[inert],[aria-hidden="true"],[data-kumi-ov]')) return false;
    if (e.disabled || e.getAttribute('aria-disabled') === 'true') return false;
    if (e.matches('a[href]:not([href^="#"])')) return false;
    if (e.closest('form') && (e.type === 'submit' || !e.getAttribute('type'))) return false;
    return true;
  }).map((e, i) => { e.setAttribute('data-kumi-t', String(i));
    return { i, sel: sel(e), text: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40), aria: e.hasAttribute('aria-haspopup') || e.hasAttribute('aria-expanded') || e.hasAttribute('aria-controls') }; }); }"""

# what appeared after pressing the trigger (dropdowns are small, so compare visible elements, not only overlays)
SNAP = r"""() => { let n = 0; for (const e of document.body.querySelectorAll('*')) { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
  if (r.width && r.height && cs.visibility !== 'hidden' && cs.display !== 'none') { e.setAttribute('data-kumi-seen', '1'); n++; } } return n; }"""
# share of what was visible before that is gone now: a view switch replaces the page, a menu only adds to it
VANISHED = r"""() => { const seen = [...document.querySelectorAll('[data-kumi-seen]')]; if (!seen.length) return 0;
  const gone = seen.filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return !e.isConnected || !r.width || !r.height || cs.display === 'none' || cs.visibility === 'hidden'; }).length;
  return gone / seen.length; }"""
APPEARED = r"""(ti) => { const t = document.querySelector(`[data-kumi-t="${ti}"]`); const tr = t ? t.getBoundingClientRect() : null;
  const ctl = t && t.getAttribute('aria-controls') ? document.getElementById(t.getAttribute('aria-controls')) : null;
  const fresh = [...document.body.querySelectorAll('*:not([data-kumi-seen])')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 20 && r.height > 20 && cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0 && cs.position !== 'fixed' || (r.width > 20 && r.height > 20 && cs.position === 'fixed' && cs.display !== 'none'); });
  const top = fresh.filter((e) => !fresh.some((o) => o !== e && o.contains(e)));
  // a menu opens next to its button (or is the element the button controls); things far away are the page changing by itself
  const near = top.filter((e) => { if (ctl && (ctl === e || ctl.contains(e) || e.contains(ctl))) return true; if (!tr) return false; const r = e.getBoundingClientRect();
    const dx = Math.max(r.left - tr.right, tr.left - r.right, 0), dy = Math.max(r.top - tr.bottom, tr.top - r.bottom, 0); return Math.hypot(dx, dy) < 160; });
  if (window.__kumiWantPath) { const path = """ + PATH_JS + """; const big = near.sort((a, b) => b.getBoundingClientRect().width * b.getBoundingClientRect().height - a.getBoundingClientRect().width * a.getBoundingClientRect().height)[0]; return big ? path(big) : null; }
  return near.length; }"""

HIDE_PRE = r"""() => { document.querySelectorAll('[data-kumi-ov]').forEach((e) => { e.style.setProperty('display', 'none', 'important'); e.removeAttribute('data-kumi-ov'); }); }"""

def interact(open_page):
    """returns findings in the probe format ({id, level, where, a})"""
    out, seen = [], set()
    def add(fid, level, where, a=None, fx=None):
        if (fid, where) in seen: return   # same problem on another popup still counts: it is another place to fix
        seen.add((fid, where)); out.append({"id": fid, "level": level, "where": where, "a": a or {}, **({"fx": fx} if fx else {})})
    pg = open_page()
    out += pg.evaluate(STATIC_KEYS); seen.update((f["id"], f["where"]) for f in out)
    # a popup that opens by itself (newsletter, cookie wall)
    if pg.evaluate(OVERLAYS, True):
        info = pg.evaluate(OVERLAY_INFO)
        if info:
            if not info["role"]: add("dialog-role", "error", info["sel"], fx=info["fx"])
            elif not info["named"]: add("dialog-name", "warn", info["sel"], fx=info["fx"])
            if not info["focusInside"]: add("dialog-focus", "error", info["sel"], fx=info["fx"])
            pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
            if pg.evaluate(OVERLAY_INFO): add("dialog-esc", "warn", info["sel"], fx=info["fx"])
        pg = open_page()   # start clean for the keyboard walk
    def clean(pg):
        # a popup that opened by itself has been reported above; set it aside so the page under it gets tested
        if pg.evaluate(OVERLAYS, True): pg.evaluate(HIDE_PRE)
        return pg
    clean(pg)
    # keyboard walk (transitions off, so a ring that fades in is measured at its end state)
    pg.add_style_tag(content="*,*::before,*::after{transition:none!important}")
    pg.evaluate("() => { document.activeElement && document.activeElement.blur(); window.scrollTo(0, 0); }")
    walk, invisible, hidden = [], [], []
    for _ in range(80):
        pg.keyboard.press("Tab")
        f = pg.evaluate(FOCUS_NOW)
        if not f: 
            if walk: break
            continue
        if walk and f["sel"] == walk[0]["sel"]: break
        if len(walk) >= 3 and all(w["sel"] == f["sel"] for w in walk[-3:]):
            add("key-trap", "error", f["sel"]); break
        walk.append(f)
        if f["hidden"]: hidden.append(f["sel"])
        elif not f["visibleStyle"]: invisible.append(f["sel"])
    if invisible: add("focus-invisible", "warn", invisible[0], {"n": len(invisible)})
    if hidden: add("focus-hidden", "warn", hidden[0], {"n": len(hidden)})
    # open menus / dialogs from their buttons, with the keyboard first
    trig = [t for t in pg.evaluate(TRIGGERS) if not DANGER.search(t["text"]) and (t["aria"] or OPEN_HINT.search(t["text"]) or not re.search(r"\w", t["text"]))][:6]
    for t in trig:
        pg = clean(open_page())
        pg.evaluate(TRIGGERS)
        loc = pg.locator(f'[data-kumi-t="{t["i"]}"]')
        if not loc.count(): continue
        exp0 = loc.get_attribute("aria-expanded")
        tpath = pg.evaluate("(el) => { const p = []; for (let e = el; e && e.parentElement; e = e.parentElement) p.unshift([e.tagName.toLowerCase(), [...e.parentElement.children].indexOf(e)]); return p; }", loc.element_handle())
        u0 = pg.url
        # focus first and let focus tooltips and running animations settle, so only what Enter opens counts
        def settled():
            # watch the area untouched first: live tickers and animations add things by themselves; skip if they never stop
            for _ in range(3):
                pg.evaluate(SNAP); pg.wait_for_timeout(350)
                if not pg.evaluate(APPEARED, t["i"]): return True
            return False
        loc.focus(); pg.wait_for_timeout(300)
        if not settled(): continue
        pg.keyboard.press("Enter"); pg.wait_for_timeout(350)
        by_key = pg.evaluate(APPEARED, t["i"]) > 0
        if not by_key:
            # hover first: tooltips that follow the mouse are not something the click opened
            try:
                loc.hover(timeout=1500); pg.wait_for_timeout(300)
                if not settled(): continue
                loc.click(timeout=1500, no_wait_after=True); pg.wait_for_timeout(350)
            except Exception: continue
            if pg.evaluate(APPEARED, t["i"]) == 0: continue
            add("mouse-only", "error", t["sel"], fx={"btn": tpath})
        if pg.url.split("#")[0] != u0.split("#")[0]: continue   # it navigated away: not a menu
        if pg.evaluate(VANISHED) > 0.2: continue                 # it swapped the view (tabs, app navigation): not a menu
        modal = pg.evaluate(OVERLAYS, True) and pg.evaluate(OVERLAY_INFO)
        if modal:
            if not modal["role"]: add("dialog-role", "error", modal["sel"], fx=modal["fx"])
            elif not modal["named"]: add("dialog-name", "warn", modal["sel"], fx=modal["fx"])
            if not modal["focusInside"]: add("dialog-focus", "error", modal["sel"], fx=modal["fx"])
            else:
                for _ in range(12):
                    pg.keyboard.press("Tab")
                    f = pg.evaluate(FOCUS_NOW)
                    if f and not f["inOverlay"]: add("dialog-leak", "error", modal["sel"], fx=modal["fx"]); break
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            if pg.evaluate(OVERLAY_INFO): add("dialog-esc", "warn", modal["sel"], fx=modal["fx"])
            elif pg.evaluate("() => !!document.activeElement && document.activeElement.getAttribute('data-kumi-t')") != str(t["i"]): add("dialog-return", "warn", modal["sel"], fx=modal["fx"])
        else:
            exp1 = loc.get_attribute("aria-expanded")
            if exp1 != "true" or exp0 == exp1:
                pg.evaluate("() => { window.__kumiWantPath = true; }"); tgt = pg.evaluate(APPEARED, t["i"]); pg.evaluate("() => { window.__kumiWantPath = false; }")
                add("no-expanded", "warn", t["sel"], {"text": t["text"]}, fx={"btn": tpath, "tgt": tgt})
    return out

def fmt(lang, fid, args):
    what, fix = MSG[lang].get(fid, MSG["en"].get(fid, (fid, "")))
    try: return what.format(**args), fix.format(**args)
    except (KeyError, IndexError): return what, fix

SANDBOX_URL = "https://upload.kumi.invalid/page.html"
# an uploaded page may run scripts: no fetch / XHR / WebSocket / workers / frames, and every resource it pulls in
# (images, CSS, fonts) must come from the public internet; nothing on this machine or its network is reachable
SANDBOX_CSP = "default-src 'none'; img-src https: data: blob:; style-src https: 'unsafe-inline'; font-src https: data:; script-src 'unsafe-inline' https:; media-src https: data:; connect-src 'none'; frame-src 'none'; worker-src 'none'; form-action 'none'"

def sandbox_route(content):
    def handle(route):
        u = route.request.url
        if u.split("#")[0] == SANDBOX_URL: route.fulfill(status=200, body=content, headers={"content-type": "text/html; charset=utf-8", "content-security-policy": SANDBOX_CSP})
        elif _public(u): route.continue_()
        else: route.abort()
    return handle

def collect(target, L="zh", width=1440, no_mobile=False, no_interact=False, shot=None, sandbox=False):
    """run every check on one page and return the report dict (findings keep their "fx" fix hints)"""
    url = target if "://" in target else "file://" + os.path.abspath(target)
    scheme = url.split("://", 1)[0].lower()
    # web pages and local files only; KUMI_URLCHECK_PUBLIC_ONLY=1 (set this whenever the checker is reachable by
    # other people) also refuses local files and every request to a private, loopback or link-local address,
    # including redirects and sub-resources
    public_only = os.environ.get("KUMI_URLCHECK_PUBLIC_ONLY") == "1"
    if sandbox and scheme != "file": sys.exit("--sandbox 只用于上传的本机文件")
    if scheme not in ("http", "https", "file") or (public_only and scheme == "file"):
        sys.exit(f"只检查 http(s) 网页{'' if public_only else '或本机 HTML 文件'}：{url}")
    year = datetime.date.today().year
    with sync_playwright() as p:
        b = p.chromium.launch()
        def open_page(w, h, mobile=False):
            pg = b.new_page(viewport={"width": w, "height": h}, is_mobile=mobile, has_touch=mobile)
            if public_only:
                pg.route("**/*", lambda route: route.abort() if not _public(route.request.url) else route.continue_())
            elif sandbox:
                pg.route("**/*", sandbox_route(open(target, encoding="utf-8", errors="replace").read()))
            pg.goto(SANDBOX_URL if sandbox else url, wait_until="load"); pg.wait_for_timeout(1500)
            return pg
        if public_only and not _public(url): sys.exit(f"拒绝检查内网或本机地址：{url}")
        pg = open_page(width, 900)
        pg.add_script_tag(path=AXE)
        axr = pg.evaluate(AXE_RUN)
        probe = pg.evaluate(PROBE, year)
        typ = pg.evaluate(TYPE)
        if shot: pg.screenshot(path=shot, full_page=True, type="jpeg", quality=60)
        mob = [] if no_mobile else open_page(390, 844, True).evaluate(MOBILE)
        if not no_mobile:
            tab = open_page(820, 1180).evaluate("""() => { const W = document.documentElement.clientWidth; if (document.documentElement.scrollWidth <= W + 2) return [];
              const w = [...document.body.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > W + 2 && getComputedStyle(e).position !== 'fixed').sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
              const s = w ? w.tagName.toLowerCase() + (w.id ? '#' + w.id : w.classList.length ? '.' + [...w.classList].slice(0, 2).join('.') : '') : 'body';
              return [{ id: 'h-overflow-tablet', level: 'error', where: s, a: { w: document.documentElement.scrollWidth, vw: W } }]; }""")
            mob += [f for f in tab if not any(m["id"] == "h-overflow" for m in mob)]
        keys = [] if no_interact else interact(lambda: open_page(width, 900))
        b.close()

    ax = []
    for v in axr["violations"]:
        scs = sorted({re.sub(r"^wcag(\d)(\d)(\d+)$", r"\1.\2.\3", t) for t in v["tags"] if re.match(r"^wcag\d{3,4}$", t)})
        lvl = "AA" if "wcag2aa" in v["tags"] or "wcag21aa" in v["tags"] or "wcag22aa" in v["tags"] else ("A" if any(t in v["tags"] for t in ("wcag2a", "wcag21a")) else "")
        v["name"] = AXE_NAME.get(L, {}).get(v["id"], v["help"])
        v["fixText"] = AXE_FIX.get(L, {}).get(v["id"], v["fix"])
        v["standards"] = standards(scs, lvl)
        ax.append(v)
    findings = []
    def push(f, group):
        what, fix = fmt(L, f["id"], f.get("a", {}))
        findings.append({"id": f["id"], "group": group, "level": f["level"], "where": f.get("where", "page"), "what": what, "fix": fix, "standards": standards(OWN_SC.get(f["id"], [])), **({"fx": f["fx"]} if f.get("fx") else {})})
    for f in probe: push(f, "look" if f["id"] in ("gradient-hero", "gradient-text", "glow", "glass-card", "pill-eyebrow", "icon-card-row", "purple", "all-centered", "default-font") else "page")
    for f in typ["findings"]: push(f, "type")
    for f in mob: push(f, "mobile")
    for f in keys: push(f, "a11y")
    if axr["reviewContrast"]: push({"id": "contrast-review", "level": "warn", "where": axr["reviewWhere"], "a": {"n": axr["reviewContrast"]}}, "a11y")

    a11y_nodes = sum(v["nodes"] for v in ax)
    errs = sum(1 for f in findings if f["level"] == "error")
    score = max(0, 100 - min(50, a11y_nodes * 4) - min(40, errs * 8) - min(30, sum(1 for f in findings if f["level"] == "warn") * 3))
    rep = {"url": url, "lang": L, "score": score, "a11y": ax, "findings": findings, "type": {k: typ[k] for k in ("sizes", "body", "textColors", "maxLine")}, "mobileChecked": not no_mobile, "interactChecked": not no_interact}
    return rep

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("target"); ap.add_argument("--json"); ap.add_argument("--shot"); ap.add_argument("--width", type=int, default=1440)
    ap.add_argument("--lang", choices=["zh", "en", "ja"], default="zh"); ap.add_argument("--no-mobile", action="store_true"); ap.add_argument("--no-interact", action="store_true"); ap.add_argument("--sandbox", action="store_true")
    a = ap.parse_args()
    L = a.lang
    rep = collect(a.target, L, a.width, a.no_mobile, a.no_interact, a.shot, a.sandbox)
    url, score, ax, findings = rep["url"], rep["score"], rep["a11y"], rep["findings"]
    a11y_nodes = sum(v["nodes"] for v in ax)
    if a.json: json.dump(rep, open(a.json, "w"), ensure_ascii=False, indent=1)
    print(f"\n{url}\nscore {score}/100 · a11y {len(ax)} / {a11y_nodes} · findings {len(findings)}\n")
    for v in ax: print(f"  ✗ {v['name']} × {v['nodes']}   {v['where']}")
    for f in findings: print(f"  {'✗' if f['level'] == 'error' else '!' if f['level'] == 'warn' else '·'} {f['what']}   {f['where']}")

if __name__ == "__main__":
    main()
