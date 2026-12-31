import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { PORT, ROOM } from '@dreadmates/shared';
import { codes } from './codes.ts';
import { VoyageRoom } from './VoyageRoom.ts';

const port = Number(process.env.PORT ?? PORT);
const server = new Server({ transport: new WebSocketTransport(), greet: false,
  // Is there a ship with this code? Asked before a friend leaves their own for it, so they can be told in plain words why not.
  express: (app) => { app.get('/ship/:code', (q: { params: { code: string } }, a: { set(h: object): { json(v: object): void } }) => { a.set({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }).json({ is: codes.ask(q.params.code) }); }); },
});
server.define(ROOM, VoyageRoom);
await server.listen(port);
console.log(`Dreadmates server ready on port ${port}`);
