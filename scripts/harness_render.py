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
    pg.goto(base + "/?view=page")  # the generator box lives on the page view and the workshop (home, pricing, usage and the check page have none)
    for i, it in enumerate(intents):
        errs.clear()
        pg.locator(".tb-cmd input").fill(it); pg.locator(".tb-go").click(); pg.wait_for_timeout(2200)
        v = pg.evaluate("""async()=>{const r=await axe.run(document.querySelector('.k-theme:not(.hm)')||document.body,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});return r.violations.map(x=>({id:x.id,nodes:x.nodes.length,sample:x.nodes.slice(0,3).map(n=>n.target.join(" ")+" | "+(n.any[0]?.message||"").slice(0,90))}))}""")
        # design-spec check on what actually renders: every text size on its scope's scale, every text color a role,
        # reading lines at most 48 CJK characters (docs/设计规范.md)
        t = pg.evaluate("""()=>{const root=document.querySelector('.pg-preview')||document.body;
          const role=['--text-1','--text-2','--text-3','--text-accent','--on-sec-1','--on-sec-2','--inv-1','--inv-2','--pos','--neg','--warn','--c-acc-ink','--on-status'];
          const probe=document.createElement('span');root.appendChild(probe);
          const colorsOf=(el)=>{const cs=getComputedStyle(el);return new Set(role.map(v=>{probe.style.color='var('+v+')';return getComputedStyle(probe).color}))};
          const okColors=colorsOf(root);
          const sizes=new Set(),off=[],offc=[];let maxLine=0;
          for(const e of root.querySelectorAll('*')){const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim());if(!own)continue;
            const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const cs=getComputedStyle(e);const fs=parseFloat(cs.fontSize);sizes.add(fs);
            const scale=['xs','sm','md','lg','xl','2xl'].map(k=>parseFloat(cs.getPropertyValue('--fs-'+k)));
            if(!scale.includes(fs)&&!e.closest('svg'))off.push(fs+'px '+e.tagName.toLowerCase()+'.'+((e.getAttribute('class')||'').split(' ')[0]));
            if(!okColors.has(cs.color)&&!e.closest('svg'))offc.push(cs.color+' '+e.tagName.toLowerCase()+'.'+((e.getAttribute('class')||'').split(' ')[0]));
            if(e.tagName==='P'&&e.textContent.trim().length>=40)maxLine=Math.max(maxLine,Math.round(r.width/fs));}
          probe.remove();return {sizes:[...sizes].sort((a,b)=>a-b),offScale:off.slice(0,8),offScaleN:off.length,offRole:offc.slice(0,8),offRoleN:offc.length,maxLine}}""")
        shot = f"harness/shots/{i:02d}.png"
        pg.screenshot(path=shot)
        res[it] = {"a11y": v, "shot": shot, "pageErrors": list(errs), "type": t}
    b.close()
json.dump(res, open(out, "w"), ensure_ascii=False, indent=1)
print(f"rendered {len(res)} pages → {out}")
