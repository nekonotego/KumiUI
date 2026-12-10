#!/usr/bin/env python3
"""
Fix what can be fixed mechanically in a local HTML page, then check again to prove it.

    python3 scripts/fix_html.py page.html [--out page.fixed.html] [--lang zh|en|ja] [--json result.json]

- The original file is never touched; the result goes to page.fixed.html (or --out) plus page.fix.diff.
- Edits are spliced into the source text (attributes added to the exact tag, one <style> and one small
  <script> block appended), so the diff stays small and reviewable.
- Only fixes whose right answer does not depend on taste or content are made: missing lang / viewport, labels
  from placeholders, names for symbol buttons, focus rings, dialog roles and focus handling, aria-expanded,
  keyboard access for mouse-only elements, screen-reader text for struck-through prices, image sizes, overflow
  from fixed-width blocks, reduced motion, the copyright year. Colours, copy, alt text, links and data are
  listed as "needs a person" with the reason.
- Every fix is verified by running the full check on the fixed page; the before/after counts are printed.
"""
import argparse, datetime, difflib, json, os, re, sys
from html.parser import HTMLParser

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import check_url as C  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr", "param", "keygen"}
CLOSES_P = {"address", "article", "aside", "blockquote", "details", "div", "dl", "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3",
            "h4", "h5", "h6", "header", "hgroup", "hr", "main", "menu", "nav", "ol", "p", "pre", "section", "table", "ul"}


class Node:
    def __init__(self, tag, attrs, start, start_end, raw, parent):
        self.tag, self.attrs, self.start, self.start_end, self.raw, self.parent = tag, dict(attrs), start, start_end, raw, parent
        self.children, self.end = [], None   # end = index of "</tag" (None when implied)


class Tree(HTMLParser):
    """element tree with source offsets, built the way a browser would (implied <p>/<li> closes, implied <tbody>)"""

    def __init__(self, src):
        super().__init__(convert_charrefs=True)
        self.src = src
        self.lines = [0]
        for m in re.finditer("\n", src): self.lines.append(m.end())
        self.root = Node("#root", [], 0, 0, "", None)
        self.stack = [self.root]
        self.feed(src); self.close()

    def off(self):
        ln, col = self.getpos(); return self.lines[ln - 1] + col

    def handle_starttag(self, tag, attrs, selfclosing=False):
        top = self.stack[-1]
        if tag in CLOSES_P and top.tag == "p": self.stack.pop()
        if tag == "li" and self.stack[-1].tag == "li": self.stack.pop()
        if tag in ("dt", "dd") and self.stack[-1].tag in ("dt", "dd"): self.stack.pop()
        if tag in ("td", "th") and self.stack[-1].tag in ("td", "th"): self.stack.pop()
        if tag == "tr":
            while self.stack[-1].tag in ("td", "th", "tr"): self.stack.pop()
            if self.stack[-1].tag == "table":   # the browser inserts <tbody>
                tb = Node("tbody", [], None, None, "", self.stack[-1]); self.stack[-1].children.append(tb); self.stack.append(tb)
        raw = self.get_starttag_text() or ""
        start = self.off()
        n = Node(tag, attrs, start, start + len(raw), raw, self.stack[-1])
        self.stack[-1].children.append(n)
        if tag not in VOID and not selfclosing: self.stack.append(n)

    def handle_startendtag(self, tag, attrs): self.handle_starttag(tag, attrs, True)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                self.stack[i].end = self.off()
                del self.stack[i:]
                return

    def html(self):
        return next((c for c in self.root.children if c.tag == "html"), None)

    def find(self, path):
        """path = [[tag, index], ...] from <html>, as the browser reported it; None when the source does not match"""
        n = self.html()
        if not n: return None
        for tag, idx in path:
            if idx >= len(n.children) or n.children[idx].tag != tag: return None
            n = n.children[idx]
        return n

    def walk(self, n=None):
        n = n or self.root
        for c in n.children:
            yield c
            yield from self.walk(c)

    def text(self, n):
        if n.end is None or n.start_end is None: return ""
        return re.sub(r"<[^>]+>", "", self.src[n.start_end:n.end]).strip()


class Edits:
    def __init__(self, src):
        self.src, self.ins, self.rep = src, [], []   # inserts (offset, order, text); replacements (start, end, text)

    def insert(self, at, text, order=0): self.ins.append((at, order, text))

    def attr(self, node, name, value):
        """add an attribute to the exact start tag (never overwrite one the author wrote)"""
        if node is None or node.start is None or name in node.attrs: return False
        node.attrs[name] = value
        raw = node.raw
        at = node.start + len(raw) - (2 if raw.endswith("/>") else 1)
        v = value.replace("&", "&amp;").replace('"', "&quot;")
        self.insert(at, f' {name}="{v}"')
        return True

    def replace(self, start, end, text): self.rep.append((start, end, text))

    def add_class(self, node, cls):
        if node is None or node.start is None: return False
        if "class" not in node.attrs: return self.attr(node, "class", cls)
        if cls in node.attrs["class"].split(): return False
        m = re.search(r"""class\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))""", node.raw)
        if not m: return False
        cur = next(g for g in (m.group(2), m.group(3), m.group(4)) if g is not None)
        self.replace(node.start + m.start(1), node.start + m.end(1), f'"{cur} {cls}"'); node.attrs["class"] += " " + cls
        return True

    def style(self, node, css):
        """add declarations to the element's inline style (appending to one the author wrote)"""
        if node is None or node.start is None: return False
        if "style" not in node.attrs: return self.attr(node, "style", css)
        m = re.search(r"""style\s*=\s*("([^"]*)"|'([^']*)')""", node.raw)
        if not m: return False
        cur = (m.group(2) if m.group(2) is not None else m.group(3)).rstrip().rstrip(";")
        if css in cur: return False
        self.replace(node.start + m.start(1), node.start + m.end(1), '"' + (cur + ";" if cur else "") + css + '"')
        node.attrs["style"] = cur + ";" + css
        return True

    def apply(self):
        ops = sorted([(at, at, order, t) for at, order, t in self.ins] + [(a, b, 0, t) for a, b, t in self.rep], key=lambda x: (x[0], x[2]))
        out, last = [], 0
        for a, b, _, t in ops:
            out.append(self.src[last:a]); out.append(t); last = max(last, b)
        out.append(self.src[last:])
        return "".join(out)


WORDS = {
    "zh": {"scroll": "可横向滚动的内容", "was": "原价", "menu": "菜单", "close": "关闭", "prev": "上一个", "next": "下一个", "add": "添加", "more": "更多", "search": "搜索", "remove": "减少"},
    "en": {"scroll": "Scrollable content", "was": "Was ", "menu": "Menu", "close": "Close", "prev": "Previous", "next": "Next", "add": "Add", "more": "More", "search": "Search", "remove": "Remove"},
    "ja": {"scroll": "横にスクロールできる内容", "was": "通常価格", "menu": "メニュー", "close": "閉じる", "prev": "前へ", "next": "次へ", "add": "追加", "more": "その他", "search": "検索", "remove": "減らす"},
}
SYMBOL = [("☰≡⋮", "menu"), ("×✕✖", "close"), ("‹←◀〈<", "prev"), ("›→▶〉>", "next"), ("+＋", "add"), ("⋯…", "more"), ("🔍⌕", "search"), ("−-－", "remove")]

FOCUS_CSS = ("a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible,"
             "[tabindex]:focus-visible{outline:2px solid currentColor!important;outline-offset:2px!important}")
SR_CSS = ".kumi-sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}"
MOTION_CSS = "@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}"
IMG_CSS = "img{height:auto}"

HELPER = """<script id="kumi-fix">
/* Added by `kumi check --fix`: keyboard and dialog behaviour the page was missing. Plain JS, no dependencies.
   Replace it with your framework's own dialog / disclosure components whenever you like. */
(() => {
  const shown = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  // buttons that open a menu: keep aria-expanded in step with what they open
  document.querySelectorAll('[data-kumi-expands]').forEach((b) => {
    const t = document.getElementById(b.getAttribute('aria-controls'));
    const sync = () => b.setAttribute('aria-expanded', String(shown(t)));
    b.addEventListener('click', () => setTimeout(sync)); sync();
  });
  // things that only reacted to the mouse: Enter (and Space for buttons) now act like a click
  document.addEventListener('keydown', (e) => {
    const t = e.target.closest && e.target.closest('[data-kumi-key]');
    if (t && (e.key === 'Enter' || (e.key === ' ' && t.getAttribute('role') === 'button'))) { e.preventDefault(); t.click(); }
  });
  // dialogs: focus moves in when shown, Tab stays inside, Esc closes, focus goes back to where it was
  const FOC = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  const items = (d) => [...d.querySelectorAll(FOC)].filter(shown);
  document.querySelectorAll('[data-kumi-dialog]').forEach((d) => {
    let open = false, back = null;
    const check = () => {
      const now = shown(d);
      if (now && !open) { back = document.activeElement; (items(d)[0] || d).focus(); }
      if (!now && open && back && document.contains(back) && back.focus) back.focus();
      open = now;
    };
    new MutationObserver(check).observe(document.documentElement, { attributes: true, subtree: true, childList: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
    check();
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { const c = d.querySelector('[data-kumi-close]'); if (c) c.click(); else d.hidden = true; e.stopPropagation(); }
      if (e.key !== 'Tab') return;
      const f = items(d); if (!f.length) { e.preventDefault(); return; }
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
    document.addEventListener('focusin', (e) => { if (open && !d.contains(e.target)) (items(d)[0] || d).focus(); });
  });
})();
</script>
"""

# measured in the browser: image natural sizes, the widest block at phone / tablet widths
SCAN_IMGS = r"""() => { const path = """ + C.PATH_JS + r""";
  return [...document.images].filter((i) => !i.getAttribute('width') && !i.getAttribute('height') && i.naturalWidth).map((i) => ({ path: path(i), w: i.naturalWidth, h: i.naturalHeight })); }"""
SCAN_WIDE = r"""() => { const path = """ + C.PATH_JS + r"""; const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth <= W + 2) return null;
  const wide = [...document.body.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > W + 2 && getComputedStyle(e).position !== 'fixed');
  // the outermost too-wide blocks (their children only overflow because of them)
  const top = wide.filter((e) => !wide.includes(e.parentElement));
  return top.map((e) => { const pa = e.parentElement, pc = getComputedStyle(pa); const h = e.querySelector('h1,h2,h3,h4,caption,legend');
    return { path: path(e), tag: e.tagName.toLowerCase(), viewBox: e.getAttribute && e.getAttribute('viewBox'), w: e.getAttribute('width'), h: e.getAttribute('height'),
      heading: h ? h.textContent.trim().slice(0, 40) : '',
      parent: { path: path(pa), grid: pc.display.includes('grid'), flexRow: pc.display.includes('flex') && pc.flexWrap === 'nowrap' && !pc.flexDirection.startsWith('column') } }; }); }"""

PERSON_GROUP = {"hype-copy": "copy", "emoji-heading": "copy", "vague-link": "copy", "vague-cta": "copy", "gradient-hero": "look", "gradient-text": "look", "icon-card-row": "look",
                "glow": "look", "purple": "look", "glass-card": "look", "pill-eyebrow": "look", "all-centered": "look", "default-font": "look",
                "landmark-one-main": "structure", "region": "structure", "heading-order": "structure", "page-has-heading-one": "structure", "bypass": "structure",
                "tiny-text": "type", "body-too-small": "type", "body-small": "type", "small-labels": "type", "too-many-sizes": "type", "many-text-colors": "type", "tight-leading": "type",
                "chart-text": "image-alt", "svg-img-alt": "image-alt", "color-only": "meaning", "error-color-only": "meaning", "select-name": "button-name", "target-size": "tap-target",
                "scrollable-region-focusable": "button-name", "ambiguous-number": "copy", "stale-year": "copy"}
NEEDS_PERSON = {
    "zh": {"color-contrast": "颜色要配合品牌来选，改哪个颜色得由人定", "image-alt": "替代文字要说清图里是什么，得由人写", "lorem": "要换成真实内容", "fake-person": "要换成真实客户或删掉",
           "fake-logos": "要换成真实客户或删掉", "dead-link": "要填真实地址", "tap-target": "放大点按区域会影响排版，需要人看着调", "contrast-review": "要人看一眼对比度",
           "link-name": "链接名字要说明去哪里，得由人写", "button-name": "按钮名字要说明做什么，得由人写", "data": "数据问题要回到数据源去改",
           "copy": "文案要写成具体的事实，得由人改", "look": "这是设计取向，改哪里由人定", "structure": "要先分清页面的主次结构，再加地标和标题层级", "type": "改字号会影响整体排版，需要人看着调",
           "meaning": "要写出颜色代表的意思（例如“已发货”“密码太短”），得由人写"},
    "en": {"color-contrast": "Colour choices depend on the brand; a person has to pick", "image-alt": "Alt text must say what the image shows; a person has to write it",
           "lorem": "Needs real content", "fake-person": "Use a real customer or remove it", "fake-logos": "Use real customers or remove them", "dead-link": "Needs the real address",
           "tap-target": "Bigger targets change the layout; adjust by eye", "contrast-review": "Needs a person to look at the contrast",
           "link-name": "Link names must say where they go; a person has to write them", "button-name": "Button names must say what they do; a person has to write them",
           "data": "Fix data problems at the source", "copy": "Copy needs concrete facts; a person has to rewrite it", "look": "A design choice; a person decides",
           "structure": "Decide the page's main parts first, then add landmarks and heading levels", "type": "Type sizes change the whole layout; adjust by eye",
           "meaning": "Say in words what the colour means (e.g. “Shipped”, “Password too short”)"},
    "ja": {"color-contrast": "色はブランドに合わせて人が決める", "image-alt": "代替テキストは画像の内容を人が書く", "lorem": "実際の内容に差し替える", "fake-person": "実在の顧客にするか削除する",
           "fake-logos": "実在の顧客にするか削除する", "dead-link": "実際のリンク先を入れる", "tap-target": "タップ領域を広げるとレイアウトが変わるため、人が見て調整する",
           "contrast-review": "コントラストを人が確認する", "link-name": "リンク名は行き先がわかるように人が書く", "button-name": "ボタン名は何をするかがわかるように人が書く", "data": "データの問題は元データで直す",
           "copy": "文言は具体的な事実にして人が書き直す", "look": "デザイン上の選択なので人が決める", "structure": "ページの主要部分を決めてから、ランドマークと見出しレベルを付ける",
           "type": "文字サイズは全体のレイアウトに関わるため人が見て調整する", "meaning": "色の意味を言葉で書く（例：「発送済み」「パスワードが短い」）"},
}
DONE = {
    "zh": {"name": "{n} 个按钮的读屏名字改成以看得见的文字开头", "measure": "段落每行字数限制在好读的范围", "lang": "页面语言 lang=\"{v}\"", "viewport": "手机 viewport 设置", "label": "{n} 个输入框用占位文字做了 aria-label", "symbol": "{n} 个符号按钮加了名字",
           "focus": "焦点框（:focus-visible）", "sr-price": "{n} 个划线原价加了读屏文字", "dialog": "{n} 个弹窗：dialog 角色、名字、焦点移入、Tab 不外漏、Esc 关闭、焦点送回",
           "expanded": "{n} 个菜单按钮加了 aria-expanded", "key": "{n} 个只能用鼠标的元素可以用键盘了", "img": "{n} 张图片写了宽高", "wide": "{n} 个过宽的块限制在屏幕宽度内",
           "motion": "照顾“减少动态效果”设置", "year": "版权年份改成 {v}"},
    "en": {"name": "{n} button names now start with their visible text", "measure": "Paragraph line length capped", "lang": "Page language lang=\"{v}\"", "viewport": "Phone viewport", "label": "{n} inputs got an aria-label from their placeholder", "symbol": "{n} symbol buttons got a name",
           "focus": "Focus ring (:focus-visible)", "sr-price": "{n} struck-through prices got screen-reader text", "dialog": "{n} popups: dialog role, name, focus moved in, Tab kept inside, Esc closes, focus returned",
           "expanded": "{n} menu buttons got aria-expanded", "key": "{n} mouse-only elements now work with the keyboard", "img": "{n} images got width and height", "wide": "{n} too-wide blocks now fit the screen",
           "motion": "Reduced-motion setting respected", "year": "Copyright year set to {v}"},
    "ja": {"name": "ボタン {n} 個の読み上げ名を表示中の文字で始まるように", "measure": "段落の1行の長さを読みやすい範囲に", "lang": "ページの言語 lang=\"{v}\"", "viewport": "スマホ用 viewport", "label": "入力欄 {n} 個にプレースホルダーから aria-label", "symbol": "記号ボタン {n} 個に名前",
           "focus": "フォーカス枠（:focus-visible）", "sr-price": "取り消し線の価格 {n} 件に読み上げ用の文字", "dialog": "ポップアップ {n} 個：dialog の役割・名前・フォーカス移動・Tab の閉じ込め・Esc・フォーカスを戻す",
           "expanded": "メニューボタン {n} 個に aria-expanded", "key": "マウス専用だった {n} 個をキーボードで操作可能に", "img": "画像 {n} 枚に幅と高さ", "wide": "はみ出していた {n} 個を画面幅に収めた",
           "motion": "「視差効果を減らす」設定に対応", "year": "著作権表示の年を {v} に"},
}


def guess_lang(text):
    if re.search(r"[぀-ヿ]", text): return "ja"
    if re.search(r"[一-鿿]", text): return "zh-CN"
    if re.search(r"[가-힯]", text): return "ko"
    return "en"


def fix(path, out, L, sandbox=False):
    src = open(path, encoding="utf-8").read()
    before = C.collect(path, L, sandbox=sandbox)
    tree, ed = Tree(src), Edits(src)
    done, css, helper = [], [], False
    html0 = tree.html()
    plang = ((html0.attrs.get("lang") if html0 is not None else None) or guess_lang(re.sub(r"<[^>]+>", " ", src))).lower()
    W = WORDS["ja" if plang.startswith("ja") else "zh" if plang.startswith("zh") else "en"]
    by = {}
    for f in before["findings"]: by.setdefault(f["id"], []).append(f)
    axe = {v["id"] for v in before["a11y"]}
    note = lambda k, **a: done.append(DONE[L][k].format(**a))   # noqa: E731

    html = tree.html()
    if html is not None and "lang" not in html.attrs:
        lg = guess_lang(re.sub(r"<[^>]+>", " ", src)); ed.attr(html, "lang", lg); note("lang", v=lg)
    head = next((c for c in (html.children if html else []) if c.tag == "head"), None)
    if "no-viewport" in by and head is not None and head.start_end:
        ed.insert(head.start_end, '\n<meta name="viewport" content="width=device-width,initial-scale=1">'); note("viewport")

    # inputs whose only label is a placeholder (decided from the source: label[for], wrapping label, aria-*)
    label_for = {n.attrs.get("for") for n in tree.walk() if n.tag == "label"}
    n_lab = 0
    for n in tree.walk():
        if n.tag in ("input", "textarea") and n.attrs.get("placeholder") and n.attrs.get("type") not in ("hidden", "submit", "button", "checkbox", "radio"):
            p, wrapped = n.parent, False
            while p is not None:
                if p.tag == "label": wrapped = True; break
                p = p.parent
            if wrapped or n.attrs.get("aria-label") or n.attrs.get("aria-labelledby") or (n.attrs.get("id") and n.attrs["id"] in label_for): continue
            n_lab += ed.attr(n, "aria-label", n.attrs["placeholder"])
    if n_lab: note("label", n=n_lab)

    # buttons that are only a symbol
    n_sym = 0
    for n in tree.walk():
        if n.tag in ("button", "a") and not n.attrs.get("aria-label") and not n.attrs.get("aria-labelledby"):
            t = tree.text(n)
            if t and not re.search(r"\w", t) and len(t) <= 3:
                key = next((k for chars, k in SYMBOL if any(ch in t for ch in chars)), None)
                if key: n_sym += ed.attr(n, "aria-label", W[key])
    if n_sym: note("symbol", n=n_sym)

    # visible label vs accessible name (WCAG 2.5.3): voice users say what they see, so the name starts with it
    n_nm = 0
    norm = lambda x: re.sub(r"[^\w ]", "", re.sub(r"\s+", " ", x.lower())).strip()   # noqa: E731
    if "label-content-name-mismatch" in axe:
        for n in tree.walk():
            al = n.attrs.get("aria-label")
            if n.tag in ("button", "a") and al and n.start is not None:
                vis = tree.text(n)
                if len(norm(vis)) >= 2 and norm(vis) not in norm(al):
                    m = re.search(r"""aria-label\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)""", n.raw)
                    if m:
                        new = f"{vis} ({al})".replace('"', "&quot;")
                        ed.replace(n.start + m.start(1), n.start + m.end(1), f'"{new}"'); n_nm += 1
    if n_nm: note("name", n=n_nm)

    if "long-lines" in by or "long-lines-cjk" in by:
        css.append("p,li,dd,blockquote{max-width:" + ("40em" if "long-lines-cjk" in by else "65ch") + "}"); note("measure")

    if "focus-invisible" in by or "no-focus-style" in by: css.append(FOCUS_CSS); note("focus")
    if "motion" in by: css.append(MOTION_CSS); note("motion")

    # struck-through prices
    n_sr = 0
    for f in by.get("struck-price", []):
        for p in f.get("fx", {}).get("els", []):
            n = tree.find(p)
            if n is not None and n.start_end is not None:
                ed.insert(n.start_end, f'<span class="kumi-sr">{W["was"]}</span>'); n_sr += 1
    if n_sr: css.append(SR_CSS); note("sr-price", n=n_sr)

    # dialogs
    dlgs, uid = {}, [0]
    def ensure_id(n, stem):
        if n is None: return None
        if n.attrs.get("id"): return n.attrs["id"]
        uid[0] += 1; i = f"kumi-{stem}-{uid[0]}"; ed.attr(n, "id", i); return i
    for fid in ("dialog-role", "dialog-name", "dialog-focus", "dialog-leak", "dialog-esc", "dialog-return"):
        for f in by.get(fid, []):
            fx = f.get("fx") or {}
            if fx.get("dlg"): dlgs[json.dumps(fx["dlg"])] = fx
    for fx in dlgs.values():
        d = tree.find(fx["dlg"])
        if d is None: continue
        if d.tag != "dialog" and "role" not in d.attrs: ed.attr(d, "role", "dialog")
        ed.attr(d, "aria-modal", "true")
        if not d.attrs.get("aria-label") and not d.attrs.get("aria-labelledby") and fx.get("heading"):
            hid = ensure_id(tree.find(fx["heading"]), "title")
            if hid: ed.attr(d, "aria-labelledby", hid)
        ed.attr(d, "tabindex", "-1"); ed.attr(d, "data-kumi-dialog", "")
        if fx.get("close"): ed.attr(tree.find(fx["close"]), "data-kumi-close", "")
        helper = True
    if dlgs: note("dialog", n=len(dlgs))

    # menu buttons without aria-expanded
    n_exp = 0
    for f in by.get("no-expanded", []):
        fx = f.get("fx") or {}
        b, t = tree.find(fx.get("btn") or []), tree.find(fx.get("tgt") or [])
        if b is None or t is None: continue
        tid = ensure_id(t, "menu")
        if ed.attr(b, "aria-controls", tid):
            ed.attr(b, "aria-expanded", "false"); ed.attr(b, "data-kumi-expands", ""); n_exp += 1; helper = True
    if n_exp: note("expanded", n=n_exp)

    # mouse-only elements
    n_key = 0
    for f in by.get("click-only", []):
        for e in (f.get("fx") or {}).get("els", []):
            n = tree.find(e["path"])
            if n is None: continue
            ed.attr(n, "tabindex", "0"); ed.attr(n, "role", "link" if re.search(r"location|href|navigate|window\.open", e.get("onclick", "")) else "button")
            ed.attr(n, "data-kumi-key", ""); n_key += 1; helper = True
    for f in by.get("mouse-only", []):
        n = tree.find((f.get("fx") or {}).get("btn") or [])
        if n is not None:
            if n.tag not in ("button", "a", "input", "select", "textarea") and "tabindex" not in n.attrs: ed.attr(n, "tabindex", "0")
            ed.attr(n, "data-kumi-key", ""); n_key += 1; helper = True
    if n_key: note("key", n=n_key)

    # measured in a browser: image sizes, blocks wider than the screen
    with sync_playwright() as p:
        b = p.chromium.launch()
        url = "file://" + os.path.abspath(path)
        def at(w, h):
            pg = b.new_page(viewport={"width": w, "height": h})
            if sandbox: pg.route("**/*", C.sandbox_route(src))
            pg.goto(C.SANDBOX_URL if sandbox else url, wait_until="load"); pg.wait_for_timeout(600); return pg
        imgs = at(1440, 900).evaluate(SCAN_IMGS) if "img-dimensions" in by else []
        wide = []
        for w, h in ((390, 844), (820, 1180)):
            if ("h-overflow" in by and w == 390) or ("h-overflow-tablet" in by and w == 820): wide += at(w, h).evaluate(SCAN_WIDE) or []
        b.close()
    n_img = 0
    for i in imgs:
        n = tree.find(i["path"])
        if n is not None and ed.attr(n, "width", str(i["w"])): ed.attr(n, "height", str(i["h"])); n_img += 1
    if n_img: css.append(IMG_CSS); note("img", n=n_img)
    n_wide, seen_w, stack_css = 0, set(), [False]
    for wv in wide:
        k = json.dumps(wv["path"])
        if k in seen_w: continue
        seen_w.add(k); n = tree.find(wv["path"])
        if n is None: continue
        if wv["tag"] == "svg" and not wv.get("viewBox") and wv.get("w") and wv.get("h"):
            # a chart drawn at a fixed size: give it a viewBox so it scales down instead of being cut off
            ed.attr(n, "viewBox", f"0 0 {wv['w']} {wv['h']}"); n_wide += ed.style(n, "max-width:100%;height:auto")
        elif wv["tag"] in ("img", "video", "canvas", "iframe", "svg"):
            n_wide += ed.style(n, "max-width:100%;height:auto")
        elif wv["parent"].get("grid"):
            # a fixed multi-column grid: stack it into one column on narrow screens
            pk = json.dumps(wv["parent"]["path"])
            if pk in seen_w: continue
            seen_w.add(pk)
            if ed.add_class(tree.find(wv["parent"]["path"]), "kumi-stack"): n_wide += 1; stack_css[0] = True
        elif wv["parent"]["flexRow"]:
            # a row of cards that never wraps: let it wrap
            pk = json.dumps(wv["parent"]["path"])
            if pk in seen_w: continue
            seen_w.add(pk); n_wide += ed.style(tree.find(wv["parent"]["path"]), "flex-wrap:wrap")
        else:
            # wide data (tables, fixed grids): scroll inside its own box, which WCAG 1.4.10 allows, and reachable by keyboard
            if ed.style(n, "max-width:100%;overflow-x:auto;box-sizing:border-box"):
                n_wide += 1
                if "tabindex" not in n.attrs: ed.attr(n, "tabindex", "0"); ed.attr(n, "role", "region"); ed.attr(n, "aria-label", wv.get("heading") or W["scroll"])
    if stack_css[0]: css.append("@media (max-width:640px){.kumi-stack{grid-template-columns:minmax(0,1fr)!important}.kumi-stack>*{min-width:0}}")
    if n_wide: note("wide", n=n_wide)

    # copyright year
    year = datetime.date.today().year
    if "stale-year" in by:
        n_y = 0
        for mm in re.finditer(r"(©|&copy;|Copyright)(\s*)((?:\d{4}\s*[-–]\s*)?)(\d{4})", src):
            if int(mm.group(4)) < year: ed.replace(mm.start(4), mm.end(4), str(year)); n_y += 1
        if n_y: note("year", v=year)

    if css:
        style = '<style id="kumi-fix">\n/* added by `kumi check --fix` */\n' + "\n".join(css) + "\n</style>\n"
        hc = re.search(r"</head\s*>", src, re.I)
        ed.insert(hc.start() if hc else (head.start_end if head and head.start_end else 0), style, 1)
    if helper:
        bc = re.search(r"</body\s*>", src, re.I)
        ed.insert(bc.start() if bc else len(src), HELPER, 1)

    fixed = ed.apply()
    open(out, "w", encoding="utf-8").write(fixed)
    diff = "".join(difflib.unified_diff(src.splitlines(True), fixed.splitlines(True), os.path.basename(path), os.path.basename(out)))
    dpath = re.sub(r"\.html?$", "", out) + ".diff"
    open(dpath, "w", encoding="utf-8").write(diff)
    after = C.collect(out, L, sandbox=sandbox)

    def count(r):
        lv = {"error": 0, "warn": 0, "note": 0}
        for v in r["a11y"]: lv["error"] += 1
        for f in r["findings"]: lv[f["level"]] += 1
        return lv
    left = []
    for v in after["a11y"]:
        left.append({"id": v["id"], "what": v.get("name", v["help"]), "why": NEEDS_PERSON[L].get(v["id"], NEEDS_PERSON[L].get(PERSON_GROUP.get(v["id"], ""), ""))})
    for f in after["findings"]:
        if f["level"] == "note": continue
        key = f["id"] if f["id"] in NEEDS_PERSON[L] else ("data" if f["id"] in ("pct-sum", "negative-rate", "mixed-dates", "mixed-currency", "total-mismatch") else PERSON_GROUP.get(f["id"], f["id"]))
        left.append({"id": f["id"], "what": f["what"], "why": NEEDS_PERSON[L].get(key, "")})
    return {"in": path, "out": out, "diff": dpath, "fixed": done, "before": count(before), "after": count(after), "left": left,
            "beforeReport": before, "afterReport": after}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("target"); ap.add_argument("--out"); ap.add_argument("--json")
    ap.add_argument("--lang", choices=["zh", "en", "ja"], default="zh"); ap.add_argument("--sandbox", action="store_true")
    a = ap.parse_args()
    if "://" in a.target or not re.search(r"\.html?$", a.target, re.I): sys.exit("只能修本机的 .html 文件；网址请用 check 查看问题")
    out = a.out or re.sub(r"(\.html?)$", r".fixed\1", a.target, flags=re.I)
    if os.path.abspath(out) == os.path.abspath(a.target): sys.exit("--out 不能和原文件相同（原文件不会被改动）")
    r = fix(a.target, out, a.lang, a.sandbox)
    FIXABLE = ("h-overflow", "h-overflow-tablet", "img-dimensions", "struck-price", "click-only", "no-expanded", "focus-invisible", "long-lines", "long-lines-cjk")
    if any(f["id"] in FIXABLE or f["id"].startswith("dialog-") for f in r["afterReport"]["findings"]):
        tmp = out + ".pass2.html"
        r2 = fix(out, tmp, a.lang, a.sandbox)
        if r2["fixed"]:
            open(out, "w", encoding="utf-8").write(open(tmp, encoding="utf-8").read())
            src0, fin = open(a.target, encoding="utf-8").read(), open(out, encoding="utf-8").read()
            open(r["diff"], "w", encoding="utf-8").write("".join(difflib.unified_diff(src0.splitlines(True), fin.splitlines(True), os.path.basename(a.target), os.path.basename(out))))
            r = {**r, "fixed": r["fixed"] + r2["fixed"], "after": r2["after"], "left": r2["left"], "afterReport": r2["afterReport"]}
        for x in (tmp, re.sub(r"\.html?$", "", tmp) + ".diff"):
            try:
                if os.path.exists(x): os.remove(x)
            except OSError: pass   # some sandboxes forbid deleting; the scratch file is harmless
    if a.json: json.dump(r, open(a.json, "w"), ensure_ascii=False, indent=1)
    head = {"zh": ("改好了", "前后对比", "需要人来改", "错误", "警告"), "en": ("Fixed", "Before → after", "Needs a person", "errors", "warnings"),
            "ja": ("直したもの", "修正前 → 修正後", "人が直すもの", "エラー", "警告")}[a.lang]
    print(f"\n{r['out']}  ({r['diff']})\n\n{head[0]}:")
    for d in r["fixed"]: print(f"  ✓ {d}")
    b, af = r["before"], r["after"]
    print(f"\n{head[1]}: {b['error']} {head[3]} · {b['warn']} {head[4]}  →  {af['error']} {head[3]} · {af['warn']} {head[4]}")
    if r["left"]:
        print(f"\n{head[2]}:")
        for x in r["left"]: print(f"  · {x['what']}" + (f" — {x['why']}" if x["why"] else ""))


if __name__ == "__main__":
    main()
