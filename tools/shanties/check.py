"""Measures sung takes, since nobody at the desk can hear: words against the lyrics, pitch of the voices, and beat against the grid.
   ~/dreadmates-voices/ears/.venv/bin/python tools/shanties/check.py <song.json> <take.wav> ..."""
import difflib, json, re, sys
import librosa, mlx_whisper, numpy as np, torch
from demucs.apply import apply_model
from demucs.pretrained import get_model

def words(s): return re.findall(r"[a-z']+", re.sub(r"\[.*?\]", " ", s).lower().replace("hey", "hay").replace("hooray", "hay"))
song = json.load(open(sys.argv[1])); want = words(song["lyrics"]); split = get_model("htdemucs")
for path in sys.argv[2:]:
    y, sr = librosa.load(path, sr=44100, mono=False)
    y = np.stack([y, y]) if y.ndim == 1 else y
    with torch.no_grad(): stems = apply_model(split, torch.tensor(y)[None], device="mps" if torch.backends.mps.is_available() else "cpu")[0].cpu().numpy()
    v = stems[split.sources.index("vocals")]; mono = v.mean(0)
    heard = mlx_whisper.transcribe(librosa.resample(mono, orig_sr=44100, target_sr=16000), path_or_hf_repo="mlx-community/whisper-large-v3-turbo", language="en", condition_on_previous_text=False)
    got = words(heard["text"]); same = sum(b.size for b in difflib.SequenceMatcher(None, want, got, autojunk=False).get_matching_blocks())
    f, on, _ = librosa.pyin(librosa.resample(mono, orig_sr=44100, target_sr=16000), fmin=60, fmax=600, sr=16000, frame_length=1024)
    f = f[on]; tempo, beats = librosa.beat.beat_track(y=y.mean(0), sr=44100, start_bpm=song["bpm"], units="time")
    grid = song["beat"] / 2; off = np.angle(np.mean(np.exp(2j * np.pi * beats / grid))) / 2 / np.pi * grid; tight = abs(np.mean(np.exp(2j * np.pi * beats / grid)))
    wide = 10 * np.log10(np.mean((v[0] - v[1]) ** 2) / np.mean((v[0] + v[1]) ** 2) + 1e-9)
    print(f"\n{path}\n  words right {same}/{len(want)}, heard {len(got)}; voice pitch {np.percentile(f, 10):.0f}-{np.median(f):.0f}-{np.percentile(f, 90):.0f} Hz; tempo {float(np.atleast_1d(tempo)[0]):.1f}; beats {off * 1000:+.0f} ms off the grid, tightness {tight:.2f}; voices' sides {wide:.0f} dB; voice share {np.mean(v ** 2) / np.mean(y ** 2):.2f}")
    for s in heard["segments"]: print(f"  {s['start']:5.1f} {s['text'].strip()}")
