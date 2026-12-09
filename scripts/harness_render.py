"""Render each intent in a real browser, run axe (WCAG 2.2 AA), save a screenshot.
   python3 scripts/harness_render.py http://localhost:4173 harness/render.json "意图1" "意图2" ...
   Used by `npm run harness -- --render` so the evaluator judges pixels, not just JSON."""
import json, sys, os, base64
from playwright.sync_api import sync_playwright
base, out, intents = sys.argv[1], sys.argv[2], sys.argv[3:]
axe = os.path.join(os.path.dirname(__file__), "..", "node_modules", "axe-core", "axe.min.js")
os.makedirs("harness/shots", exist_ok=True)
res = {}
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width": 1440, "height": 900})
    errs = []; pg.on("pageerror", lambda e: errs.append(str(e)[:160]))
    pg.add_init_script(path=axe)
    pg.goto(base); pg.wait_for_timeout(1200)
    for i, it in enumerate(intents):
        errs.clear()
        pg.locator(".tb-cmd input").fill(it); pg.locator(".tb-go").click(); pg.wait_for_timeout(2200)
        v = pg.evaluate("""async()=>{const r=await axe.run(document.querySelector('.k-theme:not(.hm)')||document.body,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});return r.violations.map(x=>({id:x.id,nodes:x.nodes.length}))}""")
        shot = f"harness/shots/{i:02d}.png"
        pg.screenshot(path=shot)
        res[it] = {"a11y": v, "shot": shot, "pageErrors": list(errs)}
    b.close()
json.dump(res, open(out, "w"), ensure_ascii=False, indent=1)
print(f"rendered {len(res)} pages → {out}")
