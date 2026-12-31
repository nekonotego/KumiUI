#!/usr/bin/env python3
"""A client's photos: look at them, cut the subject out, bring them into one light. Originals are never changed.
  photos.py look  <folder>                                 size, edge colours, brightness, warmth, sharpness; draws contact-sheet.png beside the folder
  photos.py cut   <photo> <out.webp> [--box x0,y0,x1,y1]   subject on a transparent ground; --box (0 to 1) picks a part first
  photos.py grade <photo> <out.webp> --dark #hex --light #hex [--amount .35] [--bright 1] [--sat 1]
                                                           shadows lean to dark, highlights to light
  photos.py seams <full page screenshots...>               straight lines across the whole width where the colour jumps
"""
import sys, os, glob, argparse
import numpy as np
from PIL import Image, ImageOps, ImageDraw
MODEL = os.environ.get("ISNET", os.path.expanduser("~/.cache/shop-page/isnet-general-use.onnx"))
MODEL_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx"
def load(p, side=2400):
    i = ImageOps.exif_transpose(Image.open(p)); i = i.convert("RGBA" if "A" in i.getbands() or "transparency" in i.info else "RGB"); i.thumbnail((side, side), Image.LANCZOS); return i
def hexof(a): return "#%02x%02x%02x" % tuple(int(round(v)) for v in a)
def rgb(h): h = h.lstrip("#"); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], float)
def look(d):
    import cv2
    fs = sorted(f for f in glob.glob(d + "/*") if f.lower().endswith((".jpg", ".jpeg", ".png", ".webp")) and not os.path.basename(f).startswith("_"))
    W = Image.new("RGB", (4 * 420, -(-len(fs) // 4) * 330), "white"); dr = ImageDraw.Draw(W)
    for k, f in enumerate(fs):
        i = load(f).convert("RGB"); w, h = ImageOps.exif_transpose(Image.open(f)).size; a = np.asarray(i, float); e = max(4, int(min(a.shape[:2]) * .04))
        lum = a @ [.299, .587, .114]; warm = (a[..., 0] - a[..., 2]).mean(); g = cv2.cvtColor(np.asarray(i.resize((800, int(800 * i.height / i.width)))), cv2.COLOR_RGB2GRAY); s = cv2.Laplacian(g, cv2.CV_64F).var()
        print(f"{os.path.basename(f)}  {w}x{h}  top {hexof(a[:e].mean((0,1)))} bottom {hexof(a[-e:].mean((0,1)))} left {hexof(a[:,:e].mean((0,1)))} right {hexof(a[:,-e:].mean((0,1)))}  "
              f"{'dark' if lum.mean()<85 else 'bright' if lum.mean()>165 else 'middle'}({lum.mean():.0f}) {'warm' if warm>12 else 'cold' if warm<-12 else 'neutral'}  {'maybe blurred' if s<25 else 'sharp'}{'  too small to fill a screen' if max(w,h)<1400 else ''}")
        i.thumbnail((410, 295)); W.paste(i, (k % 4 * 420, k // 4 * 330)); dr.text((k % 4 * 420 + 4, k // 4 * 330 + 300), os.path.basename(f), fill="black")
    sheet = os.path.join(os.path.dirname(os.path.abspath(d)), "contact-sheet.png"); W.save(sheet); print("contact sheet:", sheet)
def cut(src, out, box):
    if not os.path.exists(MODEL): sys.exit(f"cut needs a model file (about 170 MB). Download it once:\n  mkdir -p {os.path.dirname(MODEL)}\n  curl -L -o {MODEL} {MODEL_URL}\nor set ISNET to a copy you already have.")
    import cv2, onnxruntime as ort
    i = load(src).convert("RGB")
    if box: x0, y0, x1, y1 = [float(v) for v in box.split(",")]; i = i.crop((int(x0*i.width), int(y0*i.height), int(x1*i.width), int(y1*i.height)))
    a = np.asarray(i, np.float32) / 255; s = ort.InferenceSession(MODEL)
    x = cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_AREA).transpose(2, 0, 1)[None] - .5
    m = s.run(None, {"input_image": x})[0][0, 0]; m = (m - m.min()) / (m.max() - m.min() + 1e-6)
    m = cv2.resize(m, (i.width, i.height), interpolation=cv2.INTER_CUBIC).clip(0, 1)
    # guided filter: the edge follows hair and petals
    I = a @ np.array([.299, .587, .114], np.float32); r = max(5, i.width // 260) * 2 + 1; b = lambda z: cv2.blur(z, (r, r))
    mi, mp = b(I), b(m); k = (b(I*m) - mi*mp) / (b(I*I) - mi*mi + 1e-4); al = (b(k) * I + b(mp - k*mi)).clip(0, 1); al = ((al - .08) / .84).clip(0, 1)
    # edge pixels take the colour from inside, so no halo of the old background is left
    solid = (al > .95).astype(np.float32); n = r * 4 + 1; wsum = cv2.GaussianBlur(solid, (n, n), 0); inner = cv2.GaussianBlur(a * solid[..., None], (n, n), 0) / np.maximum(wsum, 1e-3)[..., None]
    t = ((1 - al) * (wsum > .02))[..., None]; c = a * (1 - t) + inner * t
    o = Image.fromarray((np.dstack([c, al]) * 255).clip(0, 255).astype(np.uint8), "RGBA"); bb = Image.fromarray((al > .05).astype(np.uint8) * 255).getbbox()
    if not bb or al.mean() < .01: sys.exit("nothing to cut out: the background is too busy or the subject unclear; try another photo or a smaller --box")
    o = o.crop(bb); o.save(out, quality=88); soft = float(((al > .1) & (al < .9)).sum() / max(1, (al > .1).sum()))
    print(f"{out} {o.width}x{o.height}  soft edge {soft:.0%}{'  edge is not clean, look at it at full size first' if soft > .18 else ''}")
    if bb[0] <= 2 or bb[2] >= i.width - 2 or bb[1] <= 2 or bb[3] >= i.height - 2: print("the subject touches the edge of the photo and is cut straight there: hide that side off screen or behind something")
def seams(files):
    # a straight line across the page with a sudden change of colour is what people see as stacked blocks
    n = 0
    for f in files:
        a = np.asarray(Image.open(f).convert("RGB").resize((240, Image.open(f).height)), float); d = np.abs(a[3:] - a[:-3]).max(2); share = (d > 14).mean(1); side = np.abs(a[3:].mean(1) - a[:-3].mean(1)).max(1)
        ys, last = [], -99
        for y in np.where((share > .8) & (side > 10))[0]:
            if y - last > 40: ys.append(int(y))
            last = y
        print(os.path.basename(f), "no straight seams" if not ys else f"{len(ys)} straight seams, at heights {ys}"); n += len(ys)
    sys.exit(1 if n else 0)
def grade(src, out, dark, light, amount, bright, sat):
    i = load(src); al = i.getchannel("A") if i.mode == "RGBA" else None; a = np.asarray(i.convert("RGB"), float) / 255
    l = (a @ [.299, .587, .114])[..., None]; D, L = rgb(dark) / 255, rgb(light) / 255; tone = D * (1 - l) + L * l
    a = l + (a - l) * sat; a = (a * (1 - amount) + (tone + (a - l) * .8) * amount) * bright
    o = Image.fromarray((a * 255).clip(0, 255).astype(np.uint8)); 
    if al: o.putalpha(al)
    o.save(out, quality=84); print(out, o.size)
p = argparse.ArgumentParser(); s = p.add_subparsers(dest="c", required=True)
q = s.add_parser("look"); q.add_argument("d")
q = s.add_parser("seams"); q.add_argument("files", nargs="+")
q = s.add_parser("cut"); q.add_argument("src"); q.add_argument("out"); q.add_argument("--box")
q = s.add_parser("grade"); q.add_argument("src"); q.add_argument("out"); q.add_argument("--dark", required=True); q.add_argument("--light", required=True)
for n, v in (("amount", .35), ("bright", 1), ("sat", 1)): q.add_argument("--" + n, type=float, default=v)
a = p.parse_args()
seams(a.files) if a.c == "seams" else look(a.d) if a.c == "look" else cut(a.src, a.out, a.box) if a.c == "cut" else grade(a.src, a.out, a.dark, a.light, a.amount, a.bright, a.sat)
