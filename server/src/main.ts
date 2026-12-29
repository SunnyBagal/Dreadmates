import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { PORT, ROOM } from '@dreadmates/shared';
import { VoyageRoom } from './VoyageRoom.ts';

const port = Number(process.env.PORT ?? PORT);
const server = new Server({ transport: new WebSocketTransport(), greet: false });
server.define(ROOM, VoyageRoom);
await server.listen(port);
console.log(`Dreadmates server ready on port ${port}`);
