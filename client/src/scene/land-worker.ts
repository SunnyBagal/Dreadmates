import { loadKit } from './kit.ts';
import { raise } from './land.ts';
import { cargo, packLand } from './parcel.ts';

/** Raises the islands and the gardens under the sea, hands them over, and has nothing more to do. */
const here = self as unknown as { postMessage(m: object, give?: Transferable[]): void }, land = packLand(raise(await loadKit()));
here.postMessage(land, cargo(land));
