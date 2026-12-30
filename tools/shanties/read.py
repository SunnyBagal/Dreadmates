"""First half of singing a shanty: ACE-Step 1.5 reads the words and listens to the guide tune, and writes down what it understood.
Run inside the model's own folder:  uv run --no-sync python <repo>/tools/shanties/read.py <song.json> <guide.wav> <out.npz>
The other half is sing.py. They are apart because the whole model at once stalls a 16 GB Mac. See docs/SHANTIES.md."""
import json, os, shutil, struct, sys, time
sys.path.insert(0, os.getcwd())
import mlx.core as mx, numpy as np, torch
import acestep.model_downloader as fetch
fetch.MAIN_MODEL_COMPONENTS = [c for c in fetch.MAIN_MODEL_COMPONENTS if "lm" not in c.lower()]  # a cover needs no language model: do not fetch 3.7 GB for it
import acestep.core.generation.handler.diffusion as diffusion
import transformers
from transformers.dynamic_module_utils import get_class_from_dynamic_module
from acestep.core.generation.handler.mlx_dit_init import MlxDitInitMixin
from acestep.core.generation.handler.mlx_vae_encode_native import MlxVaeEncodeNativeMixin
from acestep.handler import AceStepHandler
from acestep.inference import GenerationConfig, GenerationParams, generate_music

start = time.time()
song, guide, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
def lean(src):
    """The part that sings is two thirds of the weights and is not needed here, and the loader reads the whole file. So copy the rest to a file of its own, once, a piece at a time."""
    to = src.rstrip("/") + "-read"
    if os.path.exists(f"{to}/model.safetensors"): return to
    os.makedirs(to, exist_ok=True)
    for f in os.listdir(src):
        if f != "model.safetensors" and os.path.isfile(f"{src}/{f}"): shutil.copy(f"{src}/{f}", to)
    with open(f"{src}/model.safetensors", "rb") as r, open(f"{to}/part", "wb") as w:
        n = struct.unpack("<Q", r.read(8))[0]; head = json.loads(r.read(n)); new, at = {"__metadata__": head.get("__metadata__", {"format": "pt"})}, 0
        keep = sorted((k for k in head if k != "__metadata__" and not k.startswith("decoder.")), key=lambda k: head[k]["data_offsets"][0])
        for k in keep: a, b = head[k]["data_offsets"]; new[k] = {**head[k], "data_offsets": [at, at + b - a]}; at += b - a
        h = json.dumps(new).encode(); h += b" " * (-len(h) % 8); w.write(struct.pack("<Q", len(h)) + h)
        for k in keep:
            a, b = head[k]["data_offsets"]; r.seek(8 + n + a); left = b - a
            while left: x = r.read(min(left, 1 << 24)); w.write(x); left -= len(x)
    os.replace(f"{to}/part", f"{to}/model.safetensors")
    return to
class Silent(torch.nn.Module):
    def __init__(self, *a, **k): super().__init__()
was = transformers.AutoModel
class Lean:
    @staticmethod
    def from_pretrained(path, **k):
        k["dtype"] = torch.bfloat16
        if "Embedding" in str(path): return was.from_pretrained(path, **k)
        home = lean(str(path)); c = get_class_from_dynamic_module("modeling_acestep_v15_turbo.AceStepConditionGenerationModel", home)
        sys.modules[c.__module__].AceStepDiTModel = Silent; k.pop("trust_remote_code", None)
        return c.from_pretrained(home, **k)
transformers.AutoModel = Lean
class Small(AceStepHandler):
    """On a Mac the model is unpacked to 32 bits, twice the size it is stored at. Keep it at 16."""
    dtype = property(lambda self: torch.bfloat16, lambda self, v: None)
mx.set_cache_limit(1 << 28)
def hear(self, sound, pbar=None, encode_fn=None):
    """Listen to the guide six seconds at a time, not thirty: a second of sound takes some 200 MB on its way in."""
    fn, parts, hop, core, over = encode_fn or self._resolve_mlx_encode_fn(), [], 1920, 48000 * 4, 48000
    for at in range(0, sound.shape[1], core):
        a, b = max(0, at - over), min(sound.shape[1], at + core + over); x = fn(sound[:, a:b, :]); x = x[:, (at - a) // hop:(min(at + core, sound.shape[1]) - a) // hop, :]
        mx.eval(x); parts.append(np.array(x)); mx.clear_cache()
    return mx.array(np.concatenate(parts, axis=1))
MlxVaeEncodeNativeMixin._mlx_encode_single = hear
def none(self, compile_model=False): self.mlx_decoder, self.use_mlx_dit, self.mlx_dit_compiled = object(), True, False; return True
MlxDitInitMixin._init_mlx_dit = none
def keep(**k):
    np.savez(out, **{n: v for n, v in k.items() if isinstance(v, np.ndarray)}, shape=np.array(k["src_latents_shape"]), rest=json.dumps({n: v for n, v in k.items() if isinstance(v, (int, float, str, bool, list)) or v is None}))
    print(f"{out} in {time.time() - start:.0f} s", flush=True); os._exit(0)
diffusion.mlx_generate_diffusion = keep
dit = Small()
said, ok = dit.initialize_service(project_root=os.getcwd(), config_path=song.get("model", "acestep-v15-turbo"), device="auto", offload_to_cpu=False)
if not ok: sys.exit(said)
print(f"loaded in {time.time() - start:.0f} s", flush=True)
# Any strength between 0 and 1 makes it write down both ways of understanding, with the guide and without. sing.py chooses how long to use each.
p = GenerationParams(task_type="cover", src_audio=guide, audio_cover_strength=0.5, thinking=False, caption=song["caption"], lyrics=song["lyrics"], bpm=song["bpm"], keyscale=song["key"],
    timesignature=song.get("time", "4"), vocal_language="en", duration=song["beats"] * song["beat"], inference_steps=8, guidance_scale=1.0, shift=3.0, seed=1)
r = generate_music(dit, None, p, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[1], audio_format="wav"), save_dir="/tmp")
sys.exit(r.error or "nothing was written")
