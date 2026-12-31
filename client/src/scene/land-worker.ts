import { loadKit } from './kit.ts';
import { raise } from './land.ts';
import { cargo, packHands, packLand } from './parcel.ts';

/** Works out the hands, then raises the islands and the gardens under the sea, hands them over, and has nothing more to do. */
const here = self as unknown as { postMessage(m: object, give?: Transferable[]): void }, kit = loadKit();
here.postMessage(packHands());
const land = packLand(raise(await kit));
here.postMessage(land, cargo(land));
