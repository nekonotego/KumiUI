"""The editor as it really is, for the home page (public/shots/editor.<lang>.webp). Run against the built app on :4173
after the editor changes: python3 scripts/editor-shots.py"""
import io, sys
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173"
with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ["zh", "en", "ja", "es"]:
        pg = b.new_page(viewport={"width": 1440, "height": 860}, device_scale_factor=1)
        # as a visitor of the public site sees it: the operator's tools (AI rearranging, readings, error counts) are not theirs
        pg.route("**/api/status", lambda r: r.fulfill(json={"accounts": True}))
        pg.route("**/api/me", lambda r: r.fulfill(status=401, json={"error": "signed out"}))
        pg.goto(f"{BASE}/?lang={lang}"); pg.wait_for_timeout(3000)
        # the café from the home page's second panel, in the style it shows first, opened in the editor
        pg.locator(".twoup-foot .k-btn.primary").click(); pg.wait_for_timeout(2500)
        pg.evaluate("window.scrollTo(0, 0)")
        # the first screen selected: its words open in the panel on the right
        pg.locator(".ed-center .k-hero").first.click(position={"x": 40, "y": 40}); pg.wait_for_timeout(900)
        pg.evaluate("document.querySelectorAll('.ed-right, .ed-left, .ed-center, .ed-canvas').forEach(e => e.scrollTop = 0); window.scrollTo(0, 0)")
        pg.wait_for_timeout(300)
        png = pg.screenshot(clip={"x": 0, "y": 56, "width": 1440, "height": 804})
        Image.open(io.BytesIO(png)).convert("RGB").save(f"public/shots/editor.{lang}.webp", "WEBP", quality=82, method=6)
        print(lang, "ok")
        pg.close()
    b.close()
