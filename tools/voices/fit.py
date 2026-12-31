"""Picks the small lines: of every text the take whose words a machine hears best, neither clipped nor dragging. What no take says clearly is listed, to be spoken again with other seeds.
   python3 -I tools/voices/fit.py <takes folder> [write] [clear] [redo=<jobs.json> seeds=2-3]
   Writes into chosen.json, and with `redo` a list for speak.py of the texts that want another try."""
import json, os, re, sys
takes = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); more = dict(a.split("=") for a in sys.argv[2:] if "=" in a)
cast, chosen, heard = (json.load(open(p)) for p in (f"{HERE}/cast.json", f"{HERE}/chosen.json", f"{takes}/heard.json"))
no = set(json.load(open(f"{HERE}/vetoed.json"))) if os.path.exists(f"{HERE}/vetoed.json") else set()
GOOD, again, none, n = 0.93, [], [], 0
def worth(name):
    h = heard[name]; return h["right"] - (0.5 if h["clipped"] else 0) - (0.3 if h["long"] > 4 else 0) - (0.3 if h["peak"] < 0.12 else 0)
for who, c in cast.items():
    for line, texts in c["lines"].items():
        if line in ("ult", "foe"): continue
        mine = []
        for i in range(len(texts)):
            of = [k for k in heard if re.match(rf"{who}-{line}-{i}-\d+$", k) and k not in no]; best = max(of, key=worth, default=None)
            if best is None: none.append(f"{who}-{line}-{i}")
            else: mine.append(best); n += 1
            if best is None or worth(best) < GOOD: again.append((f"{who}-{line}-{i}", texts[i], heard[best]["heard"] if best else "nothing yet", round(worth(best), 2) if best else 0))
        # With `clear`, what no take says clearly stays out as long as the pirate has another way to say it.
        good = [k for k in mine if worth(k) >= GOOD]
        chosen.setdefault(who, {})[line] = good if good and "clear" in sys.argv else mine
print(f"{n} lines have a take, {len(none)} have none; to be tried again: {len(again)}")
for a in again: print("  ", *a, sep=" | ")
if "write" in sys.argv:
    s = json.dumps(chosen, indent=1); open(f"{HERE}/chosen.json", "w").write(re.sub(r"\[\s*([^\]]*?)\s*\]", lambda m: "[" + re.sub(r"\s*\n\s*", " ", m[1]) + "]", s) + "\n")
if "redo" in more:
    want = {a[0] for a in again}; jobs = [j for j in json.load(open(more["redo"])) if re.sub(r"-\d+$", "", j["name"]) in want]
    json.dump(jobs, open(more["redo"], "w")); print(len(jobs), "takes to speak again")
