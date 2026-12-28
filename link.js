// The line between two players, through the relay (relay/worker.js). Knows nothing about the game.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ', REFUSED = { 4001: 'none', 4002: 'full', 4003: 'taken' }; // no I, L or O: they are misread
const random = n => Array.from(crypto.getRandomValues(new Uint32Array(n)), v => LETTERS[v % LETTERS.length]).join('');
export const newCode = () => random(5);
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);

// tries: for the first meeting. retries: to come back to it. on.peer(here): the other player came or went. on.message(m). on.failed(why): given up ('none', 'full', 'taken' or 'lost')
export function connect({ relay, code, role, on, retrySecs = 2, tries = 15, retries = tries }) {
  const key = random(20); let ws = null, left = tries, met = false, here = false, done = false, timer = 0;
  const peer = v => { if (here !== v) { here = v; on.peer(v); } }, end = why => { done = true; peer(false); on.failed(why); };
  function open() {
    const mine = ws = new WebSocket(`${relay.replace(/\/$/, '')}/room/${code}?role=${role}&key=${key}`);
    ws.onmessage = e => {
      if (done) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (!m || typeof m !== 'object') return;
      if (typeof m.peer === 'boolean') { if (m.peer) { met = true; left = retries; here = false; } peer(m.peer); } else on.message(m);
    };
    ws.onclose = e => {
      if (done || ws !== mine) return; if (REFUSED[e.code] && !met) return end(REFUSED[e.code]);
      peer(false); if (--left <= 0) return end('lost'); timer = setTimeout(open, retrySecs * 1000);
    };
  }
  open();
  return { send(m) { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, close() { done = true; clearTimeout(timer); ws.close(); }, get here() { return here; }, get clear() { return ws.readyState === 1 && ws.bufferedAmount < 1e5; }, code, role };
}
