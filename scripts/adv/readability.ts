import type { Page } from "playwright-core";

/** each run of text in the site: where it is, its colour and whether it counts as large */
const TEXT_RUNS = String.raw`(() => { const runs = []; const site = document.querySelector(".k-site");
  const w = document.createTreeWalker(site, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent.trim(); if (!t) continue; const el = n.parentElement;
    if (!el || el.closest("[aria-hidden=true], .k-site-ground, .k-sr, [hidden]")) continue;
    const c = getComputedStyle(el); if (c.visibility !== "visible" || +c.opacity === 0) continue;
    let clipped = false; for (let a = el; a && a !== site; a = a.parentElement) { const r = a.getBoundingClientRect(); if (r.width <= 1 || r.height <= 1 || getComputedStyle(a).clipPath.startsWith("inset(50%")) { clipped = true; break; } }
    if (clipped) continue; // text kept for screen readers only
    const range = document.createRange(); range.selectNodeContents(n);
    for (const r of range.getClientRects()) { if (r.width < 4 || r.height < 6) continue;
      const size = parseFloat(c.fontSize), weight = +c.fontWeight || 400;
      runs.push({ x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, color: c.color, large: size >= 24 || (size >= 18.66 && weight >= 700), text: t.slice(0, 24) }); } }
  return runs; })()`;

/** every line of text in the site against the real pixels behind it; the page is left as it was */
export async function readability(p: Page): Promise<string[]> {
  await p.evaluate("scrollTo(0, 0)");
  // entrances still moving would put the words somewhere else by the time of the photograph
  await p.evaluate(`document.getAnimations().forEach((a) => { const t = a.effect && a.effect.getComputedTiming(); if (t && Number.isFinite(t.endTime)) a.finish(); })`);
  await p.evaluate(`[...document.querySelectorAll('.k-site *')].forEach((e) => { const c = getComputedStyle(e); if (c.backgroundClip === 'text' || c.webkitBackgroundClip === 'text') e.setAttribute('data-k-clip-text', ''); })`);
  const runs = await p.evaluate(TEXT_RUNS);
  const hide = await p.addStyleTag({ content: ".k-site *, .k-site *::before, .k-site *::after { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; -webkit-text-stroke: 0 !important; text-decoration-color: transparent !important; transition: none !important; caret-color: transparent !important; } .k-site [data-k-clip-text] { background-image: none !important; }" }); // a name painted through its letters is measured by its solid colour, the one that stays without background-clip
  await p.evaluate("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))");
  const shot = (await p.screenshot({ fullPage: true, animations: "disabled" })).toString("base64");
  await hide.evaluate((e) => (e as Element).remove());
  return (await p.evaluate(`(async ([png, runs]) => {
    const img = new Image(); img.src = "data:image/png;base64," + png; await img.decode();
    const cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height; const cx = cv.getContext("2d", { willReadFrequently: true }); cx.drawImage(img, 0, 0);
    const one = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    const parse = (s) => { one.clearRect(0, 0, 1, 1); one.fillStyle = "#000"; one.fillStyle = s; one.fillRect(0, 0, 1, 1); const d = one.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
    const ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const lum = (r, g, b) => 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    const out = [];
    for (const run of runs) {
      const x0 = Math.max(0, Math.floor(run.x)), y0 = Math.max(0, Math.floor(run.y)), w = Math.min(cv.width - x0, Math.ceil(run.w)), h = Math.min(cv.height - y0, Math.ceil(run.h));
      if (w < 2 || h < 2) continue;
      const d = cx.getImageData(x0, y0, w, h).data; const t = parse(run.color); const ratios = [];
      for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4;
        const r = t[0] * t[3] + d[i] * (1 - t[3]), g = t[1] * t[3] + d[i + 1] * (1 - t[3]), bl = t[2] * t[3] + d[i + 2] * (1 - t[3]);
        const a = lum(r, g, bl), z = lum(d[i], d[i + 1], d[i + 2]); ratios.push((Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05)); }
      ratios.sort((p, q) => p - q); const worst = ratios[Math.floor(ratios.length * 0.1)] ?? 21;
      const need = run.large ? 3 : 4.5;
      if (worst < need) out.push("text reads at " + worst.toFixed(2) + ":1 over what is behind it (needs " + need + "): " + run.text);
    }
    return [...new Set(out)]; })([${JSON.stringify(shot)}, ${JSON.stringify(runs)}])`)) as string[];
}

