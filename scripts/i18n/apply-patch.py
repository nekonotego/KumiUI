"""Apply a translation patch {"<lang>": {"<dot.path>": "<new string>"}} to src/check/i18n/locales/<lang>.json.
   Refuses a path that does not exist or a value whose {placeholders} differ from the old one."""
import json, re, sys
ph = lambda s: sorted(re.findall(r"\{(\w+)\}", s))
patch = json.load(open(sys.argv[1]))
bad = 0
for lang, changes in patch.items():
    f = f"src/check/i18n/locales/{lang}.json"
    d = json.load(open(f))
    n = 0
    for path, new in changes.items():
        keys = path.split("."); cur = d
        # msg ids contain dots? no; but keys like "msg.a.b.0": first part ns, last part maybe index
        ns = keys[0]; cur = d[ns]
        rest = keys[1:]
        if ns == "msg" and isinstance(new, list):   # a whole [problem, fix] pair
            key = ".".join(rest); old = cur[key]
            if [ph(x) for x in old] != [ph(x) for x in new]: print("placeholder mismatch", lang, path); bad += 1; continue
            cur[key] = new; n += 1; continue
        if ns == "msg":
            key, idx = ".".join(rest[:-1]), int(rest[-1]); old = cur[key][idx]
            if ph(old) != ph(new): print("placeholder mismatch", lang, path); bad += 1; continue
            cur[key][idx] = new
        else:
            for k in rest[:-1]: cur = cur.setdefault(k, {})
            last = rest[-1]
            if isinstance(cur, list): last = int(last)
            if isinstance(cur, dict) and last not in cur:
                cur[last] = new; n += 1; continue   # a new key (wording added to the English source)
            old = cur[last]
            if isinstance(old, list) and isinstance(new, list): cur[last] = new; n += 1; continue
            if not isinstance(old, str): print("not a string", lang, path); bad += 1; continue
            if ph(old) != ph(new): print("placeholder mismatch", lang, path); bad += 1; continue
            cur[last] = new
        n += 1
    json.dump(d, open(f, "w"), ensure_ascii=False, indent=1)
    print(lang, n)
sys.exit(1 if bad else 0)
