"""Sings one shanty with ACE-Step 1.5, following a guide track that carries the tune. Run inside the model's own folder:
   uv run --no-sync python <repo>/tools/shanties/sing.py <song.json> <guide.wav> <outdir> [seed[@strength] ...]   strength from 0 to 1 is how closely it keeps to the guide, and `free` sings without it
See docs/SHANTIES.md for the model, its version and its licence."""
import json, os, sys, time
sys.path.insert(0, os.getcwd())
import acestep.model_downloader as fetch
fetch.MAIN_MODEL_COMPONENTS = [c for c in fetch.MAIN_MODEL_COMPONENTS if "lm" not in c.lower()]  # a cover needs no language model: do not fetch 3.7 GB for it
import acestep.models.mlx.dit_convert as convert
import mlx.core as mx, mlx.nn as nn, numpy as np, torch

def pack(pt, mlx):
    """The model's own loader keeps two copies, one of them at 32 bits: 13 GB, which stalls a 16 GB Mac. Move one tensor at a time instead, and pack to 8 bits: 2.5 GB."""
    weights = []
    for key, value in pt.decoder.state_dict(keep_vars=True).items():
        if "rotary_emb" in key: continue
        v = value.detach().cpu().float().numpy()
        if key.startswith("proj_in.1."): key, v = key.replace("proj_in.1.", "proj_in."), v.swapaxes(1, 2) if key.endswith("weight") else v
        elif key.startswith("proj_out.1."): key, v = key.replace("proj_out.1.", "proj_out."), v.transpose(1, 2, 0) if key.endswith("weight") else v
        a = mx.array(v).astype(mx.float16); mx.eval(a); weights.append((key, a)); value.data = torch.empty(0, device=value.device, dtype=value.dtype)
    torch.mps.empty_cache()
    mlx.load_weights(weights); weights.clear()
    nn.quantize(mlx, group_size=64, bits=8, class_predicate=lambda _, m: isinstance(m, nn.Linear) and m.weight.shape[-1] % 64 == 0 and m.weight.size > 100_000)
    for _, m in mlx.named_modules():
        if isinstance(m, nn.QuantizedLinear): mx.eval(m.parameters())
    mx.eval(mlx.parameters()); mx.clear_cache()
convert.convert_and_load = pack
mx.set_cache_limit(1 << 30)
from acestep.handler import AceStepHandler
from acestep.inference import GenerationConfig, GenerationParams, generate_music

song, guide, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
takes = [(int(a.split("@")[0]), (a.split("@") + [str(song["strength"])])[1]) for a in sys.argv[4:]] or [(song["seed"], str(song["strength"]))]
model = os.environ.get("MODEL", song.get("model", "acestep-v15-turbo"))
t = time.time()
dit = AceStepHandler()
said, ok = dit.initialize_service(project_root=os.getcwd(), config_path=model, device="auto", offload_to_cpu=False)
if not ok: sys.exit(said)
print(f"loaded in {time.time() - t:.0f} s, most memory {mx.get_peak_memory() / 1e9:.1f} GB", flush=True)
for seed, how in takes:
    t = time.time()
    cover = how != "free"
    p = GenerationParams(task_type="cover" if cover else "text2music", src_audio=guide if cover else None, audio_cover_strength=float(how) if cover else 1.0, thinking=False,
        caption=song["caption"], lyrics=song["lyrics"], bpm=song["bpm"], keyscale=song["key"], timesignature=song.get("time", "4"), vocal_language="en",
        duration=song["beats"] * song["beat"], inference_steps=int(os.environ.get("STEPS", 8)), guidance_scale=float(os.environ.get("GUIDE", 1.0)), seed=seed)
    r = generate_music(dit, None, p, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[seed], audio_format="wav"), save_dir=out)
    if not r.success: sys.exit(r.error)
    to = f"{out}/{os.path.basename(sys.argv[1])[:-5]}-{model.split('-')[-1]}-{how}-{seed}.wav"
    os.replace(r.audios[0]["path"], to)
    print(f"{to} in {time.time() - t:.0f} s, most memory {mx.get_peak_memory() / 1e9:.1f} GB", flush=True)
