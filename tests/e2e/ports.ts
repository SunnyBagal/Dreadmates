/** Two browser test runs can go at once: `tools/turn.sh` gives each a slot, and each slot has its own ports. */
const SLOT = Number(process.env.DM_SLOT ?? 0);
export const CLIENT = 4173 + SLOT * 10, SERVER = 2568 + SLOT * 10, SLOW_SERVER = 2569 + SLOT * 10;
/** Tests name the servers 2568 (quick) and 2569 (150 ms away). This turns the name into the port of this run. */
export const here = (query: string): string => query.replace(/\bport=(2568|2569)\b/, (_, p) => `port=${p === '2568' ? SERVER : SLOW_SERVER}`);
