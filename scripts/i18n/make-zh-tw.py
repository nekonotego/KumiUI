"""Regenerate src/check/i18n/locales/zh-TW.json from the Simplified Chinese tables (OpenCC s2twp, Taiwan terms).
   pip install opencc-python-reimplemented;  npx tsx scripts/i18n/export.ts zh /tmp/i18n-zh.json;  python3 scripts/i18n/make-zh-tw.py
   Keys added by hand to zh-TW.json (e.g. person.business) are kept."""
import json, sys
from opencc import OpenCC
src = sys.argv[1] if len(sys.argv) > 1 else "/tmp/i18n-zh.json"
out = "src/check/i18n/locales/zh-TW.json"
cc = OpenCC("s2twp")
TERMS = [("讀屏軟體", "螢幕閱讀器"), ("讀屏使用者", "螢幕閱讀器使用者"), ("讀屏", "螢幕閱讀器"), ("郵箱", "電子郵件"), ("佈局", "版面")]
def conv(x):
    if isinstance(x, str):
        s = cc.convert(x)
        for a, b in TERMS: s = s.replace(a, b)
        return s
    if isinstance(x, list): return [conv(i) for i in x]
    return {k: conv(v) for k, v in x.items()}
new = conv(json.load(open(src)))
try: old = json.load(open(out))
except Exception: old = {}
for ns, table in old.items():
    for k, v in (table.items() if isinstance(table, dict) else []):
        new.setdefault(ns, {}).setdefault(k, v)
json.dump(new, open(out, "w"), ensure_ascii=False, indent=1)
print(out)
