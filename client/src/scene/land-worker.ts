import { loadKit } from './kit.ts';
import { raise } from './land.ts';
import { cargo, packLand, type LandParcel } from './parcel.ts';

/** Raises the islands and the gardens under the sea once, hands them over, and has nothing more to do. */
const here = self as unknown as { postMessage(m: LandParcel, give: Transferable[]): void };
const land = packLand(raise(await loadKit()));
here.postMessage(land, cargo(land));
