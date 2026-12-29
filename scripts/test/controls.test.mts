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
// Something that fades in is read by axe at whatever opacity it has at that instant, so the scan waits until nothing
// is still arriving (animations that never end are not waited for; three seconds at most).
const ARRIVED = "Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))), new Promise((r) => setTimeout(r, 3000))]).then(() => true)";
const serious = async () => { await page.evaluate(ARRIVED); await page.addScriptTag({ content: axeSrc }); return page.evaluate(async () => (await (window as any).axe.run(document, { resultTypes: ["violations"] })).violations.filter((v: any) => v.impact === "serious" || v.impact === "critical").map((v: any) => `${v.id} (${v.nodes[0]?.target})`)); };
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

  // the page hears what happened: each event writes a value, and the choice of the menu lands in its statePath
  const heard = async (type: string, event: string, over: Record<string, unknown> = {}, path = "/ui/heard", eq = event) => {
    const spec = demo(type, over); const mark = demo("Pagination").elements.demo;
    spec.elements = { page: { type: "Row", props: { spans: [6, 6] }, children: ["it", "mark"] } as never, it: { ...spec.elements.demo, on: { [event]: { action: "setState", params: { statePath: "/ui/heard", value: event } } } } as never, mark: { ...mark, visible: { $state: path, eq } } as never };
    spec.root = "page";
    const h = await encodeShare({ spec, intent: type, palette: null, title: type }); await page.evaluate((x) => { location.hash = x; }, h); await page.waitForTimeout(500);
    return () => page.locator(".k-pages").count();
  };
  const toldConfirm = await heard("ConfirmAction", "confirm"); const early = await toldConfirm();
  await page.locator(".k-confirm .k-btn").click(); await page.locator(".k-danger").click(); await page.waitForTimeout(200);
  ok(early === 0 && (await toldConfirm()) > 0, "ConfirmAction: the page hears 'confirm', and only after confirming");
  const toldSelect = await heard("Menu", "select"); const before2 = await toldSelect();
  await page.locator(".k-menu-wrap > .k-btn").click(); await page.getByRole("menuitem").first().click(); await page.waitForTimeout(200);
  ok(before2 === 0 && (await toldSelect()) > 0, "Menu: the page hears 'select'");
  const label = (demo("Menu").elements.demo.props as { items: { label: string }[] }).items[0].label, landed = await heard("Menu", "select", { statePath: "/ui/chose" }, "/ui/chose", label), empty = await landed();
  await page.locator(".k-menu-wrap > .k-btn").click(); await page.getByRole("menuitem").first().click(); await page.waitForTimeout(200);
  ok(empty === 0 && (await landed()) > 0, "Menu: with statePath the chosen label is written there");

  await show("Upload", { maxSizeMB: 1 });
  const file = (name: string, n: number) => ({ name, mimeType: "text/csv", buffer: Buffer.alloc(n) }), pick = page.locator(".k-drop input[type=file]");
  await pick.setInputFiles([file("a.csv", 2000), file("big.csv", 2e6)]); await page.waitForTimeout(400);
  const up = await page.locator(".k-files").innerText();
  ok(/a\.csv/.test(up) && !/%/.test(up) && (await page.locator(".k-file-meta.k-neg").count()) === 1, "Upload: lists the chosen files, refuses the one over the limit, and claims no progress it does not have");
  await page.locator(".k-file .k-iconbtn").first().click(); await page.waitForTimeout(400); await pick.setInputFiles([file("a.csv", 2000)]); await page.waitForTimeout(400);
  ok(/a\.csv/.test(await page.locator(".k-files").innerText()), "Upload: a file taken off the list can be chosen again");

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

  // ── second batch ──
  await show("Toast");
  await page.locator(".k-toast-btn .k-btn").click(); await page.locator(".k-toast-btn .k-btn").click();
  ok((await page.locator(".k-toast").count()) === 2 && (await page.locator(".k-toasts").getAttribute("role")) === "status", "Toast: two presses stack two messages in a status region");
  await page.locator(".k-toast-undo").first().click();
  ok((await page.locator(".k-toast").count()) === 1 && (await page.locator(".k-toast-count").innerText()) === "1", "Toast: Undo takes one back and its message leaves");

  await show("EditableList");
  await page.locator(".k-edit-v").nth(2).click();
  await page.locator(".k-edit input").fill("abc"); await page.keyboard.press("Enter");
  ok((await page.locator(".k-edit small[data-bad]").count()) === 1 && (await page.locator(".k-edit input").count()) === 1, "EditableList: a number field refuses letters and stays open");
  await page.locator(".k-edit input").fill("30"); await page.keyboard.press("Enter"); await page.waitForTimeout(80);
  ok((await page.locator(".k-edit-v").nth(2).innerText()).includes("30") && (await focusIs(".k-edit-v")) && (await page.locator(".k-toast").count()) >= 1, "EditableList: Enter saves, focus returns to the value, and a message offers Undo");
  await page.locator(".k-toast-undo").last().click();
  ok((await page.locator(".k-edit-v").nth(2).innerText()).includes("24"), "EditableList: Undo restores the old value");
  await page.locator(".k-edit-v").nth(0).click(); await page.locator(".k-edit input").fill("zzz"); await page.keyboard.press("Escape");
  ok(!(await page.locator(".k-edit-v").nth(0).innerText()).includes("zzz"), "EditableList: Esc cancels");

  await show("Cart");
  const totalText = () => page.locator(".k-cart-total dd").innerText();
  const t0c = await totalText();
  await page.locator(".k-cart-lines li").nth(1).locator(".k-iconbtn").nth(1).click();
  ok((await totalText()) !== t0c, "Cart: one more of an item changes the total");
  await page.locator(".k-cart-code input").fill("nope"); await page.locator(".k-cart-code .k-btn").click();
  ok((await page.locator(".k-cart-code p[data-bad]").count()) === 1, "Cart: a wrong promo code says so");
  await page.locator(".k-cart-code input").fill("spring10"); await page.locator(".k-cart-code .k-btn").click();
  ok(/10/.test(await page.locator(".k-cart-code p").innerText()) && (await page.locator(".k-cart-sum .k-pos").count()) === 1, "Cart: the right code (any letter case) shows the discount line");
  const n0 = await page.locator(".k-cart-lines li").count();
  await page.locator(".k-cart-lines li").first().locator(".k-iconbtn").last().click();
  ok((await page.locator(".k-cart-lines li").count()) === n0 - 1, "Cart: remove takes the line out");
  await page.locator(".k-toast-undo").last().click();
  ok((await page.locator(".k-cart-lines li").count()) === n0, "Cart: Undo puts it back in its place");
  const a5 = await serious(); ok(a5.length === 0, `Cart: no serious axe finding${a5.length ? `: ${a5.join(", ")}` : ""}`);

  await show("Checkout");
  await page.locator(".k-pay input").nth(1).check(); await page.locator(".k-pay > .k-btn").click();
  await page.waitForSelector(".k-pay-err", { timeout: 4000 });
  ok(/1881/.test(await page.locator(".k-pay-err").innerText()) && (await page.locator(".k-pay-err").getAttribute("role")) === "alert", "Checkout: a declined card is announced, with the card named");
  await page.locator(".k-pay input").nth(0).check(); await page.locator(".k-pay > .k-btn").click();
  await page.waitForSelector(".k-pay-done", { timeout: 4000 });
  ok(true, "Checkout: another method goes through and shows the receipt");

  await show("Gallery");
  await page.locator(".k-gal button").nth(1).click(); await page.waitForTimeout(100);
  ok((await page.getByRole("dialog").count()) === 1 && /2 \/ 3/.test(await page.locator(".k-gal-bar").innerText()), "Gallery: a thumbnail opens the lightbox at that picture");
  const a6 = await serious(); ok(a6.length === 0, `Gallery: open lightbox has no serious axe finding${a6.length ? `: ${a6.join(", ")}` : ""}`);
  await page.keyboard.press("ArrowRight");
  ok(/3 \/ 3/.test(await page.locator(".k-gal-bar").innerText()), "Gallery: the arrow key moves to the next picture");
  await page.keyboard.press("Escape"); await page.waitForTimeout(80);
  ok((await page.getByRole("dialog").count()) === 0 && (await focusIs(".k-gal button")), "Gallery: Esc closes it and focus returns to the thumbnail");

  await show("DataTable", { sticky: true, detail: Object.keys((samples as any)[Object.keys(samples as any)[0]][0]).slice(0, 3) });
  if (await page.locator(".k-table-x button").count()) {
    await page.locator(".k-table-x button").first().click();
    ok((await page.locator(".k-table-detail").count()) === 1 && (await page.locator(".k-table-x button").first().getAttribute("aria-expanded")) === "true", "DataTable: a row opens to show its other fields");
    ok((await page.locator(".k-table-sticky thead th").first().evaluate((el) => getComputedStyle(el).position)) === "sticky", "DataTable: with sticky the header row stays in view");
  } else ok(false, "DataTable: no expand button rendered");

  await show("Hero", { layout: "editorial" });
  ok((await page.locator('.k-hero[data-layout="editorial"]').count()) === 1, "Hero: takes a layout");
  await show("Hero", { layout: "triptych" });
  ok((await page.locator(".k-hero-pic").count()) === 3 && (await page.locator(".k-hero-pic img").count()) === 0, "Hero: a picture layout without pictures shows three labelled placeholders, not invented images");

  // third batch (controls3.tsx)
  await show("MentionInput", { people: [{ name: "Ann Lee" }, { name: "Bo Chen" }], max: 30 });
  const mbox = page.locator(".k-mention textarea"); await mbox.click(); await page.keyboard.type("hi @b");
  ok((await page.getByRole("option").count()) === 1 && (await mbox.getAttribute("aria-expanded")) === "true", "MentionInput: @ and a letter lists the people that match");
  const a7 = await serious(); ok(a7.length === 0, `MentionInput: open list has no serious axe finding${a7.length ? `: ${a7.join(", ")}` : ""}`);
  await page.keyboard.press("Enter");
  ok((await mbox.inputValue()) === "hi @Bo Chen " && (await focusIs(".k-mention textarea")), "MentionInput: Enter puts the name in and typing can go on");
  await page.keyboard.type("x".repeat(25));
  ok((await page.locator(".k-mention-count[data-over]").count()) === 1 && (await page.locator(".k-mention .k-btn.primary").getAttribute("aria-disabled")) === "true", "MentionInput: past the limit it says by how much and will not send");

  await show("PasswordField");
  const pw = page.locator(".k-pw input"); await pw.fill("aaaa");
  ok((await page.locator(".k-pw-rules li[data-ok]").count()) === 0 && (await pw.getAttribute("type")) === "password", "PasswordField: a short repeated password meets no rule and stays hidden");
  await pw.fill("Tall-Orange-Kettle-42"); await page.locator(".k-pw-row .k-btn").click();
  ok((await page.locator(".k-pw-rules li[data-ok]").count()) === 4 && (await pw.getAttribute("type")) === "text" && (await page.locator(".k-pw-row .k-btn").getAttribute("aria-pressed")) === "true", "PasswordField: a long mixed one meets all four, and Show reveals it");

  await show("Tour");
  ok((await page.locator(".k-tour-card").count()) === 0, "Tour: it does not open by itself");
  await page.locator(".k-tour > .k-btn").click(); await page.waitForTimeout(80);
  ok(/1 \/ 3/.test(await page.locator(".k-tour-card").innerText()) && (await focusIs(".k-tour-card .k-btn.primary")), "Tour: starting it shows step 1 with focus on Next");
  await page.keyboard.press("Enter"); await page.keyboard.press("Escape"); await page.waitForTimeout(80);
  ok((await page.locator(".k-tour-card").count()) === 0 && (await focusIs(".k-tour > .k-btn")), "Tour: Esc closes it and focus goes back to the button that opened it");

  await show("UnsavedBar");
  ok((await page.locator(".k-unsaved-bar[data-on]").count()) === 0, "UnsavedBar: nothing changed, no warning");
  const f0 = page.locator(".k-unsaved input").first(); const was = await f0.inputValue(); await f0.fill("new@example.com");
  ok((await page.locator(".k-unsaved-bar[data-on]").count()) === 1 && /1/.test(await page.locator(".k-unsaved-bar").innerText()), "UnsavedBar: one changed field shows the bar with the count");
  await page.locator(".k-unsaved-bar .k-btn.primary").click(); await page.waitForTimeout(80);
  ok((await page.locator(".k-unsaved-bar[data-on]").count()) === 0 && (await page.locator(".k-toast").count()) > 0, "UnsavedBar: Save clears the bar and confirms");
  await page.locator(".k-toast-undo").last().click(); await page.waitForTimeout(80);
  ok((await f0.inputValue()) === was, "UnsavedBar: Undo on the confirmation puts the old value back");

  await show("CohortGrid", { cohorts: [{ label: "A", size: 10, values: [1, 0.5, 7, -1, null] }] });
  const cg = (await page.locator(".k-grid tbody td.cell").allInnerTexts()).map((x) => x.trim()).join("|");
  ok(cg === "10|100|50||", `CohortGrid${cg === "10|100|50||" ? "" : ` (got ${cg})`}`+": shares outside 0–1 are left blank, not shown as wrong percentages");

  // The form picks its own controls and speaks up while the person is still at the field. Why it matters: a person who
  // only hears "wrong" after pressing send has to find the field again, and most phones hide it by then.
  await show("Form", { title: "订房", description: null, submit: null, success: null, action: null, fields: [
    { label: "称呼", required: true }, { label: "电话", kind: "tel", required: true },
    { label: "房型", name: "room", kind: "select", options: ["单人", "双人"], required: true },
    { label: "国家", name: "country", kind: "select", options: ["日本", "中国", "西班牙", "美国", "法国"], required: true },
    { label: "入住日期", name: "in", kind: "date", required: true }, { label: "离店日期", name: "out", kind: "date", required: true, after: "in" },
    { label: "出生日期", name: "born", kind: "date" }] });
  const fm = page.locator(".k-form"), errs = () => page.locator(".k-form-f .k-form-err").allInnerTexts();
  ok(await fm.locator("input[type=radio][name=room]").count() === 2 && await fm.locator("select[name=country]").count() === 1, "Form: two options are laid out, five are a list to open");
  ok(await fm.locator(".k-form-req").count() === 1, "Form: with most fields required, only the one that may be left empty is marked");
  await fm.locator("input").first().focus(); await page.keyboard.press("Tab"); await page.keyboard.press("Tab");
  ok((await errs()).length === 0, "Form: passing an empty field by is not an error yet");
  const tel = fm.locator("input[type=tel]"); await tel.fill("abc"); ok((await errs()).length === 0, "Form: nobody is corrected while still typing");
  await tel.blur(); ok((await errs()).length === 1 && await page.locator(".k-form-sum").count() === 0, "Form: leaving a wrong field says what is wrong, beside it");
  await tel.fill("03-1234-5678"); ok((await errs()).length === 0, "Form: the message goes the moment it is right");
  await fm.locator("input[name=in]").fill("2027-03-05"); await fm.locator("input[name=out]").fill("2027-03-04"); await fm.locator("input[name=out]").blur();
  ok((await errs()).length === 1, "Form: leaving before arriving is caught");
  await fm.locator("input[name=in]").fill("2027-03-01"); ok((await errs()).length === 0, "Form: and is settled from the other date as well");
  await fm.locator("select[name=born-y]").selectOption("1984"); await fm.locator("select[name=born-m]").focus(); ok((await errs()).length === 0, "Form: a day of birth is not judged between its three lists");
  await fm.locator("select[name=born-m]").selectOption("2"); await fm.locator("select[name=born-d]").selectOption("30"); await fm.locator("select[name=born-d]").focus(); await fm.locator("select[name=born-d]").blur(); ok((await errs()).length === 1, "Form: 30 February is caught");
  await show("Form", { title: "长表", description: null, submit: null, success: null, action: null, fields: [...Array.from({ length: 10 }, (_, i) => ({ label: `第 ${i} 项` })), { label: "出生日期", name: "born", kind: "date" }] });
  ok(await fm.locator("input[name=born]").count() === 1, "Form: a long form keeps the day of birth as one field, so an inbox still takes it");
  await show("Form", { title: "体检", description: null, submit: null, success: null, action: null, fields: [{ label: "出生日期", name: "born", kind: "date" }, { label: "检查日期", name: "visit", kind: "date", after: "born" }, { label: "电话", kind: "tel" }] });
  for (const [k, v] of [["y", "2026"], ["m", "2"], ["d", "1"]]) await fm.locator(`select[name=born-${k}]`).selectOption(v);
  await fm.locator("input[name=visit]").fill("2026-03-01"); await fm.locator("input[name=visit]").blur(); ok((await errs()).length === 0, "Form: 1 March is after 1 February");
  await tel.fill("abc"); await tel.blur();
  const fa = await serious(); ok(fa.length === 0, `Form: no serious axe finding with an error showing${fa.length ? `: ${fa.join(", ")}` : ""}`);
  await tel.fill("abcd"); // still in the field: the very press that leaves it has to reach the button
  await fm.locator("button").last().click(); await page.waitForTimeout(80); ok(await page.locator(".k-form-sum").count() === 1, "Form: sending with something wrong lists it on top");
} finally { await browser.close(); }
if (fails) { console.log(`\n✗ controls: ${fails} failed`); process.exit(1); }
console.log("\n✓ controls");
