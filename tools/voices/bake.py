"""Cuts the chosen takes, gives them their loudness and grit, and packs them for the game.
   ~/dreadmates-speech/.venv/bin/python -I tools/voices/bake.py <takes folder,another> [<folder for the owner's page>]
   Reads tools/voices/cast.json (the words) and chosen.json (which take of each line, in the order they may be heard). Writes client/public/voices/*.mp3 and client/src/voicebook.ts.
   All the ultimates lie in shouts.mp3, which is fetched first. The rest is one file for each pirate, fetched only when that pirate is about."""
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, "..", "..")
RATE, GAP = 24000, 0.1
# Kilobits a second: the screams carry through everything and get more. All together must stay under 3 MB.
SCREAM, TALK = 56, 40
takes, page = sys.argv[1].split(","), sys.argv[2] if len(sys.argv) > 2 else None
cast = json.load(open(f"{HERE}/cast.json")); chosen = json.load(open(f"{HERE}/chosen.json"))
CALLS = ["left", "right", "ahead", "behind", "two", "monster", "storm", "tornado", "land", "treasure"]

def band(y, kind, hz, order=2): return sosfilt(butter(order, hz, kind, fs=RATE, output="sos"), y)
def loud(y):
    """Loudness of the spoken part, in dB."""
    n = 480; k = len(y) // n; r = np.sqrt(np.mean(y[: k * n].reshape(k, n) ** 2, axis=1)); live = r > r.max() * 0.1
    return 20 * np.log10(np.sqrt(np.mean(r[live] ** 2)) + 1e-9)
def trim(y):
    n = 240; k = len(y) // n; r = np.sqrt(np.mean(y[: k * n].reshape(k, n) ** 2, axis=1)); on = np.flatnonzero(r > r.max() * 0.025)
    a, b = max(0, on[0] * n - 480), min(len(y), (on[-1] + 1) * n + 1900); y = y[a:b].copy()
    y[:120] *= np.linspace(0, 1, 120); y[-1200:] *= np.linspace(1, 0, 1200) ** 2
    return y
def squeeze(y, over, ratio, back=0.09):
    """An even level: whatever rises over `over` dB is held down, and lets go slowly."""
    n = 120; pad = np.pad(y, (0, -len(y) % n)); r = np.abs(pad).reshape(-1, n).max(1); db = 20 * np.log10(r + 1e-6); want = np.where(db > over, (over - db) * (1 - 1 / ratio), 0.0)
    g, out, slow = 0.0, [], np.exp(-n / RATE / back)
    for w in want: g = w if w < g else w + (g - w) * slow; out.append(g)
    return y * np.interp(np.arange(len(y)), np.arange(len(out)) * n, 10 ** (np.array(out) / 20))
def grit(y, drive, dry): return y * dry + np.tanh(y * drive) / np.tanh(drive) * (1 - dry)
def far(y, much):
    """The far side of the ship sends a scream back, twice, duller each time: it is outdoors, and it is big."""
    out = np.pad(y, (0, int(RATE * 0.34))); d = band(y, "lowpass", 2600)
    for s, g in ((0.085, 1), (0.19, 0.55)): i = int(RATE * s); out[i:i + len(d)] += d[: len(out) - i] * much * g; d = band(d, "lowpass", 1700)
    return out
def level(y, want, top=0.88):
    for _ in range(4): y = y * 10 ** ((want - loud(y)) / 20); y = np.tanh(y / top * 0.9) * top if np.abs(y).max() > top else y
    return y * min(1, top / np.abs(y).max())
def dress(y, line):
    y = band(trim(y), "highpass", 85); y = y / np.abs(y).max()
    if line in ("ult", "foe"):
        # Between 2 and 5 kHz is where a scream cuts through guns and sea.
        y = squeeze(y, -14, 4); y = y + band(y, "bandpass", [1900, 5200]) * (0.7 if line == "ult" else 0.95); y = y / np.abs(y).max()
        # Ours is clear. An enemy's is harder: torn, thinner below, and with more of the sea behind it.
        y = far(grit(y, 2.2, 0.55), 0.13) if line == "ult" else far(band(grit(y, 5.5, 0.25), "highpass", 230), 0.24)
        return level(y, -10.5)
    if line in CALLS: y = squeeze(y, -16, 3); y = y + band(y, "bandpass", [1900, 5200]) * 0.35; return level(y / np.abs(y).max(), -14)
    return level(squeeze(y, -18, 2.5), -17)

def load(name):
    y, sr = sf.read(next(p for t in takes if os.path.exists(p := f"{t}/{name}.wav")), dtype="float32"); y = y if y.ndim == 1 else y.mean(1)
    return y if sr == RATE else resample_poly(y, RATE, sr)
def pack(name, parts, kbit):
    """Lays the parts end to end with a little silence between them, and writes one small file."""
    out = f"{ROOT}/client/public/voices/{name}.mp3"
    with tempfile.NamedTemporaryFile(suffix=".wav") as t:
        sf.write(t.name, np.concatenate(parts), RATE); subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", t.name, "-ac", "1", "-ar", str(RATE), "-b:a", f"{kbit}k", "-map_metadata", "-1", out], check=True)
    return os.path.getsize(out)

os.makedirs(f"{ROOT}/client/public/voices", exist_ok=True)
if page: os.makedirs(f"{page}/takes", exist_ok=True)
gap = np.zeros(int(RATE * GAP), dtype=np.float32); shouts, at_s, book, total, sheet = [gap], GAP, {}, 0, []
for who, c in cast.items():
    mine, at, lines = [gap], GAP, {}
    for line, texts in c["lines"].items():
        for name in chosen.get(who, {}).get(line, []):
            y = dress(load(name), line).astype(np.float32); long = len(y) / RATE
            if page: sf.write(f"{page}/takes/{name}.wav", y, RATE); sheet.append(dict(who=who, line=line, name=name, text=texts[int(name.split("-")[2]) if len(name.split("-")) > 3 else 0]))
            if line in ("ult", "foe"): shouts += [y, gap]; begin, at_s = at_s, at_s + long + GAP
            else: mine += [y, gap]; begin, at = at, at + long + GAP
            lines.setdefault(line, []).append([round(begin, 3), round(begin + long, 3)])
    if len(mine) > 1: total += pack(who, mine, TALK)
    if lines: book[c["hero"]] = (who, lines)
if len(shouts) > 1: total += pack("shouts", shouts, SCREAM)
ts = open(f"{ROOT}/client/src/voicebook.ts").read()
rows = "\n".join(f"  {h}: {{ file: '{w}', lines: {{ " + ", ".join(f"{k}: {json.dumps(v)}" for k, v in l.items()) + " } }," for h, (w, l) in sorted(book.items()))
words = "\n".join(f"  {c['hero']}: {{ " + ", ".join(f"{k}: {json.dumps(c['lines'][k][0])}" for k in CALLS if k in c["lines"]) + " }," for c in cast.values())
ts = re.sub(r"(export const BOOK.*?= \{\n).*?(\n?\};)", lambda m: m[1] + rows + "\n};", ts, flags=re.S); ts = re.sub(r"(export const WORDS.*?= \{\n).*?(\n?\};)", lambda m: m[1] + words + "\n};", ts, flags=re.S)
open(f"{ROOT}/client/src/voicebook.ts", "w").write(ts)
if page: json.dump(sheet, open(f"{page}/sheet.json", "w"), ensure_ascii=False)
print(f"{total / 1e6:.2f} MB in {len(book) + 1} files")
