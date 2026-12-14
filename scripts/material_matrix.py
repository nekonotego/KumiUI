"""Every style preset × representative pages: axe (WCAG 2.2 AA) + screenshot → contact sheet.
   python3 scripts/material_matrix.py [http://localhost:4173]   → docs/proof/materials-matrix.webp + .json"""
import json, sys, os
from io import BytesIO
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4173/"
PRESETS = [("清爽工具","solid","flat","quiet"),("纸感报表","solid","paper","quiet"),("柔和应用","frosted","soft","standard"),("结构感","solid","outline","standard"),("展示官网","glass","raised","expressive")]
PAGES = ["电商订单后台","AI 助手应用","我想看看自己的钱花到哪里去了","客服工单","做一个产品官网，带价格和常见问题"]
AXE = os.path.join(os.path.dirname(__file__), "..", "node_modules", "axe-core", "axe.min.js")
res, shots = [], {}
with sync_playwright() as p:
    b = p.chromium.launch()
    for name, mat, srf, mot in PRESETS:
        pg = b.new_page(viewport={"width": 1280, "height": 860})
        pg.add_init_script(f"localStorage.setItem('kumi.material','{mat}');localStorage.setItem('kumi.surface','{srf}');localStorage.setItem('kumi.motion','{mot}')")
        pg.add_init_script(path=AXE)
        pg.goto(BASE); pg.wait_for_timeout(1000)
        for it in PAGES:
            pg.locator(".tb-cmd input").fill(it); pg.locator(".tb-go").click(); pg.wait_for_timeout(2300)
            v = pg.evaluate("""async()=>{const r=await axe.run(document.querySelector('.k-theme:not(.hm)'),{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations.map(x=>({id:x.id,nodes:x.nodes.length}))}""")
            res.append({"preset": name, "material": mat, "surface": srf, "motion": mot, "page": it, "a11y": v})
            shots[(name, it)] = Image.open(BytesIO(pg.screenshot(clip={"x": 0, "y": 85, "width": 1280, "height": 720}))).convert("RGB").resize((384, 216))
        pg.close()
    b.close()
font = ImageFont.truetype("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 18) if os.path.exists("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc") else ImageFont.load_default()
W, H, L, T = 384, 216, 130, 34
sheet = Image.new("RGB", (L + W * len(PAGES), T + H * len(PRESETS)), "white"); d = ImageDraw.Draw(sheet)
short = ["电商订单", "AI 助手", "收支", "客服工单", "官网"]
for j, s in enumerate(short): d.text((L + j * W + 8, 6), s, fill="black", font=font)
for i, (name, *_ ) in enumerate(PRESETS):
    d.text((8, T + i * H + 8), name, fill="black", font=font)
    for j, it in enumerate(PAGES):
        sheet.paste(shots[(name, it)], (L + j * W, T + i * H))
        n = sum(x["nodes"] for r in res if r["preset"] == name and r["page"] == it for x in r["a11y"])
        d.rectangle([L + j * W + 4, T + i * H + 4, L + j * W + 86, T + i * H + 28], fill="#14532d" if n == 0 else "#991b1b")
        d.text((L + j * W + 10, T + i * H + 5), "无障碍 0" if n == 0 else f"问题 {n}", fill="white", font=font)
os.makedirs("docs/proof", exist_ok=True)
sheet.save("docs/proof/materials-matrix.webp", "WEBP", quality=78)
json.dump(res, open("docs/proof/materials-matrix.json", "w"), ensure_ascii=False, indent=1)
bad = [r for r in res if r["a11y"]]
print(f"{len(res)} 个组合，{len(bad)} 个有无障碍问题")
for r in bad: print(" ", r["preset"], r["page"], r["a11y"])
