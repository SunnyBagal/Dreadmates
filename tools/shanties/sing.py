"""Sings one shanty with ACE-Step 1.5, following a guide track that carries the tune. Run inside the model's own folder:
   uv run --no-sync python <repo>/tools/shanties/sing.py <song.json> <guide.wav> <outdir> [seed ...]
See docs/SHANTIES.md for the model, its version and its licence."""
import json, os, sys, time
sys.path.insert(0, os.getcwd())
import acestep.model_downloader as fetch
fetch.MAIN_MODEL_COMPONENTS = [c for c in fetch.MAIN_MODEL_COMPONENTS if "lm" not in c.lower()]  # a cover needs no language model: do not fetch 3.7 GB for it
from acestep.handler import AceStepHandler
from acestep.inference import GenerationConfig, GenerationParams, generate_music

song, guide, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
seeds = [int(s) for s in sys.argv[4:]] or [song["seed"]]
model = os.environ.get("MODEL", song.get("model", "acestep-v15-turbo"))
strength = float(os.environ.get("STRENGTH", song["strength"]))
t = time.time()
dit = AceStepHandler()
said, ok = dit.initialize_service(project_root=os.getcwd(), config_path=model, device="auto", offload_to_cpu=False)
if not ok: sys.exit(said)
print(f"loaded in {time.time() - t:.0f} s", flush=True)
for seed in seeds:
    t = time.time()
    cover = guide != "none"
    p = GenerationParams(task_type="cover" if cover else "text2music", src_audio=guide if cover else None, audio_cover_strength=strength, thinking=False,
        caption=song["caption"], lyrics=song["lyrics"], bpm=song["bpm"], keyscale=song["key"], timesignature=song.get("time", "4"), vocal_language="en",
        duration=song["beats"] * song["beat"], inference_steps=int(os.environ.get("STEPS", 8)), guidance_scale=float(os.environ.get("GUIDE", 1.0)), seed=seed)
    r = generate_music(dit, None, p, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[seed], audio_format="wav"), save_dir=out)
    if not r.success: sys.exit(r.error)
    to = f"{out}/{os.path.basename(sys.argv[1])[:-5]}-{model.split('-')[-1]}-{strength}-{seed}{'' if cover else '-free'}.wav"
    os.replace(r.audios[0]["path"], to)
    print(f"{to} in {time.time() - t:.0f} s", flush=True)
