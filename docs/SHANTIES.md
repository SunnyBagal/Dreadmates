# How the shanties are sung

The band in the game is code. Sung words are not something that code can do well, so the shanties are sung by a model on our own computer and kept as small files. **State: all three are sung in the game, by the takes the owner chose. Drunken Sailor has two, turn about.**

## The model
| What | Where from | Licence |
|---|---|---|
| ACE-Step 1.5, code | github.com/ace-step/ACE-Step-1.5, commit 2e59c9d | MIT |
| Its weights: `acestep-v15-turbo`, `vae`, `Qwen3-Embedding-0.6B` | huggingface.co/ACE-Step/Ace-Step1.5, revision 19671f406d603126926c1b7e2adc169acbcade22 | MIT, as that page states |

It lives outside the repo. The language model that comes with it is not needed. No singer is named or copied, and nothing comes from any game's or band's recording: the guide is our own band playing the old tune.

## A song, step by step
Each song is one file in `tools/shanties/`: words, how it should sound, key, speed, seed and strength.
1. `node tools/shanties/guide.mjs <song> <guide.wav>` plays the tune with our band. The first Drunken Sailor guide was made at commit 2b328a9, whose band still had a sung line in it.
2. `read.py <song.json> <guide.wav> <song.npz>`, in the model's folder: it reads the words and listens to the guide.
3. `sing.py <song.npz> <folder> <seed@strength> ...`: sings it, once for each seed. 8 steps, shift 3, no extra guidance.
4. `check.py <song.json> <take.wav> ...` measures words against the lyrics, pitch, and beat, with Whisper large-v3-turbo, librosa and Demucs. It cannot tell whether a song is good. A person must listen.
5. `node tools/shanties/cut.mjs <song> <which singing: 1, 2...> <take.wav>` cuts it into parts in `client/public/songs/`. Then name every singing in the tune's `sung` in `shared/src/music.ts`.
6. `node tools/shanties/try.mjs <client port> <server port> <folder> <outdir>` tries the files in the real game: late, missing, and joining halfway.

## Memory
The model's own way of running holds the singer twice, once at 32 bits, and stalled a 16 GB computer at 41 seconds a step. So reading and singing are two programs, and the singer is packed to 8 bits. The part of the weights each half needs is all it loads, at the size it is stored, and sound goes in and out a few seconds at a time. Measured: singing peaks at 5.9 GB and takes about half a minute to 50 seconds a take. Reading takes 26 seconds.

## What was chosen
| File | Song | Seed | Strength | Made |
|---|---|---|---|---|
| `drunken-sailor-1-*.mp3` | words in `tools/shanties/drunken-sailor.json` | 11 | 0: its own way, without the guide | 30 December 2026 |
| `drunken-sailor-2-*.mp3` | the same | 22 | 0.5: half the work keeps to the guide | 30 December 2026 |
| `blow-the-man-down-1-*.mp3` | words in `tools/shanties/blow-the-man-down.json` | 33 | 0 | 30 December 2026 |
| `long-haul-home-1-*.mp3` | words in `tools/shanties/long-haul-home.json` | 33 | 0 | 30 December 2026 |

Whisper hears most of the words in the first and fewer in the second. Blow the Man Down leaves out the merchantman verse. The Long Haul Home has all its lines, with some sung again at the end. At strength 0 the model does not hear the guide, so the tune is its own reading of the words and the style. Nobody has checked any of them note for note against the old tunes, or ours. 112 kbit/s, brought to -19 LUFS: 1.24 MB for each Drunken Sailor, 1.14 for Blow the Man Down and 1.71 for The Long Haul Home, 5.3 MB in all.

## In the game
The parts are fetched one at a time after play starts and unpacked as they are needed. If a part is not there three seconds before it is due, the band makes it too, and whichever is ready is played. Everything stays on the server's clock. The server also counts how often a tune has begun (`take`), and that picks the singing, so the whole crew hears the same one.
