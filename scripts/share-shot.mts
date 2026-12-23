/**
 * The picture a link to KumiUI shows when it is shared (og:image): the top of the real home page, in English,
 * 1200 × 630, taken from the built app. Retake it when the home page's first screen changes:
 *   npm run build && (cd dist && python3 -m http.server 4173 &) && npx tsx scripts/share-shot.mts
 */
import { chromium } from "playwright-core";
import { findChrome } from "../src/check/page/node";
const base = process.argv[2] ?? "http://localhost:4173";
const b = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const page = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, locale: "en-US", reducedMotion: "reduce" });
await page.goto(base + "/?lang=en", { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(800);
await page.screenshot({ path: "public/share.png", type: "png" });
await b.close();
console.log("public/share.png");
