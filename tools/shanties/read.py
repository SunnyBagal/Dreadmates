"""First half of singing a shanty: ACE-Step 1.5 reads the words and listens to the guide tune, and writes down what it understood.
Run inside the model's own folder:  uv run --no-sync python <repo>/tools/shanties/read.py <song.json> <guide.wav> <out.npz>
The other half is sing.py. They are apart because the whole model at once stalls a 16 GB Mac. See docs/SHANTIES.md."""
import json, os, sys, time
sys.path.insert(0, os.getcwd())
import numpy as np, torch
import acestep.model_downloader as fetch
fetch.MAIN_MODEL_COMPONENTS = [c for c in fetch.MAIN_MODEL_COMPONENTS if "lm" not in c.lower()]  # a cover needs no language model: do not fetch 3.7 GB for it
import acestep.core.generation.handler.diffusion as diffusion
import acestep.core.generation.handler.init_service_loader as loader
from acestep.core.generation.handler.mlx_dit_init import MlxDitInitMixin
from acestep.handler import AceStepHandler
from acestep.inference import GenerationConfig, GenerationParams, generate_music

start = time.time()
song, guide, out = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
was = loader.AutoModel
class Lean:
    """The part that sings is two thirds of the model and is not needed here."""
    @staticmethod
    def from_pretrained(*a, **k):
        m = was.from_pretrained(*a, **k)
        if hasattr(m, "decoder"): m.decoder = torch.nn.Identity()
        return m
loader.AutoModel = Lean
def none(self, compile_model=False): self.mlx_decoder, self.use_mlx_dit, self.mlx_dit_compiled = object(), True, False; return True
MlxDitInitMixin._init_mlx_dit = none
def keep(**k):
    np.savez(out, **{n: v for n, v in k.items() if isinstance(v, np.ndarray)}, shape=np.array(k["src_latents_shape"]), rest=json.dumps({n: v for n, v in k.items() if isinstance(v, (int, float, str, bool, list)) or v is None}))
    print(f"{out} in {time.time() - start:.0f} s", flush=True); os._exit(0)
diffusion.mlx_generate_diffusion = keep
dit = AceStepHandler()
said, ok = dit.initialize_service(project_root=os.getcwd(), config_path=song.get("model", "acestep-v15-turbo"), device="auto", offload_to_cpu=False)
if not ok: sys.exit(said)
print(f"loaded in {time.time() - start:.0f} s", flush=True)
# Any strength between 0 and 1 makes it write down both ways of understanding, with the guide and without. sing.py chooses how long to use each.
p = GenerationParams(task_type="cover", src_audio=guide, audio_cover_strength=0.5, thinking=False, caption=song["caption"], lyrics=song["lyrics"], bpm=song["bpm"], keyscale=song["key"],
    timesignature=song.get("time", "4"), vocal_language="en", duration=song["beats"] * song["beat"], inference_steps=8, guidance_scale=1.0, seed=1)
r = generate_music(dit, None, p, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[1], audio_format="wav"), save_dir="/tmp")
sys.exit(r.error or "nothing was written")
