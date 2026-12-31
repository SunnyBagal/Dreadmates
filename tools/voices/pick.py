"""Proposes which takes belong together: each pirate one person, whether talking, calling or screaming, and all of them as far apart as they can be.
   ~/dreadmates-speech/.venv/bin/python -I tools/voices/pick.py <takes folder>      after check.py and differ.py. Prints, and with `write` as well puts it in chosen.json, where it can be changed by hand."""
import itertools, json, os, re, sys
import numpy as np
takes = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); cast = json.load(open(f"{HERE}/cast.json"))
heard, ears = json.load(open(f"{takes}/heard.json")), json.load(open(f"{takes}/ears.json"))
mean = np.mean(list(ears.values()), 0); ear = {k: (lambda v: v / np.linalg.norm(v))(np.array(e) - mean) for k, e in ears.items()}
no = set(json.load(open(f"{HERE}/vetoed.json"))) if os.path.exists(f"{HERE}/vetoed.json") else set()
like = lambda a, b: float(ear[a] @ ear[b]); tone = lambda n: np.log2(max(60, heard[n]["pitch"][1])) if n in heard else 7
def of(who, line, words=0.97, least=1):
    l = sorted((n for n in ear if re.match(rf"{who}-{line}-0-\d+$", n) and n not in no), key=lambda n: -heard.get(n, {"right": 1})["right"]); good = [n for n in l if heard.get(n, {"right": 1})["right"] >= words]
    return good if len(good) >= least else l[:least]
sets = {}
for who, c in cast.items():
    # The two best screams of each kind that are clearly understood, hard enough, and still sound like the one who calls.
    def scream(line, s): return sorted(of(who, line, 0.92, 2), key=lambda n: -(like(n, s) + 0.02 * heard[n]["shout"] + (0 if heard[n]["long"] > 1.05 else -0.25) - (0.4 if heard[n]["long"] > 3 else 0)))[:2] if line in c["lines"] else []
    sets[who] = [dict(ref=r, shout=s, ult=scream("ult", s), foe=scream("foe", s)) for r in of(who, "ref", 0.9) for s in of(who, "shout", 0.95)]
def own(v): return 1.2 * like(v["ref"], v["shout"]) + 0.5 * sum(like(v["shout"], u) for u in v["ult"] + v["foe"]) / max(1, len(v["ult"] + v["foe"]))
def same(a, b):
    k = like(a["ref"], b["ref"]) + like(a["shout"], b["shout"]) - 0.5 * min(1, abs(tone(a["ref"]) - tone(b["ref"])))
    if a["ult"] and b["ult"]: k += like(a["ult"][0], b["ult"][0]) - 0.5 * min(1, abs(tone(a["ult"][0]) - tone(b["ult"][0])))
    return k
now = {w: s[0] for w, s in sets.items()}
for _ in range(12):
    for w in now: now[w] = max(sets[w], key=lambda v: own(v) - 0.45 * sum(same(v, now[o]) for o in now if o != w))
names = list(now)
for w in names: v = now[w]; print(f"{w:8}", v["ref"].split("-")[-1], v["shout"].split("-")[-1], [u.split("-")[-1] for u in v["ult"]], [u.split("-")[-1] for u in v["foe"]], f"own voice {like(v['ref'], v['shout']):.2f}, pitch", heard.get(v["ref"], {}).get("pitch"), "| closest", max(((round(like(v["ref"], now[o]["ref"]), 2), o) for o in names if o != w)), "| screaming", max(((round(like(v["ult"][0], now[o]["ult"][0]), 2), o) for o in names if o != w and now[o]["ult"]), default="") if v["ult"] else "")
if "write" in sys.argv:
    p = f"{HERE}/chosen.json"; d = json.load(open(p)) if os.path.exists(p) else {"refs": {}}
    for w, v in now.items(): d["refs"][w] = dict(ref=v["ref"], shout=v["shout"]); d.setdefault(w, {}); (d[w].update(ult=v["ult"], foe=v["foe"]) if v["ult"] else None)
    s = json.dumps(d, indent=1); open(p, "w").write(re.sub(r"\[\s*([^\]]*?)\s*\]", lambda m: "[" + re.sub(r"\s*\n\s*", " ", m[1]) + "]", s) + "\n")
