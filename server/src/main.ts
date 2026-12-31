import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { PORT, ROOM } from '@dreadmates/shared';
import { codes } from './codes.ts';
import { VoyageRoom } from './VoyageRoom.ts';
import { site } from './site.ts';

const port = Number(process.env.PORT ?? PORT);
/** `SITE` is the folder of the built game. With it, this one port serves the page and the voyage both. See docs/PLAYTEST.md. */
const page = process.env.SITE ? site(process.env.SITE) : undefined;
const server = new Server({ transport: new WebSocketTransport(), greet: false,
  express: (app) => {
    app.disable('x-powered-by');
    // Is there a ship with this code? Asked before a friend leaves their own for it, so they can be told in plain words why not.
    app.get('/ship/:code', (q: { params: { code: string } }, a: { set(h: object): { json(v: object): void } }) => { a.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }).json({ is: codes.ask(q.params.code) }); });
    if (page) app.use(page);
  },
});
server.define(ROOM, VoyageRoom);
await server.listen(port);
console.log(`Dreadmates server ready on port ${port}`);
