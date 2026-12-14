"""排版测量：在渲染后的页面上量字号种类和占比、字重、文字颜色数、段落行高、每行字数、常用间距。
用法：先 npm run build 并在 4173 端口起 dist，然后 python3 scripts/type_audit.py "意图1" "意图2" ...
"""
import json, sys, collections
from playwright.sync_api import sync_playwright
INT = sys.argv[1:] or ["做一个产品官网，带价格和常见问题", "给老板看的周报", "电商订单后台", "带搜索和筛选的订单列表", "新用户引导，分三步"]
JS = r"""() => {
 const out={sizes:{},weights:{},lh:[],lines:[],gaps:{},colors:{},fams:{}};
 const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
 for (const e of document.querySelectorAll('.pg-preview *')) {
   if(!vis(e)) continue;
   const own=[...e.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim()).map(n=>n.textContent.trim()).join('');
   const cs=getComputedStyle(e);
   for (const p of ['marginTop','marginBottom','paddingTop','paddingBottom','rowGap','columnGap']) { const v=parseFloat(cs[p]); if(v>0) out.gaps[v]=(out.gaps[v]||0)+1; }
   if(!own) continue;
   const fs=parseFloat(cs.fontSize); out.sizes[fs]=(out.sizes[fs]||0)+own.length;
   out.weights[cs.fontWeight]=(out.weights[cs.fontWeight]||0)+own.length;
   out.colors[cs.color]=(out.colors[cs.color]||0)+own.length;
   out.fams[cs.fontFamily.split(',')[0]]=(out.fams[cs.fontFamily.split(',')[0]]||0)+own.length;
   if(own.length>=40 && e.tagName==='P'){ const lh=parseFloat(cs.lineHeight)/fs; out.lh.push(+lh.toFixed(2)); out.lines.push(Math.round(e.getBoundingClientRect().width/fs)); }
 }
 return out;}"""
with sync_playwright() as p:
  b=p.chromium.launch(); pg=b.new_page(viewport={"width":1440,"height":900})
  for i in INT:
    pg.goto("http://localhost:4173"); pg.wait_for_timeout(1200)
    pg.locator(".tb-cmd input").fill(i); pg.locator(".tb-go").click(); pg.wait_for_timeout(2500)
    r=pg.evaluate(JS)
    tot=sum(r['sizes'].values())
    sizes=sorted(((float(k),v) for k,v in r['sizes'].items()), key=lambda x:-x[1])
    print("##",i)
    print(" 字号(px:占字数%)", [(k, round(100*v/tot)) for k,v in sizes])
    print(" 字重", {k: round(100*v/tot) for k,v in r['weights'].items()})
    print(" 文字颜色数", len(r['colors']), " 字体", list(r['fams'])[:3])
    print(" 段落行高", sorted(set(r['lh'])), " 段落每行约字数(CJK)", sorted(set(r['lines'])))
    g=sorted(((float(k),v) for k,v in r['gaps'].items()), key=lambda x:-x[1])[:12]
    print(" 常用间距px", [k for k,_ in g])
  b.close()
