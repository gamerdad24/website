// Spelservern: en Cloudflare Worker och ett Durable Object per rum.
// Spelarna kopplar upp sig hit, aldrig mot varandra. IP-adresser sparas inte och skickas aldrig vidare.
import { DurableObject } from 'cloudflare:workers';
import { Party, REACTIONS } from './party.js';
import { GAMES } from './games/index.js';

const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const LIFE = 6 * 3600e3;          // rummet raderas efter så här lång tid utan aktivitet
const MAX_MSG = 4000, MAX_LIST = 70000, PER_SEC = 15, MAX_LINKS = 50;

const makeCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), x => ABC[x % ABC.length]).join('');

// Bromsar den som skapar eller provar många rum. Finns bara i minnet och glöms efter en minut.
const hits = new Map();
function tooMany(key, max) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const h = hits.get(key);
  if (!h || now - h.t > 60000) { hits.set(key, { t: now, n: 1 }); return false; }
  return ++h.n > max;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), origin = req.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowed.includes(origin)) return new Response('This server only answers its own website.', { status: 403 });
    const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
    const no = (status, text) => new Response(text, { status, headers });
    const ip = req.headers.get('CF-Connecting-IP') || '', room = code => env.ROOMS.get(env.ROOMS.idFromName(code));

    // Nytt rum: POST /new/cah
    let m = url.pathname.match(/^\/new\/([a-z]{1,20})$/);
    if (m && req.method === 'POST') {
      if (!Object.hasOwn(GAMES, m[1])) return no(404, 'Unknown game.');
      if (tooMany('new' + ip, 10)) return no(429, 'Too many new rooms. Wait a minute.');
      for (let i = 0; i < 5; i++) { const code = makeCode(); if (await room(code).create(m[1])) return Response.json({ code }, { headers }); }
      return no(503, 'Could not create a room.');
    }
    m = url.pathname.match(/^\/room\/([A-Z]{6})$/);
    if (m) {
      if (tooMany('in' + ip, 60)) return no(429, 'Too many tries. Wait a minute.');
      if (req.headers.get('Upgrade') === 'websocket') return room(m[1]).fetch('https://room/', { headers: { Upgrade: 'websocket' } });
      // Vilket spel som körs i rummet, så att menyn kan skicka vidare till rätt sida.
      if (req.method === 'GET') { const game = await room(m[1]).which(); return game ? Response.json({ game }, { headers }) : no(404, 'No such room.'); }
    }
    return no(404, 'Not found.');
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new WeakMap();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.get('s');
      this.at = (await ctx.storage.get('at')) || 0;
      this.party = s ? new Party(GAMES, s.game, s) : null;
    });
  }
  async create(game) {
    if (this.party) return false;
    this.party = new Party(GAMES, game);
    await this.save();
    return true;
  }
  which() { return this.party?.s.game || null; }

  async fetch() {
    const { 0: client, 1: ws } = new WebSocketPair();
    this.ctx.acceptWebSocket(ws);
    if (!this.party) this.bye(ws, 'There is no room with that code. Check the code or ask for a new link.');
    else if (this.ctx.getWebSockets().length > MAX_LINKS) this.bye(ws, 'This room is full.');
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, data) {
    if (!this.party || typeof data !== 'string' || data.length > MAX_LIST) return this.bye(ws, 'The connection was closed.');
    const now = Date.now(), r = this.rate.get(ws) || { t: now, n: 0 };
    if (now - r.t > 1000) { r.t = now; r.n = 0; }
    r.n++; this.rate.set(ws, r);
    if (r.n > PER_SEC) return this.bye(ws, 'Too many messages at once.');
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const pid = ws.deserializeAttachment()?.pid, g = this.party;

    if (m.t === 'hi' && !pid) {
      const token = String(m.token || '');
      if (data.length > MAX_MSG || !/^[a-z0-9]{24}$/.test(token)) return this.bye(ws, 'The connection was closed.');
      const p = g.join(m, token);
      if (p.err) return this.bye(ws, p.err);
      for (const o of this.links(p.id)) this.bye(o, 'The game was opened in another tab.');
      ws.serializeAttachment({ pid: p.id });
      return this.changed();
    }
    if (!pid) return;
    if (m.t === 'react') {
      if (!Number.isInteger(m.i) || m.i < 0 || m.i >= REACTIONS || r.n > 5) return;
      const out = JSON.stringify({ t: 'react', id: pid, i: m.i });
      for (const o of this.links()) try { o.send(out); } catch { /* stängs av sig själv */ }
      return;
    }
    if (m.t === 'leave') {
      const p = g.p(pid); if (p) g.remove(p);
      ws.serializeAttachment(null); ws.close(1000);
      if (!g.s.players.some(p => !p.bot)) return this.wipe();
      return this.changed();
    }
    if (m.t !== 'act' || !m.a || typeof m.a !== 'object') return;
    if (data.length > MAX_MSG && m.a.do !== 'mine') return;
    if (m.a.do === 'kick') {
      if (!g.p(pid)?.host) return;
      const p = g.kick(String(m.a.id)); if (!p) return;
      for (const o of this.links(p.id)) this.bye(o, 'The host removed you from this room.');
    } else g.act(pid, m.a);
    return this.changed();
  }
  async webSocketClose(ws) { this.gone(ws); try { ws.close(1000); } catch { /* redan stängd */ } }
  async webSocketError(ws) { this.gone(ws); }

  gone(ws) {
    const pid = ws.deserializeAttachment()?.pid;
    if (!pid || !this.party) return;
    ws.serializeAttachment(null);
    if (this.links(pid).length) return;
    this.party.away(pid);
    return this.save();
  }

  async alarm() {
    if (!this.party) return;
    const now = Date.now();
    if (now - this.at >= LIFE) return this.wipe('The room closed because nobody has played for a long time.');
    for (const ws of this.links()) {
      const seen = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() || 0, since = ws.deserializeAttachment().since || 0;
      if (!since && !seen) ws.serializeAttachment({ ...ws.deserializeAttachment(), since: now });
      else if (now - Math.max(seen, since) > 75000) { this.gone(ws); try { ws.close(1001); } catch { /* redan stängd */ } }
    }
    if (this.party.tick(now)) { await this.save(); this.push(); } else await this.plan();
  }

  links(pid) { return this.ctx.getWebSockets().filter(w => { const a = w.deserializeAttachment(); return a?.pid && (!pid || a.pid === pid); }); }
  bye(ws, why) { ws.serializeAttachment(null); try { ws.send(JSON.stringify({ t: 'bye', why })); ws.close(1000); } catch { /* redan stängd */ } }
  async changed() { this.at = Date.now(); await this.save(); this.push(); }
  push() {
    for (const ws of this.links()) try { ws.send(JSON.stringify({ t: 'view', v: this.party.view(ws.deserializeAttachment().pid) })); } catch { /* stängs av sig själv */ }
  }
  async save() {
    if (!this.at) this.at = Date.now();
    await this.ctx.storage.put({ s: this.party.s, at: this.at });
    await this.plan();
  }
  // Ställer väckarklockan på det som händer härnäst.
  async plan() {
    const now = Date.now(), t = [this.at + LIFE], next = this.party.nextAt();
    if (next) t.push(next);
    if (this.party.playing && this.links().length) t.push(now + 60000);
    await this.ctx.storage.setAlarm(Math.max(now + 50, Math.min(...t)));
  }
  async wipe(why) {
    for (const ws of this.ctx.getWebSockets()) this.bye(ws, why || 'The room is closed.');
    this.party = null; this.at = 0;
    await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll();
  }
}
