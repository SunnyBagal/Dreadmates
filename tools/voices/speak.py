"""Speaks a list of lines with Qwen3-TTS, on this computer alone. Run it in the voices' own folder:
   tools/turn.sh model ~/dreadmates-speech/.venv/bin/python -I tools/voices/speak.py <model folder> <jobs.json> <outdir>
   A job is {"name", "text", "seed", "instruct"} for the model that makes a voice from words, or {"name", "text", "seed", "ref", "ref_text"} for the one
   that goes on in a voice we made before. What is there already is not made again, so a run that was cut short can go on."""
import json, os, sys, time
import mlx.core as mx, numpy as np, soundfile as sf
from mlx_audio.tts.utils import load_model

folder, jobs, out = sys.argv[1], json.load(open(sys.argv[2])), sys.argv[3]
os.makedirs(out, exist_ok=True)
jobs = [j for j in jobs if not os.path.exists(f"{out}/{j['name']}.wav")]
if not jobs: sys.exit("nothing to do")
mx.set_cache_limit(300 << 20)  # What is not in use goes back to the Mac.
began = time.time(); model = load_model(folder); print(f"loaded in {time.time() - began:.0f} s", flush=True)
for j in jobs:
    # Others wait for the Mac as well. Four minutes, then somebody else's turn: 3 means there is more to do.
    if time.time() - began > 240: sys.exit(3)
    t = time.time(); mx.random.seed(j["seed"])
    # No line of ours is longer than 12 seconds. A take that runs on is a take gone wrong.
    more = dict(max_tokens=j.get("max", 150), temperature=j.get("temperature", 0.9))
    if "instruct" in j: parts = model.generate_voice_design(text=j["text"], instruct=j["instruct"], language="English", **more)
    else: parts = model.generate(text=j["text"], ref_audio=j["ref"], ref_text=j["ref_text"], lang_code="English", **more)
    y = np.concatenate([np.array(p.audio, dtype=np.float32).reshape(-1) for p in parts])
    sf.write(f"{out}/{j['name']}.part.wav", y, model.sample_rate); os.rename(f"{out}/{j['name']}.part.wav", f"{out}/{j['name']}.wav")
    print(f"{j['name']}: {len(y) / model.sample_rate:.1f} s of speech in {time.time() - t:.1f} s, {mx.get_peak_memory() / 1e9:.1f} GB at most", flush=True)
    mx.clear_cache()
