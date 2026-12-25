// What must stay true while anybody uses KumiUI (product-tester: run.mjs --adapter qa/adapter.mjs)
export const state = () => {
  const site = document.querySelector(".k-site[data-kstyle], .pg-preview .k-site");
  const s = (() => { try { return JSON.parse(sessionStorage.getItem("kumi.session") ?? "null"); } catch { return "broken"; } })();
  const els = s && s.spec ? s.spec.elements : {};
  const lost = Object.entries(els).flatMap(([k, e]) => (e.children ?? []).filter((c) => !els[c]).map((c) => k + ">" + c));
  const under = new Set(); const go = (k) => { if (under.has(k) || !els[k]) return; under.add(k); (els[k].children ?? []).forEach(go); }; if (s && s.spec) go(s.spec.root);
  const loose = Object.keys(els).filter((k) => !under.has(k)).map((k) => els[k].type);
  const root = Object.values(els).find((e) => e.type === "Site");
  return { now: Date.now(), view: new URLSearchParams(location.search).get("view") ?? "home", blocks: Object.keys(els).length, broken: s === "broken", lost, loose,
    style: root?.props.kstyle ?? null, colours: root?.props.colours ?? null, drawn: site?.getAttribute("data-kstyle") ?? null,
    pressed: document.querySelectorAll('.look-pick[aria-pressed="true"]').length, picks: document.querySelectorAll(".look-pick").length,
    crash: /出错了|Something went wrong|Unexpected Application Error/.test(document.body.innerText.slice(0, 4000)),
    bad: (document.body.innerText.match(/\b(undefined|NaN|\[object Object\])\b/) ?? [null])[0], blank: document.body.innerText.trim().length < 40,
    wide: document.documentElement.scrollWidth - document.documentElement.clientWidth };
};
export const rules = {
  "the page never falls over": (n) => n.crash && "an error screen",
  "the screen is never empty": (n) => n.blank && "blank screen",
  "no code words on screen": (n) => n.bad && `says ${n.bad}`,
  "a block's children exist": (n) => n.lost.length > 0 && `missing: ${n.lost.slice(0, 3)}`,
  "every block is somewhere on the page": (n) => n.loose.length > 0 && `not on the page: ${n.loose.slice(0, 3)}`,
  "the saved session can be read": (n) => n.broken && "session is not JSON",
  "exactly one colour set is chosen": (n) => n.picks > 0 && n.pressed !== 1 && `${n.pressed} pressed`,
  "nothing scrolls sideways": (n) => n.wide > 2 && `${n.wide}px wider than the window`,
};
export const reloadRules = {
  "a reload keeps the page being made": (a, b) => b.blocks > 0 && a.blocks !== b.blocks && `${b.blocks} blocks before, ${a.blocks} after`,
  "a reload keeps its style and colours": (a, b) => b.blocks > 0 && (a.style !== b.style || a.colours !== b.colours) && `${b.style}/${b.colours} → ${a.style}/${a.colours}`,
};
export const cell = (s) => [s.view, Math.min(12, Math.round(s.blocks / 4)), s.style, !!s.colours].join("/");
export const keys = ["Tab", "Escape", "Enter", "Delete", "ArrowDown"];
export const waits = [100, 600, 2000];
export const thirdParty = /node_modules|\/@vite|\/@react|\/@id/;
/** QA_START=page | edit | tool | gallery | studio | studio-tool | view:<name>: where a person already is when the random use begins */
export const setup = async (page) => {
  const start = process.env.QA_START; if (!start) return;
  if (start.startsWith("view:")) { await page.goto(page.url().replace(/[?&]view=[^&]*/, "") + "&view=" + start.slice(5)); await page.waitForTimeout(1200); return; } // any one room by its address
  if (start === "gallery") { await page.locator(".tb-nav button", { hasText: "组件" }).first().click(); await page.waitForTimeout(800); return; }
  await page.locator(".start-eg button").nth(start.endsWith("tool") ? 3 : 0).click(); await page.waitForTimeout(600);
  await page.locator(".start-work .k-btn.lp-big").click(); await page.waitForTimeout(900);
  if (start === "edit") { await page.getByRole("button", { name: "编辑这一页" }).click(); await page.waitForTimeout(900); }
  if (start.startsWith("studio")) { await page.goto(page.url().replace(/view=\w+/, "view=studio")); await page.waitForTimeout(1200); }
};
