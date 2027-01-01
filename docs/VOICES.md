# How the pirates speak

Ten pirates and Bo each have a voice of their own, made by a model on our own computer from a written description and kept as small files. **State: nobody at the desk can hear. Every take has been measured, none has been judged. The owner plays them all and turns down what is not good.**

## The model
| What | Where from | Licence |
|---|---|---|
| Qwen3-TTS, code | github.com/QwenLM/Qwen3-TTS | Apache 2.0 |
| Weights that make a voice from a description | huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16, revision 7d3824abff87e49756bb0f83fb5411de75d160c4, from Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign | Apache 2.0, as both pages state |
| Weights that go on in a voice we made | huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16, revision a6eb4f68e4b056f1215157bb696209bc82a6db48, from Qwen/Qwen3-TTS-12Hz-1.7B-Base | Apache 2.0, as both pages state |
| mlx-audio 0.6.13, which runs them on Apple chips | github.com/Blaizzy/mlx-audio | MIT |

Read at their source on 31 December 2026. They live outside the repo in `~/dreadmates-speech`, 9.2 GB. No voice is named after or copied from a real person, an actor or another game's character. The second model is only ever given voices that the first one made for us.

## A voice, step by step
`tools/voices/cast.json` holds each pirate's description, how they scream, and every line. Heavy steps go through `tools/turn.sh model`, four minutes at most in one turn.
1. `node tools/voices/jobs.mjs refs|shouts|screams <jobs.json> <seeds>` lists what to speak, and `tools/voices/batch.sh design <jobs.json> <folder>` speaks and measures it. `refs` is each pirate talking, `shouts` the same pirate calling over the deck, `screams` the ultimates. A pirate whose shout comes out too high has a `call` of his own in the cast, in place of the common words for shouting.
2. `differ.py` asks the model itself how alike two takes are, and `pick.py` proposes which belong to one person while the ten stay apart. The choice stands in `chosen.json` and may be changed by hand.
3. `jobs.mjs lines` and `batch.sh base` speak the small lines in the chosen voices: calm ones from the talking take, the rest from the shouted one. `fit.py` takes the one a machine hears best of each text, and `again.sh` speaks the unclear ones again.
4. `bake.py <lines>,<voices> <page folder>` cuts, levels and packs the chosen takes, at about 56 kbit/s and 5.5 MB at most in all, into `client/public/voices` and writes `client/src/voicebook.ts`. `packed.py` opens the files again and looks at every take where the game will.
5. `page.mjs` makes the owner's page, `~/dreadmates-speech/for-you/index.html`. What is turned down goes into `vetoed.json`.

The seed of a take is 101 times the number at the end of its name, plus the hero's number. Temperature 0.9, everything else as the model comes.

## Screams
Every pirate has two lines: the shout everybody knows when it is ours, and another when it is an enemy's, so that friend and foe are told apart by the words as well. In code both are squeezed, lifted between 2 and 5 kHz where guns and sea leave room, roughened, and given an echo off the water. Ours stays clear. An enemy's is torn harder, thinner below, and has more of the sea behind it. They are brought to the same loudness, about -11 dB, and the guns step back while one sounds.

## In the game
`audio.voices.say(who, line, at, foe)` is the one door, and it answers whether anything is heard. `at` may be a moving point. `mouths.ts` decides: never two at once from one mouth, a scream cuts small talk short, never the same take twice running, and rest between small lines. `lookout.ts` calls what comes into sight, `chatter.ts` the small words. The screams are fetched first, then one file for each pirate who is about. The slider "Voices" in Esc turns all of it up or down.
