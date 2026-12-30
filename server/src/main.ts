import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { PORT, ROOM } from '@dreadmates/shared';
import { VoyageRoom } from './VoyageRoom.ts';
import { site } from './site.ts';

const port = Number(process.env.PORT ?? PORT);
/** `SITE` is the folder of the built game. With it, this one port serves the page and the voyage both. See docs/PLAYTEST.md. */
const page = process.env.SITE ? site(process.env.SITE) : undefined;
const server = new Server({ transport: new WebSocketTransport(), greet: false, express: page && ((app) => { app.disable('x-powered-by'); app.use(page); }) });
server.define(ROOM, VoyageRoom);
await server.listen(port);
console.log(`Dreadmates server ready on port ${port}`);
