// The relay for co-op: a room is a five-letter code with a host and a guest in it, and whatever one sends the other gets.
// It knows nothing about the game and stores nothing. Runs on Cloudflare (free plan). Set-up: see README.md, "Co-op".
//   wss://<relay>/room/ABCDE?role=host|guest&key=<random, so a dropped player can take their own place back>
// It says { "peer": true } when both are in and { "peer": false } when the other drops. Everything else is from the other player.
import { DurableObject } from 'cloudflare:workers';

const MAX_BYTES = 64 * 1024, MAX_PER_SEC = 120, OPEN = 1;
const REFUSED = { none: 4001, full: 4002, taken: 4003 }; // link.js knows these numbers

export default {
  fetch(request, env) {
    const url = new URL(request.url), room = url.pathname.match(/^\/room\/([A-Z]{5})$/);
    if (!room) return new Response('The Tunnels relay is running.\n', { status: url.pathname === '/' ? 200 : 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket.\n', { status: 426 });
    if (!env.ORIGINS.split(',').some(o => o.trim() === request.headers.get('Origin'))) return new Response('Not from here.\n', { status: 403 }); // only the game's own pages may use it
    return env.ROOMS.getByName(room[1]).fetch(request);
  },
};

export class Room extends DurableObject {
  counts = new Map(); // socket -> messages this second
  seat(role, except) { return this.ctx.getWebSockets(role).find(w => w !== except && w.readyState === OPEN); }
  other(ws) { return this.seat(this.ctx.getTags(ws)[0] === 'host' ? 'guest' : 'host'); }

  fetch(request) {
    const q = new URL(request.url).searchParams, role = q.get('role') === 'host' ? 'host' : 'guest', key = (q.get('key') || '').slice(0, 40), [client, server] = Object.values(new WebSocketPair());
    const sitting = this.seat(role), mine = sitting && key && sitting.deserializeAttachment()?.key === key;
    const no = sitting && !mine ? (role === 'host' ? 'taken' : 'full') : role === 'guest' && !this.seat('host') ? 'none' : null;
    if (no) { server.accept(); server.close(REFUSED[no], no); return new Response(null, { status: 101, webSocket: client }); }
    this.ctx.acceptWebSocket(server, [role]); server.serializeAttachment({ key });
    sitting?.close(4009, 'replaced');
    const peer = this.other(server); if (peer) for (const w of [server, peer]) w.send('{"peer":true}');
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage(ws, message) {
    const now = Math.floor(Date.now() / 1000), c = this.counts.get(ws), n = c?.at === now ? c.n + 1 : 1; this.counts.set(ws, { at: now, n });
    if (typeof message !== 'string' || message.length > MAX_BYTES || n > MAX_PER_SEC) return ws.close(4010, 'too much');
    this.other(ws)?.send(message);
  }
  webSocketClose(ws) {
    this.counts.delete(ws); const role = this.ctx.getTags(ws)[0]; try { ws.close(); } catch { /* already closed */ }
    if (!this.seat(role, ws)) this.other(ws)?.send('{"peer":false}'); // unless they are already back
  }
  webSocketError(ws) { this.webSocketClose(ws); }
}
