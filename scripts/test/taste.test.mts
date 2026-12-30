// The taste rules taken from the published "UI 不好看就是 Bug" rules, the SlopScan report and the Vercel web interface
// guidelines: a box inside a box, the same heading three times or the same quote twice, inputs under 16px on phones,
// and report-speak. A page built to break each one must be caught; the correctly built pages must not be.
// Needs Chrome (npx playwright-core install chromium, or KUMI_CHROME).
import { checkPage, fixFile, launch } from "../../src/check/page/node";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const NEW = ["side-stripe", "button-explained", "all-badged", "many-primary", "nested-cards", "repeat-text", "input-zoom", "jargon-copy", "incoherent", "dead-press"];
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const browser = await launch();
const ids = async (f: string) => (await checkPage(f, { browser, lang: "en" } as any)).findings.map((x: any) => x.id as string);

const bad = await ids("examples/check/taste-rules.html");
for (const id of NEW.filter((x) => x !== "incoherent" && x !== "dead-press")) ok(bad.includes(id), `taste-rules.html: ${id} is found`);
ok((await ids("examples/check/incoherent.html")).includes("incoherent"), "incoherent.html: corners, shadows, sizes and accents that keep changing are found");
ok((await ids("examples/check/dead-press.html")).includes("dead-press"), "dead-press.html: buttons that show nothing while pressed are found");
for (const page of ["examples/business/cafe-good.html", "examples/business/clinic-good.html", "examples/personas/p12-good-store.html"]) {
  const got = (await ids(page)).filter((x) => NEW.includes(x));
  ok(got.length === 0, `${page}: none of these on a correctly built page${got.length ? ` (got ${got.join(", ")})` : ""}`);
}
// one main button on a screen: what is one too many, and what only looks like it
{ const B = (t: string, css = "background:#1d4ed8;color:#fff", attr = "") => `<a href="/${t.length}${t.charCodeAt(0)}" ${attr} class="b" style="${css}">${t}</a>`, LINE = "border:1px solid #1d4ed8;color:#1d4ed8";
  const card = (h: string, t: string) => `<div class="c"><h3>${h}</h3><p>What is in it.</p>${B(t)}</div>`;
  const cases: [string, boolean, string][] = [
    ["two filled buttons beside each other", true, B("Buy now") + B("Book a call")],
    ["\"online\" is not the LINE sign-in", true, B("Buy online") + B("Book online")],
    ["two yellow ones on white", true, B("Buy now", "background:#ffd23f;color:#111") + B("Book a call", "background:#ffd23f;color:#111")],
    ["three different ones on one screen", true, `<div>${B("Buy now")}</div><p>Text between.</p><div style="margin-top:80px">${B("Book a call")}</div><p>Text between.</p><div style="margin-top:80px">${B("Join the list")}</div>`],
    ["filled beside outlined", false, B("Buy now") + B("Book a call", LINE)],
    ["filled beside pale", false, B("Buy now") + B("Book a call", "background:#eef2ff;color:#1d4ed8")],
    ["the same action in the bar, the first screen and below", false, [1, 2, 3].map(() => `<div style="margin:40px 0">${B("Buy now")}</div>`).join("")],
    ["one button per plan", false, `<div class="row">${card("Small", "Choose small")}${card("Team", "Choose team")}${card("Company", "Talk to us")}</div>`],
    ["one button per row of a table", false, `<table>${["Pay", "Retry", "Send again"].map((t) => `<tr><td>Order</td><td>${B(t)}</td></tr>`).join("")}</table>`],
    ["chosen options", false, ["Small", "Middle"].map((t) => `<button aria-pressed="true" class="b" style="background:#1d4ed8;color:#fff">${t}</button>`).join("")],
    ["yes and no to cookies", false, `<div><p>We use cookies to count visits.</p>${B("Accept")}${B("Decline")}</div>`],
    ["sign in with one or the other", false, B("Continue with Google", "background:#111;color:#fff") + B("Continue with Apple", "background:#111;color:#fff")],
    ["two far apart on a long page", false, `${B("Buy now")}<div style="height:1600px"></div>${B("Book a call")}`],
    ["filled on a dark page, one light and one outlined", false, `<div style="background:#111;padding:24px">${B("Buy now", "background:#fff;color:#111")}${B("Book a call", "border:1px solid #fff;color:#fff")}</div>`],
  ];
  const at = mkdtempSync(join(tmpdir(), "kumi-main-"));
  for (const [what, found, body] of cases) { const f = join(at, "p.html"); writeFileSync(f, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Case</title><style>body{font-family:Georgia,serif;margin:0;padding:24px}.b{display:inline-block;padding:12px 20px;margin-right:12px;text-decoration:none;border:0}.row{display:flex;gap:24px}.c{border:1px solid #ccc;padding:20px}</style><body><main><h1>A small shop</h1>${body}</main></body></html>`);
    ok((await ids(f)).includes("many-primary") === found, `${what}: ${found ? "one main button too many" : "left alone"}`); } }
// the small inputs are fixed by machine; the others need a person and stay
const dir = mkdtempSync(join(tmpdir(), "kumi-taste-"));
const src = join(dir, "taste.html"); copyFileSync("examples/check/taste-rules.html", src);
const r = await fixFile(src, { lang: "en", browser });
const after = await ids(r.out);
ok(!after.includes("input-zoom"), "--fix: inputs set to 16px on phones");
ok(after.includes("nested-cards") && after.includes("jargon-copy"), "--fix: layout and wording are left to a person");
await browser.close();
if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ taste");
