"""Measures spoken takes, since nobody at the desk can hear: the words against the line, how loud, clipped or not, pitch, and how much of a shout it is.
   tools/turn.sh model ~/dreadmates-voices/ears/.venv/bin/python -I tools/voices/check.py <takes folder> <jobs.json>   writes <takes folder>/heard.json"""
import difflib, json, os, re, sys, time
import librosa, mlx_whisper, numpy as np

def words(s): return re.findall(r"[a-z]+", s.lower().replace("'", ""))
folder, jobs = sys.argv[1], json.load(open(sys.argv[2])); book = f"{folder}/heard.json"
said = json.load(open(book)) if os.path.exists(book) else {}
def keep(): json.dump(said, open(book, "w"), indent=0, ensure_ascii=False)
began = time.time()
for j in jobs:
    if time.time() - began > 240: keep(); sys.exit(3)  # More to do, in another turn.
    path = f"{folder}/{j['name']}.wav"
    if j["name"] in said or not os.path.exists(path): continue
    y, sr = librosa.load(path, sr=16000)
    if len(y) < 3200 or np.abs(y).max() < 0.01: said[j["name"]] = dict(right=0, heard="(nothing)", long=len(y) / sr); continue
    # Whisper hears short cries better with a little silence round them.
    heard = mlx_whisper.transcribe(np.pad(y, 8000), path_or_hf_repo="mlx-community/whisper-large-v3-turbo", language="en", condition_on_previous_text=False)["text"].strip()
    want, got = words(j.get("want", j["text"])), words(heard)
    a, b = "".join(want), "".join(got)
    f, _, _ = librosa.pyin(y, fmin=55, fmax=900, sr=sr, frame_length=1024); f = f[~np.isnan(f)]
    level = librosa.feature.rms(y=y, frame_length=800, hop_length=200)[0]; live = level > level.max() * 0.06
    spoken = np.flatnonzero(live); power = np.abs(librosa.stft(y, n_fft=1024)) ** 2; hz = librosa.fft_frequencies(sr=sr, n_fft=1024)
    said[j["name"]] = dict(right=round(difflib.SequenceMatcher(None, a, b, autojunk=False).ratio(), 2), heard=heard, long=round((spoken[-1] - spoken[0]) * 200 / sr, 2),
        rms=round(float(20 * np.log10(np.sqrt(np.mean(level[live] ** 2)))), 1), peak=round(float(np.abs(y).max()), 2), clipped=int(np.sum(np.abs(y) > 0.995)),
        pitch=[round(float(v)) for v in np.percentile(f, [10, 50, 90])] if len(f) else [0, 0, 0],
        # A shout has its strength high up: energy from 1 to 4 kHz against that below, in dB. Talk lies near -15, a scream near 0.
        shout=round(float(10 * np.log10(power[(hz > 1000) & (hz < 4000)].sum() / power[(hz > 80) & (hz <= 1000)].sum())), 1))
    print(j["name"], json.dumps(said[j["name"]], ensure_ascii=False), flush=True)
keep()
