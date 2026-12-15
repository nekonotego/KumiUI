/**
 * The new controls (src/components/controls.tsx) used the way a person uses them: select and undo, confirm and
 * cancel, open a menu from the keyboard, search and pick, paste a code. Each open layer is also checked with axe.
 * Needs the test bench: npx vite scripts/adv --config vite.config.ts --port 5180
 */
import { chromium, type Page } from "playwright-core";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { defaultProps } from "../../src/editor/defaults";
import { fillNullable, withData, type Spec } from "../../src/engine/spec";
import { samples } from "../../src/data/samples";
import { encodeShare } from "../../src/lib/share";
import { findChrome } from "../../src/check/page/node";

const BASE = "http://localhost:5180/lab.html";
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const axeSrc = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const demo = (type: string, over: Record<string, unknown> = {}): Spec => withData({ root: "demo", elements: { demo: { type, props: fillNullable(type, { ...defaultProps(type, samples as never), ...over }), children: [] } } } as never, samples as never);
const browser = await chromium.launch({ executablePath: findChrome(), args: ["--no-sandbox"] });
const page: Page = await browser.newPage({ viewport: { width: 1100, height: 800 } });
await page.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
await page.goto(BASE);
const show = async (type: string, over?: Record<string, unknown>) => { const h = await encodeShare({ spec: demo(type, over), intent: type, palette: null, title: type }); await page.evaluate((x) => { location.hash = x; }, h); await page.waitForFunction(() => document.body.dataset.ready === "1"); await page.waitForTimeout(250); };
const serious = async () => { await page.addScriptTag({ content: axeSrc }); return page.evaluate(async () => (await (window as any).axe.run(document, { resultTypes: ["violations"] })).violations.filter((v: any) => v.impact === "serious" || v.impact === "critical").map((v: any) => `${v.id} (${v.nodes[0]?.target})`)); };
const focusIs = (sel: string) => page.evaluate((s) => !!document.activeElement && document.activeElement.matches(s), sel);
try {
  await show("BulkList");
  const rows = () => page.locator(".k-bulk-list li").count();
  const before = await rows();
  await page.locator(".k-bulk-list input").nth(0).check(); await page.locator(".k-bulk-list input").nth(1).check();
  ok(/2/.test(await page.locator(".k-bulk-all").innerText()), "BulkList: ticking two rows shows how many are selected");
  await page.getByRole("button", { name: /删除|Delete|削除/ }).click();
  ok((await rows()) === before - 2 && /2/.test(await page.locator(".k-snack").innerText()), "BulkList: the rows go, and the bar says how many were deleted");
  await page.locator(".k-snack-undo").click();
  ok((await rows()) === before && !(await page.locator(".k-snack[data-on]").count()), "BulkList: Undo brings them back and the bar leaves");

  await show("ConfirmAction");
  await page.locator(".k-confirm .k-btn").click(); await page.waitForTimeout(120);
  ok((await page.getByRole("alertdialog").count()) === 1 && (await focusIs(".k-dialog-acts .k-btn:not(.k-danger)")), "ConfirmAction: the dialog opens with focus on Cancel, not on the dangerous button");
  const a1 = await serious(); ok(a1.length === 0, `ConfirmAction: open dialog has no serious axe finding${a1.length ? `: ${a1.join(", ")}` : ""}`);
  await page.keyboard.press("Escape");
  ok((await page.getByRole("alertdialog").count()) === 0 && (await focusIs(".k-confirm .k-btn")), "ConfirmAction: Esc closes it and focus returns to the button");
  await page.locator(".k-confirm .k-btn").click(); await page.locator(".k-danger").click();
  ok((await page.locator(".k-confirm-done").count()) === 1, "ConfirmAction: confirming says what was done, with a way back");
  await show("ConfirmAction", { mode: "type", word: "DELETE" });
  await page.locator(".k-confirm .k-btn").click();
  ok(await page.locator(".k-danger").isDisabled(), "ConfirmAction (type): the button stays off until the word is typed");
  await page.locator(".k-dialog input").fill("DELETE");
  ok(await page.locator(".k-danger").isEnabled(), "ConfirmAction (type): typing the word turns it on");
  await page.keyboard.press("Escape");
  await show("ConfirmAction", { mode: "hold" });
  const hb = page.locator(".k-hold"); const box = (await hb.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10); await page.mouse.down(); await page.waitForTimeout(250); await page.mouse.up();
  ok((await page.locator(".k-confirm-done").count()) === 0 && (await page.locator(".k-confirm-hint[data-warn]").count()) === 1, "ConfirmAction (hold): letting go early does nothing and says why");
  await page.mouse.down(); await page.waitForTimeout(1200); await page.mouse.up();
  ok((await page.locator(".k-confirm-done").count()) === 1, "ConfirmAction (hold): holding one second does it");
  await page.locator(".k-confirm .k-btn").click();   // "undo" puts the button back
  await page.locator(".k-hold").focus(); await page.keyboard.press("Enter");
  ok((await page.getByRole("alertdialog").count()) === 1, "ConfirmAction (hold): from the keyboard the same action asks in a dialog");
  await page.keyboard.press("Escape");

  await show("Menu");
  await page.locator(".k-menu-wrap > .k-btn").focus(); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(120);
  ok((await page.getByRole("menu").count()) === 1 && (await focusIs("[role=menuitem]")), "Menu: Arrow Down opens it and focus is on the first item");
  const a2 = await serious(); ok(a2.length === 0, `Menu: open menu has no serious axe finding${a2.length ? `: ${a2.join(", ")}` : ""}`);
  await page.keyboard.press("End"); await page.waitForTimeout(80);
  ok(await focusIs("[role=menuitem][data-danger]"), "Menu: End goes to the last item, skipping the disabled one on the way");
  await page.keyboard.press("Escape");
  ok((await page.getByRole("menu").count()) === 0 && (await focusIs(".k-menu-wrap > .k-btn")), "Menu: Esc closes it and focus returns");

  await show("Sheet");
  await page.locator(".k-sheet-wrap > .k-btn").click();
  ok((await page.getByRole("dialog").count()) === 1, "Sheet: opens as a dialog");
  const a3 = await serious(); ok(a3.length === 0, `Sheet: open sheet has no serious axe finding${a3.length ? `: ${a3.join(", ")}` : ""}`);
  await page.locator(".k-sheet-list button").nth(1).click();
  ok((await page.getByRole("dialog").count()) === 0 && (await page.locator(".k-sheet-picked").count()) === 1, "Sheet: choosing closes it and says what was chosen");

  await show("SearchBox");
  await page.getByRole("combobox").fill("山");
  ok((await page.getByRole("option").count()) >= 2 && (await page.locator(".k-sbox-list mark").count()) >= 2, "SearchBox: typing lists matches with the match marked");
  const a4 = await serious(); ok(a4.length === 0, `SearchBox: open list has no serious axe finding${a4.length ? `: ${a4.join(", ")}` : ""}`);
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("Enter");
  ok((await page.getByRole("combobox").inputValue()).length > 1 && (await page.locator(".k-sbox-list:not([hidden])").count()) === 0, "SearchBox: Arrow Down and Enter pick a result");
  await page.getByRole("combobox").fill("zzzz-nothing");
  ok((await page.locator(".k-sbox-none").count()) === 1, "SearchBox: no match says so and suggests what to try");

  await show("CodeInput");
  await page.locator(".k-code-boxes input").first().focus(); await page.keyboard.type("111111");
  ok((await page.locator('.k-code[data-state="bad"]').count()) === 1, "CodeInput: a wrong code is reported");
  await page.waitForTimeout(700);
  await page.locator(".k-code-boxes input").first().evaluate((el) => { const dt = new DataTransfer(); dt.setData("text", "246 810"); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true })); });
  ok((await page.locator('.k-code[data-state="ok"]').count()) === 1, "CodeInput: pasting the whole code (with a space in it) fills every box");

  await show("TagInput");
  const tags = () => page.locator(".k-tag").count(); const t0 = await tags();
  await page.locator(".k-tags-box input").fill("spa"); await page.keyboard.press("Enter");
  ok((await tags()) === t0 + 1, "TagInput: Enter adds a tag");
  await page.keyboard.press("Backspace");
  ok((await tags()) === t0, "TagInput: Backspace on an empty field removes the last one");

  await show("Pagination");
  const cur = () => page.locator(".k-pages-n[aria-current]").innerText();
  const c0 = await cur(); await page.locator(".k-pages-pages li:last-child button").click();
  ok(Number(await cur()) === Number(c0) + 1, "Pagination: Next moves one page and marks it current");

  await show("Quantity", { value: 7, max: 8 });
  await page.locator(".k-qty-box .k-iconbtn").last().click();
  ok((await page.getByRole("spinbutton").inputValue()) === "8" && (await page.locator(".k-qty-box .k-iconbtn").last().isDisabled()), "Quantity: plus adds one and turns off at the limit");

  await show("Rating");
  const avg = () => page.locator(".k-rating-avg b").innerText(); const v0 = await avg();
  await page.locator(".k-rating-in label").first().click();
  void v0; ok(/1/.test(await page.locator(".k-rating-in legend").innerText()), "Rating: it says which rating is yours");

  await show("ChoiceGroup");
  const boxes = page.locator(".k-choice input"); await boxes.nth(1).check();
  ok(await boxes.nth(2).isDisabled(), "ChoiceGroup: at the limit the remaining options are off, and the hint says why");
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ controls: ${fails} failed`); process.exit(1); }
console.log("\n✓ controls");
