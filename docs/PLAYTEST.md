# An evening with friends

## It is on the internet

| What | Where | Put it there again |
|---|---|---|
| The page, to send to friends | https://scurvy-few.vercel.app | `vercel deploy --prod` |
| The game server | https://scurvy-few.fly.dev, in Singapore (`fly.toml`) | `fly deploy --ha=false --local-only`. It ends every voyage under way |

The page is told where the server is when it is built (`VITE_SERVER`, in `vercel.json`). The server hands out the page too, so either address plays. When both have changed, put up the server first. Then ask both whether they are ready: `node tools/ready.mjs https://scurvy-few.vercel.app https://scurvy-few.fly.dev`.

There must only ever be **one** machine (`--ha=false`): a ship lives in one server's memory, and a friend sent to another would not find her. It sleeps while nobody plays, and its log is lost when it does. Fly's Free plan has no Mumbai; with a paid plan, change `primary_region` to `bom`, destroy the machine in Singapore and deploy.

To play without either, from your own Mac:

## Start it

```
pnpm play
```

This builds the game and serves the page and the voyages from one port, 8080 (`PORT=9000 pnpm play` for another). It prints the addresses. Ctrl+C stops it, and every voyage with it. The test commands are always off here.

Then choose how friends reach it. **Take the tunnel for the first evening.** It is free and takes five minutes. Rent a server when you play often, or when the delay spoils it.

| Way | Costs | Good | Bad |
|---|---|---|---|
| **Same house** | Nothing | The shortest delay there is | Everyone must be on your Wi-Fi. Open the "In the same house" address yourself too, and tell friends the address and the ship's code: the copy button needs https |
| **Cloudflare quick tunnel** | Nothing, no account | One command, an https address | A new address each time, and Cloudflare promises nothing: it is meant for testing |
| **Tailscale Funnel** | Nothing, needs an account | The address stays the same. The `tailscale` command is already on this Mac | Its speed is limited, and Tailscale does not say to what |
| **ngrok** | Nothing up to 1 GB a month, needs an account | Already on this Mac | Friends meet a warning page first, and the 1 GB is soon gone |
| **A small rented server** (Hetzner CX23) | About €6 a month with its address, before VAT | Stays up without your Mac, and you choose where it stands | You look after it. For https it also needs a name and a web server such as Caddy in front |
| **Fly.io**, one shared processor and 1 GB | About $7 a month, and $0.02 to $0.12 a GB sent, by region | Takes the Dockerfile and gives https | Needs an account and a card. A shared processor may stutter |

Prices are from a web search on 31 December 2026, mostly from other people's pages. Look again before you pay.

What the game needs: a first visit fetched 6.4 MB when first measured and 1.1 MB on the game merged later that night, and a player costs about 4.6 KB a second, so four friends for two hours come to at most about 160 MB. The delay depends on how far your friends are from the machine, so choose the place for them.

### The tunnel, step by step

1. `brew install cloudflared`, once.
2. `pnpm play`, and leave it running.
3. In a second window: `cloudflared tunnel --url http://localhost:8080`. It prints an address ending in `trycloudflare.com`.
4. `node tools/ready.mjs https://that-address`. It opens the address as two friends would and says whether they get aboard the same ship, how fast, and how long the line takes. Every line should say yes.
5. Open the address yourself, board, and send friends the link from **Invite friends**. Whoever has the plain address can type the ship's five-letter code instead. It stands on the title, in the choosing screen and in Esc, and is easy to say aloud on a call. A code is only good on your address, and only while that ship sails.

The Mac has to stay awake and plugged in: `caffeinate -dims` in a third window. A closed lid ends the evening. Play on another computer if you can, since the server and the game share this one.

**Not tried:** no tunnel has been opened, because that would have put the game on a public address. The game is made for one (it speaks https and one port), and step 4 tells you in a minute whether it works.

### The Dockerfile

```
docker build -t dreadmates .
docker run -p 8080:8080 -v dreadmates-log:/log dreadmates
```

This is what runs on Fly.io. With two aboard it took 121 MB of memory.

Anyone with the address can start a ship of their own. Send it to friends only, and stop the server afterwards.

## The evening: about 75 minutes

Three friends and you is best. Ask for a computer with a mouse, and Chrome. Say as little as you can: every question they ask is something the game should have told them.

| Minutes | What | You |
|---|---|---|
| Before | `ready.mjs` says yes to everything. A call is open, for talking | Send only the link |
| 0 to 5 | They open it, choose a pirate and come on deck | Say nothing. Write down where each one stops |
| 5 to 25 | "Find the treasure and bring it home." Nothing more | Take the job nobody wants. Never explain a key unless someone has been stuck for two minutes, and note it |
| 25 to 30 | A break. Ask the first three questions | Do not defend the game |
| 30 to 55 | Second voyage. They choose the ship and swap pirates. Turn the storm on with B, once | Let them lose |
| 55 to 65 | "One more?" and then wait. **Their answer is the result of the evening** | Do not persuade |
| 65 to 75 | The other questions, each friend alone or in writing | Thank them |

## What to watch

- Where the mouse stops moving: somebody is lost there.
- Which keys they press that do nothing.
- Who talks to whom. Do they call out ships and holes, or play side by side?
- When they laugh, and when it goes quiet. Note the minute, and compare it with the log.
- What they do after losing the ship: laugh, blame somebody, or look at their phone.
- Anybody who slides, jumps or sees another do so. Ask them to press F3 and read out **ping** and **p95**.

## Ten questions

1. What were you trying to do in the first five minutes?
2. What did you not understand, and for how long?
3. What does your pirate's Q do? And X?
4. Tell me about one moment you will remember.
5. When did you feel useless or bored?
6. When we lost a fight or the ship, whose fault was it?
7. Was Bo a help or a nuisance? What did he do that was foolish?
8. Did anything stutter, lag or look broken?
9. Which pirate would you take next time, and why?
10. If I sent this link again on Friday, would you come? Whom would you bring?

Ask what happened, not whether they liked it. Friends are kind.

## Afterwards: the log

```
node tools/evening.mjs            # how each voyage went, and what the log can say of the gate
node tools/evening.mjs --story    # and everything that happened, minute by minute
```

The server writes `logs/voyages.jsonl` on its own disk, one short line for each thing that happens: how long, who joined and dropped, raids, sinkings, chests, gold, powers used, falls. Once a minute each page adds how smoothly it runs, and at once when its picture stood still for more than a tenth of a second (`halt`): for how long, how much of that was the game's own code, seconds since the page was opened, whether it had been hidden, and which powers were on in both ships. Friends are A, B, C in the order they came aboard. It holds **no names, no addresses, no room codes and nothing anybody typed**. It never leaves the disk. Delete the file and it is gone. `pnpm dev` writes none.

## Is step 1's gate met?

From "First prototype" in the [game plan](GAME_PLAN.md). All of it must hold.

| The gate says | How you know |
|---|---|
| 60 fps on an ordinary laptop in the storm, 95 in 100 frames within 17.5 ms | `evening.mjs` answers it from the friends' own machines, once somebody has sailed at least a minute in a storm. Ask what laptop it was. The game gives up sharpness to keep its pace, so look at the sharpness too |
| Nobody slides or jitters on deck at 150 ms | Question 8 and your notes, from a friend whose ping is that high. If nobody's is, it has not been tested that evening |
| From link to deck in 20 seconds | `evening.mjs`. It counts reading the title and choosing a pirate too, so a slow answer may only be a careful friend: ask |
| First load of 15 MB or less | `ready.mjs`. It was 1.1 and 6.4 MB when tried |
| Everybody uses their ability without being told, and each pirate is somebody's favourite | `evening.mjs` for the first half, question 9 for the second. One evening is too few people for all the pirates |
| They ask for another round | Minute 55. Only if they ask, or say yes at once |

Not met? Mend that one thing, and invite the same friends again.
