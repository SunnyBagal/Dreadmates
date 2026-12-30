"""Second half: sings what read.py wrote down, once for each seed.
Run inside the model's own folder:  uv run --no-sync python <repo>/tools/shanties/sing.py <song.npz> <outdir> <seed@strength> ...
Strength from 0 to 1 is for how much of the work it keeps to the guide tune. Needs about 4 GB, where the model's own way needs 13: its singer is packed to 8 bits, once, beside the weights."""
import json, math, os, sys, time
from types import SimpleNamespace
sys.path.insert(0, os.getcwd())
import mlx.core as mx, mlx.nn as nn, numpy as np, soundfile
from diffusers.models import AutoencoderOobleck
from acestep.models.mlx.dit_generate import mlx_generate_diffusion
from acestep.models.mlx.dit_model import MLXDiTDecoder
from acestep.models.mlx.vae_convert import convert_and_load
from acestep.models.mlx.vae_model import MLXAutoEncoderOobleck

start = time.time(); mx.set_cache_limit(1 << 28)
MODEL = os.environ.get("MODEL", "acestep-v15-turbo"); home = f"checkpoints/{MODEL}"; packed = f"checkpoints/{MODEL}-8bit.safetensors"
def pack(m):
    nn.quantize(m, group_size=64, bits=8, class_predicate=lambda _, x: isinstance(x, nn.Linear) and x.weight.shape[-1] % 64 == 0 and x.weight.size > 100_000)
def singer():
    config = json.load(open(f"{home}/config.json")); n = config["num_hidden_layers"]
    config.setdefault("layer_types", ["sliding_attention" if (i + 1) % 2 else "full_attention" for i in range(n)])
    m = MLXDiTDecoder.from_config(SimpleNamespace(**config))
    if not os.path.exists(packed):
        w = []
        for k, v in mx.load(f"{home}/model.safetensors").items():
            if not k.startswith("decoder.") or "rotary_emb" in k: continue
            k = k[8:]
            if k.startswith("proj_in.1."): k = k.replace("proj_in.1.", "proj_in."); v = v.swapaxes(1, 2) if k.endswith("weight") else v
            elif k.startswith("proj_out.1."): k = k.replace("proj_out.1.", "proj_out."); v = v.transpose(1, 2, 0) if k.endswith("weight") else v
            w.append((k, v))
        m.load_weights(w); w.clear(); pack(m)
        from mlx.utils import tree_flatten
        # One at a time, so that only one tensor is ever held unpacked.
        flat = dict(tree_flatten(m.parameters()))
        for v in flat.values(): mx.eval(v); mx.clear_cache()
        mx.save_safetensors(packed + ".tmp.safetensors", flat); os.replace(packed + ".tmp.safetensors", packed); del flat
        m = MLXDiTDecoder.from_config(SimpleNamespace(**config))
    pack(m); m.load_weights(packed); mx.eval(m.parameters()); m.materialize_static_buffers(); mx.clear_cache()
    return m

def say(vae, z):
    """From the model's shorthand to sound, two seconds at a time: each piece hears a little of its neighbours, and only its middle is kept."""
    parts, core, over = [], 24, 16
    for at in range(0, z.shape[1], core):
        a, b = max(0, at - over), min(z.shape[1], at + core + over); x = vae.decode(z[:, a:b, :]); hop = x.shape[1] // (b - a); x = x[:, (at - a) * hop:(min(at + core, z.shape[1]) - a) * hop, :]
        mx.eval(x); parts.append(np.array(x)); mx.clear_cache()
    return np.concatenate(parts, axis=1)[0]
if __name__ == "__main__":
    src, out = sys.argv[1], sys.argv[2]; z = np.load(src); rest = json.loads(str(z["rest"])); arrays = {k: z[k] for k in z.files if k not in ("shape", "rest")}
    dit = singer(); print(f"singer ready in {time.time() - start:.0f} s, {mx.get_active_memory() / 1e9:.1f} GB", flush=True)
    pt = AutoencoderOobleck.from_pretrained("checkpoints/vae"); vae = MLXAutoEncoderOobleck.from_pytorch_config(pt); convert_and_load(pt, vae); del pt
    for a in sys.argv[3:]:
        mx.reset_peak_memory(); t = time.time(); seed, how = a.split("@")
        got = mlx_generate_diffusion(dit, **arrays, src_latents_shape=tuple(int(x) for x in z["shape"]), **{**rest, "seed": int(seed), "audio_cover_strength": float(how), "disable_tqdm": False})
        thought = mx.get_peak_memory() / 1e9; mx.reset_peak_memory(); sound = say(vae, mx.array(got["target_latents"]))
        to = f"{out}/{os.path.basename(src)[:-4]}-{how}-{seed}.wav"; soundfile.write(to, sound / max(1, abs(sound).max()), 48000)
        print(f"{to} in {time.time() - t:.0f} s ({got['time_costs']['diffusion_per_step_time_cost']:.1f} s a step), most memory {thought:.1f} GB singing, {mx.get_peak_memory() / 1e9:.1f} GB making it sound", flush=True)
