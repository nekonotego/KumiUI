/**
 * KumiUI's own pages, put through KumiUI's own page check: what we tell other people to fix must not be on our site.
 * Needs the built app on :4173 (`npm run build && (cd dist && python3 -m http.server 4173 &)`); `npm run test:all` has it.
 *
 * Held on every page a visitor lands on (front door, pricing, check, my pages, components), on desktop and phone:
 * - nothing the check calls "must fix" or "should fix"
 * - the page head a link preview and a search engine read: a description, a share picture, a site icon, a title of its own
 * - every control shows something when pressed (dead-press), no text box makes a phone zoom (input-zoom), no picture
 *   can make the page jump (img-dimensions)
 * Left as notes, on purpose: the front door shows several shops in several looks, so it has more corner radii and type
 * sizes than one site would (incoherent, many-sizes), and the example shops' addresses make it read like a shop page
 * without map data (biz-no-structured).
 */
import { readFileSync } from "node:fs";
import { checkPage, launch } from "../../src/check/page/node";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const base = process.argv[2] ?? "http://localhost:4173";
const NEVER = ["launch-no-description", "launch-no-share-image", "launch-no-favicon", "launch-default-title", "launch-broken-img", "launch-placeholder-contact", "dead-press", "input-zoom", "img-dimensions"];
const browser = await launch();
try {
  for (const [name, q] of [["front door", ""], ["pricing", "&view=pricing"], ["check a page", "&view=gate"], ["my pages", "&view=projects"], ["components", "&view=gallery"]] as const) {
    const r = await checkPage(`${base}/?lang=en${q}`, { browser, lang: "en" });
    const got = r.findings.map((f: any) => f.id as string), serious = r.findings.filter((f: any) => f.level !== "note").map((f: any) => f.id as string);
    ok(!serious.length, `${name}: nothing to fix by our own check${serious.length ? " — got " + serious.join(", ") : ""}`);
    const hit = got.filter((x) => NEVER.includes(x));
    ok(!hit.length, `${name}: head complete, every press answered, no zooming text box, no jumping picture${hit.length ? " — got " + hit.join(", ") : ""}`);
  }
  // the hint inside an empty box is text to read: 4.5:1 against the box it sits in (an outside detector found the
  // browser's default grey at 3.3:1 on five of our boxes; our own check does not look at placeholders)
  for (const [name, q] of [["front door", ""], ["check a page", "&view=gate"], ["my pages", "&view=projects"], ["components", "&view=gallery"]] as const) {
    const pg = await browser.newPage(); await pg.goto(`${base}/?lang=en${q}`, { waitUntil: "networkidle" });
    // colours are painted on a canvas and read back: the browser's default hint is half-transparent and may be given in any colour notation
    const pale = (await pg.evaluate(`(() => { const cv = document.createElement("canvas"); cv.width = cv.height = 1; const g = cv.getContext("2d", { willReadFrequently: true });
      const lum = (d) => { const [r, gr, b] = [d[0], d[1], d[2]].map((v) => { v = v / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * gr + 0.0722 * b; };
      const paint = (...cs) => { g.fillStyle = "#fff"; g.fillRect(0, 0, 1, 1); for (const c of cs) { g.fillStyle = c; g.fillRect(0, 0, 1, 1); } return lum(g.getImageData(0, 0, 1, 1).data); };
      const out = []; for (const el of document.querySelectorAll("input[placeholder], textarea[placeholder]")) { if (!el.getClientRects().length) continue;
        const under = []; for (let x = el; x; x = x.parentElement) under.unshift(getComputedStyle(x).backgroundColor);
        const z = paint(...under), a = paint(...under, getComputedStyle(el, "::placeholder").color), ratio = (Math.max(a, z) + 0.05) / (Math.min(a, z) + 0.05);
        if (ratio < 4.5) out.push(el.getAttribute("placeholder").slice(0, 30) + " " + ratio.toFixed(2)); } return out; })()`)) as string[];
    const n = await pg.locator("input[placeholder], textarea[placeholder]").count(); await pg.close();
    ok(!pale.length, `${name}: every hint inside a box reads at 4.5:1 (${n} boxes)${pale.length ? " — " + pale.join("; ") : ""}`);
  }
  // the opened list of a dropdown is the system's: white on Windows. A list that leaves its ground to the system had our
  // light words on it, and no screenshot taken here shows that, so what is held is that both colours are said
  { const pg = await browser.newPage(); let n = 0; const bare: string[] = [];
    for (const v of ["gate", "taste"]) { await pg.goto(`${base}/?lang=en&view=${v}`, { waitUntil: "networkidle" });
      const all = await pg.locator("select option").evaluateAll((os) => os.map((o) => getComputedStyle(o).backgroundColor)); n += all.length; bare.push(...all.filter((c) => /, 0\)$|transparent/.test(c))); }
    await pg.close(); ok(n > 20 && !bare.length, `every choice in a dropdown has a ground of its own (${n}, ${bare.length} without)`); }
  // the page before any script runs: what a link preview, a crawler without script and a reader without script get
  const html = readFileSync("dist/index.html", "utf8");
  const meta = (k: string) => (html.match(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`)) ?? [])[1] ?? "";
  ok(meta("description").length >= 80 && meta("og:title").length > 10 && /share\.png$/.test(meta("og:image")) && !html.includes("__KUMI_ORIGIN__"), "without script: a description, a share title and a share picture with its address filled in");
  ok(/<noscript>[\s\S]*<h1>[\s\S]*<a href="https:\/\/github\.com\/nekonotego\/KumiUI"/.test(html), "without script: the page says what KumiUI is instead of staying blank");
  const pic = readFileSync("dist/share.png");
  ok(pic.readUInt32BE(16) === 1200 && pic.readUInt32BE(20) === 630, `the share picture is 1200 × 630 (${pic.readUInt32BE(16)} × ${pic.readUInt32BE(20)})`);
  // files that programs ask for by name: a crawler's robots.txt, an agent's llms.txt (the app's page is the wrong answer)
  const robots = readFileSync("dist/robots.txt", "utf8"), llms = readFileSync("dist/llms.txt", "utf8");
  ok(/^User-agent: \*/m.test(robots) && !/<html/i.test(robots) && /^Disallow: \/api\/$/m.test(robots), "robots.txt is a robots file and keeps crawlers out of /api/");
  ok(/^# KumiUI/.test(llms) && llms.includes("/api/v1/mcp") && !/<html/i.test(llms), "llms.txt says what KumiUI is and where an agent connects");
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ own");
