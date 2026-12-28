/**
 * Regression pages from the independent audit (examples/audit): good, ordinary professional patterns that used to
 * get false alarms, and pages the automatic fixer used to break. Every assertion is one problem that must not return.
 */
import { mkdtempSync, readFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkPage, fixFile, launch } from "../../src/check/page/node";
import { fromRendered, toFixPrompt } from "../../src/check/report";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const browser = await launch();
const ids = async (f: string) => { const r = await checkPage(`examples/audit/${f}.html`, { browser, lang: "en" }); return { ids: r.findings.map((x: any) => x.id), r }; };
const none = async (f: string, bad: string[], why: string) => { const { ids: got } = await ids(f); const hit = got.filter((x) => bad.includes(x)); ok(!hit.length, `${f}: ${why}${hit.length ? " — got " + hit.join(", ") : ""}`); };
try {
  await none("10-docs", ["dialog-role", "dialog-focus", "dialog-esc"], "a sticky docs sidebar is not a popup");
  await none("11-pdp-sticky", ["dialog-role", "dialog-focus", "dialog-esc"], "a sticky product gallery is not a popup");
  await none("19-cookie-banner", ["dialog-role", "dialog-focus", "dialog-esc"], "a non-modal cookie bar is not a popup");
  await none("20-checkbox-filters", ["key-trap"], "look-alike checkboxes are not a keyboard trap");
  await none("42-add-to-basket-says-so", ["no-expanded"], "a button that does something and says so in a status message is not a menu button");
  ok((await ids("43-menu-never-says-open")).ids.includes("no-expanded"), "43-menu-never-says-open: a button that opens a list of links without aria-expanded is still reported");
  { const biz = ["biz-hours-unreadable", "biz-no-address", "biz-phone-not-link", "biz-menu-no-price"];
    await none("44-drawing-of-a-shop", biz, "a picture of a shop's page on somebody else's site does not make that site the shop");
    await none("46-shop-shows-its-own-page", ["biz-hours-unreadable", "biz-no-hours"], "hours the shop writes are still read when a drawing on the page repeats them");
    ok((await ids("45-shop-says-too-little")).ids.some((x: string) => biz.includes(x)), "45-shop-says-too-little: the same words as the page's own are still reported"); }
  await none("40-styled-radios", ["focus-hidden", "focus-invisible"], "an invisible radio inside a label that shows the focus is not a hidden focus stop");
  ok((await ids("41-styled-radios-no-focus")).ids.some((x) => x === "focus-hidden" || x === "focus-invisible"), "41-styled-radios-no-focus: the same radios with nothing shown on focus are still reported");
  await none("27-placeholder-examples", ["key-trap"], "a card form without classes is not a keyboard trap");
  await none("01-sronly-icons", ["text-clipped", "edge-tight"], "visually-hidden labels are not cut off");
  await none("02-bilingual", ["lang-mismatch"], "a section with its own lang is fine");
  await none("04-norwegian", ["lang-mismatch"], "Norwegian is not mistaken for Swedish");
  await none("05-catalan", ["lang-mismatch"], "Catalan is not mistaken for Spanish");
  await none("06-pricing", ["struck-price", "pill-eyebrow"], "old price with hidden “now”, a card badge");
  await none("07-legal-footer", ["body-too-small", "tiny-text"], "small print in the footer is not body text");
  await none("13-orders-invoice", ["color-only", "total-mismatch"], "dot next to its word; invoice with subtotal, discount and tax");
  await none("15-svg-logo-illus", ["chart-text"], "a logo in a named link is not a chart");
  await none("16-saas-footer-address", ["biz-no-hours", "biz-menu-no-price", "biz-phone-not-link", "biz-no-structured"], "a SaaS page with an office address is not a shop");
  await none("21-short-lines", ["long-lines"], "one-line captions are not long lines");
  await none("28-jp-b2b", ["jp-tax-excluded"], "wholesale prices for businesses are not consumer prices");
  await none("36-photo-hero-scrim", ["gradient-hero"], "a scrim over a photo is not decoration");
  await none("38-pictures-in-fixed-frames", ["img-dimensions"], "a picture that fills a frame with a fixed ratio or height cannot make the page jump");
  ok((await ids("39-picture-without-a-size")).ids.includes("img-dimensions"), "39-picture-without-a-size: a picture left to its own size is still reported");
  await none("37-jp-clinic-ba", ["jp-med-before-after"], "before/after with cost, risks and treatment details is allowed");
  const rose = (await ids("14-rose-brand-form")).r.findings.find((x: any) => x.id === "error-color-only");
  ok(!rose || rose.level === "note", "a rose brand border is at most a note");
  await none("33-agency-schema", ["biz-no-hours", "biz-hours-unreadable", "biz-no-closed-day"], "an agency with ProfessionalService schema and “24 hours” in its copy is not asked for opening hours");
  await none("34-decor-layers", ["dialog-role", "dialog-focus", "dialog-esc"], "a preloader, a click-through gradient layer and a background picture are not popups");
  await none("32-learn-more-cards", ["vague-link"], "“Learn more” under a card heading is clear from context");
  { const { r } = await ids("23-purple-brand"); const rep = fromRendered(r, "p"); const p = toFixPrompt(rep);
    ok(!/purple|indigo|gradient/i.test(p), "the fix request leaves style notes out");
    ok(!rep.findings.some((f) => /WCAG/.test((f.standards ?? []).join(" ")) && /contrast could not be measured/i.test(f.what)), "unmeasured contrast is not listed as a WCAG failure"); }
  ok((await ids("18-motion")).ids.includes("motion"), "an endless marquee is found even with an unrelated reduced-motion rule");
  const yr = (await ids("25-en-nolang-switcher")).r.findings.find((x: any) => x.id === "stale-year");
  ok(!yr || /2023/.test(yr.what), `the copyright year comes from the footer, not a photo credit (${yr?.what ?? "none"})`);

  // the fixer
  const dir = mkdtempSync(join(tmpdir(), "kumi-audit-"));
  const fix = async (f: string) => { const src = join(dir, `${f}.html`); copyFileSync(`examples/audit/${f}.html`, src); const r = await fixFile(src, { lang: "en" }); return { r, html: readFileSync(r.out, "utf8"), src }; };
  ok(!/aria-modal|data-kumi-dialog/.test((await fix("10-docs")).html), "--fix: no modal trap on a docs sidebar");
  ok(!/aria-modal|data-kumi-dialog/.test((await fix("11-pdp-sticky")).html), "--fix: no modal trap on a product gallery");
  ok(!/aria-modal|data-kumi-dialog/.test((await fix("19-cookie-banner")).html), "--fix: no modal trap on a cookie bar");
  const es = (await fix("24-es-nolang")).html;
  ok(!/<html[^>]*lang="(en|zh-CN|ja)"/.test(es), "--fix: a Spanish page does not get lang=\"en\"");
  const sw = await fix("25-en-nolang-switcher");
  ok(!/lang="zh-CN"|lang="ja"/.test(sw.html.slice(0, 200)), "--fix: a language menu does not decide the page language");
  ok(/Copyright 2019 Jane Roe/.test(sw.html) && /Photo © 2019/.test(sw.html), "--fix: licence comments and photo credits keep their year");
  const ph = (await fix("27-placeholder-examples")).html;
  ok(!/aria-label="(MM\/YY|\d[\d ]*|e\.g\.[^"]*)"/.test(ph), "--fix: example placeholders are not turned into labels");
  const chips = (await fix("26-stepper-chips")).html;
  ok(!/aria-label="(Close|Add|Decrease)"/.test(chips), "--fix: × on a chip and +/− on a stepper are left for a person");
  ok(!/<h2[^>]*role=/.test((await fix("29-js-card-heading")).html), "--fix: no role on a heading");
  const img = (await fix("30-img-fix")).html;
  ok(!/img\{height:auto\}/.test(img), "--fix: no global img height rule");
  const ring = (await fix("31-focus-white")).html;
  ok(!/currentColor/.test(ring) && /#1a1a1a/.test(ring), "--fix: a two-colour focus ring, not currentColor");
  const twice = await fixFile(sw.r.out, { lang: "en" }).catch(() => null);
  const again = twice ? readFileSync(twice.out, "utf8") : sw.html;
  ok((again.match(/id="kumi-fix"/g) ?? []).length <= 2, "--fix twice: one style and one script block, not duplicates");
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ audit");
