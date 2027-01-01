// Rummet: spelare, värd, åskådare, datorspelare och vilket spel som är igång.
// Samma för alla spel. Själva spelen ligger i games/ och beskrivs i games/README.md.
import { gameInfo } from '../../games/shared/games.js';

export const MAX_PEOPLE = 40;
export const GRACE = 12000;       // så länge väntar vi på någon som laddar om sidan
export const HOST_GRACE = 60000;  // sedan går värdrollen vidare
export const FIGURES = 12, COLORS = 10, REACTIONS = 8;

export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), x => (x % 36).toString(36)).join('');
export const rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const clean = (t, max) => String(t ?? '').replace(/[\s\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, max);
const cleanAv = a => ({ f: Number.isInteger(a?.f) && a.f >= 0 && a.f < FIGURES ? a.f : rnd(FIGURES), c: Number.isInteger(a?.c) && a.c >= 0 && a.c < COLORS ? a.c : rnd(COLORS) });
const BOTS = ['Clippy', 'Roomba', 'Botvid', 'Glitch', 'Toaster', 'Lagspike'];

export class Party {
  // games: { id: Spelklass }
  constructor(games, game, saved = null) {
    this.games = games;
    this.s = saved || { game, phase: 'lobby', players: [], banned: [], lock: false, bots: 0, cfg: {}, note: null, n: 0, g: null };
    this.pick(this.s.game);
  }
  pick(id) {
    const G = this.G = this.games[id]; this.s.game = id;
    this.s.cfg[id] ??= G.config();
    this.g = new G(this);
  }

  // ---- hjälpare som spelen också använder ----
  p(id) { return this.s.players.find(p => p.id === id); }
  get seats() { return this.s.players.filter(p => !p.watch); }
  get humans() { return this.s.players.filter(p => !p.watch && !p.bot && p.on); }
  get playing() { return this.s.phase !== 'lobby'; }
  say(t) { this.s.note = { n: ++this.s.n, t }; }

  // ---- in och ut ----
  join(m, token) {
    const s = this.s;
    if (s.banned.includes(token)) return { err: 'The host removed you from this room.' };
    let p = s.players.find(p => p.token === token);
    if (p) { p.away = 0; this.online(p, true); return p; }
    if (s.lock) return { err: 'This room is locked. Ask the host to unlock it.' };
    if (s.players.length >= MAX_PEOPLE) return { err: 'This room is full.' };
    const base = clean(m?.name, 20) || 'Anonymous'; let name = base, i = 2;
    while (s.players.some(p => p.name.toLowerCase() === name.toLowerCase())) name = base.slice(0, 17) + ' ' + i++;
    p = { id: uid(), token, name, av: cleanAv(m?.av), on: true, away: 0, host: !s.players.some(p => p.host), watch: true, d: {} };
    s.players.push(p);
    if (!m?.watch) this.sit(p);
    if (this.playing) this.say(p.watch ? `${name} is watching.` : `${name} joined!`);
    return p;
  }
  // Tar en plats vid bordet, eller ställer sig i kö till nästa parti.
  sit(p) {
    if (!p.watch) return;
    if (this.seats.length >= this.G.maxPlayers) { this.say('All seats are taken.'); return; }
    if (this.playing && !this.G.lateJoin) { p.next = true; return; }
    p.watch = false; p.next = false; p.d = {};
    if (this.playing) this.g.add(p);
  }
  // Lämnar platsen men stannar som åskådare.
  stand(p) {
    p.next = false;
    if (p.watch) return;
    if (this.playing) { const on = p.on; p.on = false; this.g.drop(p); p.on = on; }
    p.watch = true; p.d = {};
  }
  online(p, on) {
    if (p.on === on) return;
    p.on = on;
    if (!on) p.off = Date.now();
    this.say(on ? `${p.name} is back.` : `${p.name} lost connection.`);
    // Värden gick medan alla andra var borta: den första som kommer tillbaka tar över.
    if (on && !this.s.players.some(q => q.host)) { p.host = true; this.say(`${p.name} is the host now.`); }
    if (this.playing && !p.watch) { if (on) this.g.back(p); else this.g.gone(p); }
  }
  away(id) { const p = this.p(id); if (p?.on) p.away = Date.now() + GRACE; }
  remove(p) {
    this.stand(p);
    const s = this.s, host = p.host;
    s.players = s.players.filter(x => x !== p);
    this.say(`${p.name} left.`);
    if (host) this.passHost(`${p.name} left.`);
  }
  kick(id) {
    const p = this.p(id); if (!p || p.host || p.bot) return null;
    this.s.banned = [...this.s.banned, p.token].slice(-50);
    this.remove(p); return p;
  }
  passHost(why) {
    const old = this.s.players.find(p => p.host), ok = this.s.players.filter(p => !p.bot && p.on && p !== old);
    const p = ok.find(p => !p.watch) || ok[0];
    if (!p) return false;
    if (old) old.host = false;
    p.host = true; this.say(`${why} ${p.name} is the host now.`); return true;
  }
  setBots(n) {
    const s = this.s;
    s.bots = Math.max(0, Math.min(this.G.maxBots, n));
    let have = s.players.filter(p => p.bot);
    while (have.length > s.bots) { const b = have.pop(); s.players = s.players.filter(p => p !== b); }
    while (have.length < s.bots && this.seats.length < this.G.maxPlayers) {
      const name = BOTS.find(b => !s.players.some(p => p.name === b)) || 'Bot ' + uid().slice(0, 3);
      const free = [...Array(FIGURES).keys()].filter(f => !s.players.some(p => p.av.f === f)), f = free.length ? free[rnd(free.length)] : rnd(FIGURES);
      const b = { id: uid(), token: null, name, av: cleanAv({ f }), on: true, away: 0, host: false, bot: true, watch: false, d: {} };
      s.players.push(b); have.push(b);
    }
    s.bots = have.length;
  }

  // ---- start och slut ----
  start() {
    const err = this.g.lobby().err; if (err) return this.say(err);
    this.tidy();
    for (const p of this.s.players) p.d = {};
    this.s.phase = 'game'; this.s.g = this.g.fresh(); this.g.start();
  }
  tidy() { this.s.players = this.s.players.filter(p => p.on || p.bot || p.host); }
  lobby() {
    const s = this.s;
    s.phase = 'lobby'; s.g = null; this.tidy();
    for (const p of s.players) { p.d = {}; if (p.next) this.sit(p); }
  }
  switchTo(id) {
    if (this.playing || !Object.hasOwn(this.games, id) || id === this.s.game) return;
    this.pick(id); this.setBots(this.s.bots);
    // Fler spelare än det nya spelet har plats för: de sista får titta på.
    for (const p of this.seats.slice(this.G.maxPlayers)) if (!p.bot) { p.watch = true; p.d = {}; }
    this.say(`Next up: ${gameInfo(id)?.title || id}.`);
  }

  // ---- klockan. Servern ropar på tick() vid tiden nextAt() ger ----
  tick(now = Date.now()) {
    let did = false;
    for (const p of [...this.s.players]) if (p.away && p.away <= now) { p.away = 0; this.online(p, false); did = true; }
    const h = this.s.players.find(p => p.host);
    if (h && !h.on && now >= h.off + HOST_GRACE && this.passHost(`${h.name} is away.`)) did = true;
    if (this.playing && this.g.tick(now)) did = true;
    return did;
  }
  nextAt() {
    const h = this.s.players.find(p => p.host), t = this.s.players.filter(p => p.away).map(p => p.away);
    if (h && !h.on && this.s.players.some(p => !p.bot && p.on)) t.push(h.off + HOST_GRACE);
    if (this.playing) { const g = this.g.nextAt(); if (g) t.push(g); }
    return t.length ? Math.min(...t) : null;
  }

  // ---- alla kommandon från spelare går genom den här ----
  act(id, a) {
    const p = this.p(id); if (!p || !a || typeof a !== 'object') return;
    switch (a.do) {
      case 'watch': return this.stand(p);
      case 'sit': return this.sit(p);
      case 'av': p.av = cleanAv(a.av); return;
      case 'game': if (p.host) this.switchTo(String(a.id)); return;
      case 'start': if (p.host && !this.playing) this.start(); return;
      case 'lobby': if (p.host && this.playing) this.lobby(); return;
      case 'set':
        if (!p.host) return;
        if (a.k === 'lock') { this.s.lock = !!a.v; return; }
        if (this.playing) return;
        if (a.k === 'bots') { if (Number.isInteger(a.v)) this.setBots(a.v); return; }
        return this.g.set(a);
    }
    this.g.act(p, a);
  }

  // ---- det varje person får se ----
  view(id) {
    const s = this.s, me = this.p(id), lobby = !this.playing;
    return {
      me: id, host: !!me?.host, watch: !!me?.watch, next: !!me?.next, game: s.game, lock: s.lock, note: s.note,
      bots: s.bots, maxBots: this.G.maxBots, maxPlayers: this.G.maxPlayers, lateJoin: this.G.lateJoin,
      phase: 'lobby', set: s.cfg[s.game].set,
      ...(lobby ? this.g.lobby() : this.g.view(me)),
      players: s.players.map(p => ({ id: p.id, name: p.name, av: p.av, on: p.on, host: !!p.host, bot: !!p.bot, watch: !!p.watch, next: !!p.next, ...(lobby || p.watch ? {} : this.g.tag(p)) })),
    };
  }
}
