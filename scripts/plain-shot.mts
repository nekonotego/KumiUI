/**
 * The page many AI tools give, drawn as a picture for the home page's first screen (public/shots/plain.<lang>.webp and
 * plain-phone.<lang>.webp): purple gradient, everything centred, three equal cards with an emoji each. It holds the
 * same café and the same words as the pages it is set beside, names no product, and is a picture because these are the
 * habits our own rules forbid in our pages. Retake it when the café's words change: npx tsx scripts/plain-shot.mts
 */
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { findChrome } from "../src/check/page/node";
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
for (const lang of ["zh", "en", "ja", "es"]) {
  const words = lang === "zh" ? {} : Object.assign({}, ...["engine", "views"].map((n) => JSON.parse(readFileSync(`src/i18n/ui/${n}.${lang}.json`, "utf8")))) as Record<string, string>;
  const t = (s: string) => { const w = lang === "zh" ? s : words[s]; if (!w) throw new Error(`${lang}: no words for ${s}`); return w; };
  const cards = [["☕", t("手冲 今日豆子"), "¥650"], ["🥐", t("肉桂卷"), "¥420"], ["📍", t("地址"), t("东京都世田谷区三轩茶屋 2-14-3")]];
  for (const [name, width, height] of [["plain", 1180, 920], ["plain-phone", 480, 560]] as const) {
    const phone = width < 600, p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: phone ? 1.6 : 1.2 });
    await p.setContent(`<html lang="${lang}"><style>*{box-sizing:border-box;margin:0}body{font-family:Inter,"Noto Sans CJK ${lang === "ja" ? "JP" : "SC"}",sans-serif;background:#fff;color:#111827;height:${height}px;overflow:hidden}
      nav{position:absolute;inset:0 0 auto;display:flex;justify-content:space-between;align-items:center;padding:${phone ? "16px 20px" : "22px 48px"};color:#fff;font-weight:600;font-size:${phone ? 17 : 20}px}
      nav i{font-style:normal;background:rgba(255,255,255,.2);padding:9px 18px;border-radius:99px;font-size:15px}
      header{height:${phone ? 350 : 540}px;padding-top:${phone ? 96 : 150}px;text-align:center;color:#fff;background:linear-gradient(135deg,#6366f1,#8b5cf6 50%,#d946ef)}
      h1{font-size:${phone ? 42 : 76}px;font-weight:800;letter-spacing:-.02em}p{font-size:${phone ? 16 : 23}px;opacity:.92;margin:14px auto 28px;max-width:${phone ? 380 : 760}px;line-height:1.5}
      a{display:inline-block;padding:${phone ? "12px 20px" : "16px 32px"};border-radius:12px;font-weight:600;font-size:${phone ? 15 : 18}px;margin:0 5px;background:#fff;color:#6d28d9}a+a{background:rgba(255,255,255,.18);color:#fff}
      main{display:grid;grid-template-columns:repeat(3,1fr);gap:${phone ? 10 : 28}px;padding:${phone ? "28px 16px" : "64px 48px"}}
      div{border-radius:18px;padding:${phone ? "16px 10px" : "34px 28px"};text-align:center;background:#fff;box-shadow:0 12px 32px rgba(99,102,241,.16)}
      b{display:block;font-size:${phone ? 14 : 22}px;margin:${phone ? 8 : 16}px 0 6px}em{font-style:normal;font-size:${phone ? 26 : 44}px}small{font-size:${phone ? 12 : 17}px;color:#6b7280;line-height:1.45;display:block}</style>
      <nav><span>${t("青叶咖啡")}</span><i>${t("怎么来")}</i></nav><header><h1>${t("青叶咖啡")}</h1><p>${t("三轩茶屋的自家烘焙咖啡店，每天现烤。")}</p><a>${t("怎么来")}</a><a>03-1234-5678</a></header>
      <main>${cards.map(([e, h, s]) => `<div><em>${e}</em><b>${h}</b><small>${s}</small></div>`).join("")}</main></html>`);
    // Chrome writes webp itself through a canvas: no picture library needed
    const png = (await p.screenshot({ type: "png" })).toString("base64");
    const webp = await p.evaluate(async (d) => { const im = new Image(); im.src = `data:image/png;base64,${d}`; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; c.getContext("2d")!.drawImage(im, 0, 0); return c.toDataURL("image/webp", 0.82).split(",")[1]; }, png);
    (await import("node:fs")).writeFileSync(`public/shots/${name}.${lang}.webp`, Buffer.from(webp, "base64")); await p.close();
  }
}
await b.close();
