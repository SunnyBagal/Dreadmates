"""How far apart the voices are, by the ear of the model itself: 1 is the same voice, 0 has nothing in common.
   tools/turn.sh model ~/dreadmates-speech/.venv/bin/python -I tools/voices/differ.py <base model folder> <takes folder> [name ...]
   Writes <takes folder>/ears.json, a list of numbers for each take, and prints for the takes named how alike each two are."""
import glob, json, os, sys
import mlx.core as mx, numpy as np, soundfile as sf
from mlx_audio.tts.utils import load_model
folder, takes, names = sys.argv[1], sys.argv[2], sys.argv[3:]
book = f"{takes}/ears.json"; ears = json.load(open(book)) if os.path.exists(book) else {}
todo = [p for p in sorted(glob.glob(f"{takes}/*.wav")) if os.path.basename(p)[:-4] not in ears]
if todo:
    mx.set_cache_limit(300 << 20); model = load_model(folder)
    for p in todo:
        y, sr = sf.read(p, dtype="float32")
        if len(y) < sr // 3: continue
        e = np.array(model.extract_speaker_embedding(mx.array(y), sr).astype(mx.float32)).reshape(-1); ears[os.path.basename(p)[:-4]] = [round(float(v), 4) for v in e / np.linalg.norm(e)]
    json.dump(ears, open(book, "w"))
print(len(ears), "takes heard")
if names:
    m = np.array([ears[n] for n in names]); m = m - np.array(list(ears.values())).mean(0) if len(ears) > 40 else m; m /= np.linalg.norm(m, axis=1, keepdims=True); d = m @ m.T
    for n, r in zip(names, d): print(f"{n:22}", " ".join(f"{v:5.2f}" for v in r))
