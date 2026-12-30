# How the shanties are sung

The band in the game is code. Sung words are not something that code can do well, so the shanties are sung by a model on our own computer and kept as small files. **State: the words and the tools are ready; no take has been chosen yet, so the band plays the tunes alone.**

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
3. `sing.py <song.npz> <folder> <seed@strength> ...`: sings it, once for each seed. 8 steps, no extra guidance.
4. `check.py <song.json> <take.wav> ...` measures words against the lyrics, pitch, and beat, with Whisper large-v3-turbo, librosa and Demucs. It cannot tell whether a song is good. A person must listen.
5. `node tools/shanties/cut.mjs <song> <take.wav>` cuts it into parts in `client/public/songs/`. Then give the tune `sung: '<song>'` in `shared/src/music.ts`.
6. `node tools/shanties/try.mjs <client port> <server port> <folder> <outdir>` tries the files in the real game: late, missing, and joining halfway.

## Memory
The model's own way of running holds the singer twice, once at 32 bits, and stalled a 16 GB computer at 41 seconds a step. So reading and singing are two programs, and the singer is packed to 8 bits. Worked out from the sizes of the weights, not yet measured: reading 4 to 5 GB, packing the singer (once) up to 5 GB, singing 3 to 4 GB.

## In the game
The parts are fetched one at a time after play starts and unpacked as they are needed. If a part is not there three seconds before it is due, the band makes it too, and whichever is ready is played. Everything stays on the server's clock.
