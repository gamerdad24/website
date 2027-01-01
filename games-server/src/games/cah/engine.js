// Reglerna för CAH. Spelarnas poäng och hand ligger i p.d, resten i this.s.
import { parseList, pickOf, MAX_OWN } from '../../../../cah/cards.js';
import { CATS, REGS } from './deck.js';
import { uid, rnd, shuffle } from '../../party.js';

const OPTS = { goal: [3, 5, 7, 10, 15], hand: [5, 7, 10], timer: [0, 45, 60, 90, 120] };
const flags = (keys, off) => Object.fromEntries(keys.map(k => [k, !off.includes(k)]));

export const makeCah = deck => class Cah {
  static title = 'Bad Judgement';
  static maxPlayers = 16;
  static maxBots = 4;
  static lateJoin = true;
  static config() {
    return { custom: [], set: { goal: 7, hand: 10, timer: 0, cats: flags(CATS, ['morkt']), regs: flags(REGS, ['uk', 'ca', 'au']) } };
  }

  constructor(room) { this.r = room; this.cfg = room.s.cfg.cah; }
  get s() { return this.r.s.g; }
  fresh() { return { phase: 'play', round: 0, czar: null, black: null, subs: [], bp: [], bd: [], wp: [], wd: [], deadline: 0, wins: [], winner: null }; }

  // ---- lobbyn ----
  set(a) {
    const set = this.cfg.set;
    if (Object.hasOwn(OPTS, a.k) && OPTS[a.k].includes(a.v)) set[a.k] = a.v;
    else if ((a.k === 'cats' && CATS.includes(a.n)) || (a.k === 'regs' && REGS.includes(a.n))) set[a.k][a.n] = !!a.v;
  }
  // Korten som är med enligt värdens val. Högst ett kort per grupp av varianter.
  pool() {
    const { cats, regs } = this.cfg.set, seen = new Set(), groups = new Map(), out = [];
    const add = k => { const key = k.c + k.t.toLowerCase(); if (!seen.has(key)) { seen.add(key); out.push(k); } };
    this.cfg.custom.forEach(add);
    for (const k of deck) {
      if (!cats[k.cat] || (k.reg && !regs[k.reg])) continue;
      if (!k.g) add(k); else if (groups.has(k.g)) groups.get(k.g).push(k); else groups.set(k.g, [k]);
    }
    for (const g of groups.values()) add(g[rnd(g.length)]);
    return out;
  }
  // Antal kort per kategori och land.
  counts() {
    const zero = keys => Object.fromEntries(keys.map(k => [k, { b: 0, w: 0 }])), cats = zero(CATS), regs = zero(REGS), { set } = this.cfg, seen = new Set();
    for (const k of deck) {
      if (k.reg) regs[k.reg][k.c]++;
      if (k.reg && !set.regs[k.reg]) continue;
      if (k.g) { const key = k.cat + k.g; if (seen.has(key)) continue; seen.add(key); }
      cats[k.cat][k.c]++;
    }
    return { cats, regs };
  }
  lobby() {
    const pool = this.pool(), w = pool.filter(k => k.c === 'w').length, b = pool.length - w, cw = this.cfg.custom.filter(k => k.c === 'w').length;
    const n = this.r.seats.filter(p => p.on).length, need = n * (this.cfg.set.hand + 3);
    const err = this.r.humans.length < 2 || n < 3 ? 'You need at least three players, or two plus a computer player.'
      : b < 5 ? `You need at least 5 black cards. You have ${b}.`
      : w < need ? `You need at least ${need} white cards for ${n} players. You have ${w}.` : null;
    return { err, pool: { w, b }, own: { w: cw, b: this.cfg.custom.length - cw }, ...this.counts() };
  }

  // ---- spelare kommer och går ----
  add(p) { p.d = { score: 0, hand: [] }; this.deal(p); this.woke(); }
  back() { this.woke(); }
  gone(p) {
    const s = this.s;
    if (s.czar === p.id && ['play', 'judge'].includes(s.phase)) this.redo('The judge disappeared. New round!'); else this.check();
    if (!this.r.humans.length) s.deadline = 0;
  }
  drop(p) {
    const s = this.s, seats = this.r.seats, prev = seats[(seats.indexOf(p) - 1 + seats.length) % seats.length];
    if (s.phase === 'play') s.subs = s.subs.filter(x => { if (x.pid !== p.id) return true; s.wd.push(...x.cards); return false; });
    this.gone(p); // p räknas redan som borta
    if (s.czar === p.id) s.czar = prev.id;
    s.wd.push(...p.d.hand); p.d.hand = [];
  }
  // Någon är här igen: starta klockan och byt domare om domaren är borta.
  woke() {
    const s = this.s; if (!['play', 'judge'].includes(s.phase)) return;
    if (!this.r.p(s.czar)?.on || this.r.p(s.czar).watch) return this.redo('The judge is away. New round!');
    if (!s.deadline) this.clock(1);
  }

  // ---- kort ----
  white() { const s = this.s; if (!s.wp.length) { s.wp = shuffle(s.wd); s.wd = []; } return s.wp.pop(); }
  deal(p) { while (p.d.hand.length < this.cfg.set.hand) { const k = this.white(); if (!k) break; p.d.hand.push(k); } }
  setMine(p, text) {
    const list = parseList(String(text).slice(0, 60000), MAX_OWN), key = k => k.c + k.t.toLowerCase(), s = this.s;
    const old = this.cfg.custom.filter(k => k.by === p.id), now = new Set(list.map(key)), had = new Set(old.map(key));
    this.cfg.custom = [...this.cfg.custom.filter(k => k.by !== p.id), ...list.map(k => ({ ...k, by: p.id, name: p.name }))];
    if (!s) return;
    const drop = new Set(old.map(key).filter(k => !now.has(k)));
    for (const pile of ['bp', 'bd', 'wp', 'wd']) s[pile] = s[pile].filter(k => !(k.by === p.id && drop.has(key(k))));
    const inPlay = new Set([...s.bp, ...s.bd, ...s.wp, ...s.wd, ...this.r.seats.flatMap(p => p.d.hand)].map(key));
    let added = 0;
    for (const k of list) if (!had.has(key(k)) && !inPlay.has(key(k))) {
      const pile = k.c === 'b' ? s.bp : s.wp, half = Math.floor(pile.length / 2);
      pile.splice(half + rnd(pile.length - half + 1), 0, { ...k, by: p.id, name: p.name, id: uid() }); added++; // övre halvan, så att kortet hinner dyka upp
    }
    if (added) this.r.say(`${p.name} slipped ${added} new ${added === 1 ? 'card' : 'cards'} into the deck.`);
  }

  // ---- spelets gång ----
  start() {
    const s = this.s, seats = this.r.seats;
    const cards = this.pool().map(k => ({ id: uid(), c: k.c, t: k.t, ...(k.by ? { by: k.by, name: k.name } : {}) }));
    s.bp = shuffle(cards.filter(k => k.c === 'b')); s.wp = shuffle(cards.filter(k => k.c === 'w'));
    for (const p of seats) p.d = { score: 0, hand: [] };
    s.czar = seats[rnd(seats.length)].id;
    this.next();
  }
  next() {
    const s = this.s, seats = this.r.seats, n = seats.length;
    for (const x of s.subs) s.wd.push(...x.cards);
    if (s.black) s.bd.push(s.black);
    s.subs = []; s.winner = null; s.round++;
    const at = seats.findIndex(p => p.id === s.czar);
    for (let i = 1; i <= n; i++) { const p = seats[(at + i + n) % n]; if (!p.bot && p.on) { s.czar = p.id; break; } }
    if (!s.bp.length) { s.bp = shuffle(s.bd); s.bd = []; }
    s.black = s.bp.pop();
    const pick = pickOf(s.black.t);
    for (const p of seats) if (!p.bot) this.deal(p);
    s.phase = 'play'; this.clock(1);
    for (const b of seats.filter(p => p.bot)) {
      const cards = [];
      while (cards.length < pick) { const k = this.white(); if (!k) break; cards.push(k); }
      if (cards.length === pick) s.subs.push({ pid: b.id, cards, shown: false }); else s.wd.push(...cards);
    }
  }
  redo(why) {
    const s = this.s;
    for (const x of s.subs) { const p = this.r.p(x.pid); if (p && !p.bot && !p.watch) p.d.hand.push(...x.cards); else s.wd.push(...x.cards); }
    s.subs = []; this.next();
    for (const p of this.r.seats) while (p.d.hand.length > this.cfg.set.hand) s.wd.push(p.d.hand.pop());
    if (!this.r.humans.length) s.deadline = 0;
    this.r.say(why);
  }
  clock(f) { this.s.deadline = this.cfg.set.timer ? Date.now() + this.cfg.set.timer * f * 1000 : 0; }
  waiting() {
    const s = this.s, pick = pickOf(s.black.t);
    return this.r.humans.filter(p => p.id !== s.czar && p.d.hand.length >= pick && !s.subs.some(x => x.pid === p.id));
  }
  check() {
    const s = this.s;
    if (s.phase !== 'play' || this.waiting().length) return;
    if (!s.subs.some(x => !this.r.p(x.pid)?.bot)) return; // vänta på minst ett svar från en människa
    this.judge();
  }
  judge() { shuffle(this.s.subs); this.s.phase = 'judge'; this.clock(1.5); }
  hurry() {
    const s = this.s;
    if (s.phase === 'play') {
      const pick = pickOf(s.black.t), late = this.waiting();
      for (const p of late) {
        const cards = shuffle([...p.d.hand]).slice(0, pick);
        p.d.hand = p.d.hand.filter(k => !cards.includes(k));
        s.subs.push({ pid: p.id, cards, shown: false });
      }
      if (late.length) this.r.say(`Time's up. Random cards for ${late.map(p => p.name).join(', ')}.`);
      if (s.subs.length && this.r.humans.length > 1) this.judge(); else this.clock(1);
    } else if (s.phase === 'judge') {
      s.subs.forEach(x => { x.shown = true; });
      this.win(rnd(s.subs.length)); this.r.say('The judge fell asleep. A random answer wins.');
    }
  }
  win(i) {
    const s = this.s, x = s.subs[i], q = this.r.p(x.pid), p = q && !q.watch ? q : null;
    s.winner = i; if (p) p.d.score++;
    s.wins.push({ name: q ? q.name : 'Someone who left', black: s.black.t, cards: x.cards.map(k => k.t) });
    s.phase = p && p.d.score >= this.cfg.set.goal ? 'over' : 'result';
    s.deadline = s.phase === 'result' && this.cfg.set.timer ? Date.now() + 20000 : 0;
  }
  tick(now) {
    const s = this.s; if (!s.deadline || now < s.deadline) return false;
    if (s.phase === 'result') this.next(); else this.hurry();
    return true;
  }
  nextAt() { return this.s.deadline || null; }

  // ---- kommandon ----
  act(p, a) {
    if (a.do === 'mine') { if (p.host) this.setMine(p, a.text); return; }
    const s = this.s; if (!s) return;
    const live = ['play', 'judge'].includes(s.phase);
    if (p.host && live && a.do === 'hurry') return this.hurry();
    if (p.host && live && a.do === 'skip') return this.redo('The host skipped the round.');
    if (a.do === 'next' && (!p.watch || p.host)) { if (s.phase === 'result' && a.r === s.round) this.next(); return; }
    if (p.watch) return;
    const czar = s.czar === p.id, at = s.subs.findIndex(x => x.pid === p.id);
    switch (a.do) {
      case 'play': {
        const pick = pickOf(s.black.t);
        if (s.phase !== 'play' || czar || at >= 0 || !Array.isArray(a.cards) || a.cards.length !== pick) return;
        const ids = a.cards.map(k => String(k?.id)), cards = ids.map(id => p.d.hand.find(k => k.id === id));
        if (new Set(ids).size !== pick || cards.includes(undefined)) return;
        p.d.hand = p.d.hand.filter(k => !cards.includes(k));
        s.subs.push({ pid: p.id, cards, shown: false });
        return this.check();
      }
      case 'undo':
        if (s.phase === 'play' && at >= 0) { p.d.hand.push(...s.subs[at].cards); s.subs.splice(at, 1); }
        return;
      case 'swap': {
        if (s.phase !== 'play' || czar || p.d.score < 1 || at >= 0) return;
        p.d.score--; const old = p.d.hand; p.d.hand = []; this.deal(p); s.wd.push(...old);
        return this.r.say(`${p.name} swapped their whole hand for 1 point.`);
      }
      case 'show': if (s.phase === 'judge' && czar && Number.isInteger(a.i) && s.subs[a.i]) s.subs[a.i].shown = true; return;
      case 'win': if (s.phase === 'judge' && czar && Number.isInteger(a.i) && s.subs[a.i] && s.subs.every(x => x.shown)) this.win(a.i); return;
    }
  }

  // ---- det var och en får se: aldrig andras händer eller vem som lagt vad ----
  tag(p) {
    const s = this.s, open = ['result', 'over'].includes(s.phase);
    return { score: p.d.score, czar: s.czar === p.id, done: s.phase === 'play' && s.subs.some(x => x.pid === p.id), won: open && s.winner !== null && s.subs[s.winner]?.pid === p.id };
  }
  view(p) {
    const s = this.s, open = ['result', 'over'].includes(s.phase), me = p && !p.watch ? p : null;
    const c = k => ({ id: k.id, t: k.t, ...(k.name ? { name: k.name } : {}) }), mine = me && s.subs.find(x => x.pid === me.id);
    return {
      phase: s.phase, round: s.round, czar: !!me && s.czar === me.id, black: s.black && c(s.black), pick: s.black ? pickOf(s.black.t) : 0,
      hand: me ? me.d.hand.map(c) : [], played: mine ? mine.cards.map(c) : null,
      subs: s.phase === 'play' ? s.subs.length : s.subs.map((x, i) => ({
        cards: x.shown || open ? x.cards.map(c) : null, n: x.cards.length,
        ...(open ? { name: this.r.p(x.pid)?.name || 'Someone who left', win: i === s.winner } : {}),
      })),
      left: s.deadline ? Math.max(0, s.deadline - Date.now()) : null,
      wins: s.phase === 'over' ? s.wins : null,
    };
  }
};
