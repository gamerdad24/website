// Uppkopplingen till spelservern. Spelarna är aldrig kopplade direkt till varandra.
import config from './config.js';

const server = config.server.replace(/\/+$/, '');
export const cleanCode = s => String(s).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
const OFFLINE = 'Could not reach the game server. Check your connection and try again.';

async function ask(path, opt) {
  let r; try { r = await fetch(server + path, opt); } catch { throw new Error(OFFLINE); }
  if (r.status === 429) throw new Error('Too many tries. Wait a minute.');
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('The game server did not answer properly. Try again in a moment.');
  return r.json();
}
export const createRoom = async game => (await ask('/new/' + game, { method: 'POST' })).code;
// Vilket spel som körs i ett rum, eller null om rummet inte finns.
export const whichGame = async code => (await ask('/room/' + code))?.game ?? null;

export class Link {
  constructor(o) {
    Object.assign(this, o, { dead: false, tries: 0, joined: false });
    this.open();
    this.beat = setInterval(() => {
      if (this.ws?.readyState !== 1) return;
      if (Date.now() - this.seen > 45000) return this.retry();
      this.ws.send('ping');
    }, 20000);
  }
  open() {
    const ws = this.ws = new WebSocket(server.replace(/^http/, 'ws') + '/room/' + this.code);
    const on = (n, f) => ws.addEventListener(n, e => { if (!this.dead && this.ws === ws) f(e); });
    on('open', () => { this.seen = Date.now(); this.send({ t: 'hi', ...this.hello() }); });
    on('message', e => {
      this.seen = Date.now();
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data);
      if (m.t === 'view') { this.tries = 0; this.joined = true; this.onStatus(true); this.onView(m.v); }
      if (m.t === 'react') this.onReact(m);
      if (m.t === 'bye') { this.close(); this.onBye(m.why); }
    });
    on('close', () => this.retry());
  }
  retry() {
    const old = this.ws; this.ws = null; try { old?.close(); } catch { /* redan stängd */ }
    if (!this.joined && this.tries >= 3) { this.close(); return this.onBye(OFFLINE); }
    this.onStatus(false);
    clearTimeout(this.rt);
    this.rt = setTimeout(() => { if (!this.dead) this.open(); }, Math.min(8000, 500 * 1.7 ** this.tries++));
  }
  // Datorn har vaknat eller nätet är tillbaka: vänta inte på nästa försök.
  nudge() { if (!this.dead && !this.ws) { clearTimeout(this.rt); this.open(); } }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  leave() { this.send({ t: 'leave' }); const ws = this.ws; this.dead = true; clearInterval(this.beat); setTimeout(() => ws?.close(), 500); }
  close() { this.dead = true; clearInterval(this.beat); clearTimeout(this.rt); this.ws?.close(); }
}
