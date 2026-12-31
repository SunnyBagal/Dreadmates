"""Opens the packed files as the game does and looks at every take where the book says it lies: silence before it, loudness, and no clipping.
   ~/dreadmates-speech/.venv/bin/python -I tools/voices/packed.py"""
import json, os, re, subprocess
import numpy as np
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."); ts = open(f"{ROOT}/client/src/voicebook.ts").read(); bad, all_, total = 0, {}, 0
def read(f): return np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", f"{ROOT}/client/public/voices/{f}.mp3", "-f", "f32le", "-ac", "1", "-ar", "24000", "-"], capture_output=True, check=True).stdout, dtype=np.float32)
files = {}
for m in re.finditer(r"\d+: \{ file: '(\w+)', lines: \{ (.*) \} \},", ts):
    for line, spots in re.findall(r"(\w+): (\[\[.*?\]\])", m[2]):
        f = "shouts" if line in ("ult", "foe") else m[1]; y = files.setdefault(f, None); y = files[f] = read(f) if y is None else y
        for i, (a, b) in enumerate(json.loads(spots)):
            s = y[int(a * 24000):int(b * 24000)]; before = y[int((a - 0.08) * 24000):int((a - 0.02) * 24000)]; total += 1
            n = len(s) // 480; r = np.sqrt((s[: n * 480].reshape(n, 480) ** 2).mean(1)); db = 20 * np.log10(np.sqrt((r[r > r.max() * 0.1] ** 2).mean())); all_.setdefault("scream" if f == "shouts" else line, []).append(db)
            if np.abs(before).max() > 0.02 or np.abs(s).max() >= 1 or b > len(y) / 24000: bad += 1; print("look at", m[1], line, i, f"before {np.abs(before).max():.3f}, peak {np.abs(s).max():.2f}")
for k, v in all_.items(): print(f"{k:9} {len(v):3} takes, {min(v):.1f} to {max(v):.1f} dB")
print(f"{total} takes, {bad} to look at")
