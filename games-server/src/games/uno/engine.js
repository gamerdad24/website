// Reglerna för Last Card (som Uno). Handen ligger i p.d.hand, resten i this.s.
// Kort: { id, c: 'r'|'b'|'g'|'y'|'w' (w = joker), k: '0'-'9' | 'skip' | 'rev' | '+2' | 'wild' | '+4' }
import { uid, rnd, shuffle } from '../../party.js';

const COLORS = ['r', 'b', 'g', 'y'];
const OPTS = { stack: [0, 1, 2], hand: [5, 7, 10], goal: [1, 3, 200, 500], timer: [0, 15, 30, 60] };
const TOGGLES = ['seven', 'jump', 'till', 'bluff'];
// Spelstilar. Ett val fyller i reglerna, och värden kan sedan ändra dem en och en.
export const STYLES = [
  { stack: 0, seven: false, jump: false, till: false, bluff: true, hand: 7 },                      // Classic
  { stack: 1, seven: false, jump: false, till: false, bluff: false, hand: 7 },                     // Stacking
  { stack: 0, seven: true, jump: false, till: false, bluff: false, hand: 7 },                      // Seven-Zero
  { stack: 2, seven: true, jump: true, till: true, bluff: false, hand: 7 },                        // Chaos
  { stack: 1, seven: false, jump: false, till: false, bluff: false, hand: 5, goal: 1, timer: 15 }, // Quick
];
const NAME = { r: 'red', b: 'blue', g: 'green', y: 'yellow' };
const label = k => (k.c === 'w' ? '' : NAME[k.c] + ' ') + ({ skip: 'skip', rev: 'reverse', wild: 'wild', '+4': 'wild +4' }[k.k] || k.k);
export const points = k => (k.c === 'w' ? 50 : /^\d$/.test(k.k) ? +k.k : 20);

export class Uno {
  static maxPlayers = 10;
  static maxBots = 5;
  static lateJoin = true;
  static config() { return { set: { goal: 1, timer: 0, ...STYLES[0] } }; }

  constructor(room) { this.r = room; }
  get s() { return this.r.s.g; }
  get set_() { return this.r.s.cfg.uno.set; }
  fresh() { return { phase: 'play', round: 0, deck: [], pile: [], color: 'r', dir: 1, turn: null, first: null, pend: 0, drawn: null, bluff: null, open: null, openAt: 0, at: 0, deadline: 0, winner: null, gain: 0, log: [], n: 0 }; }

  // ---- lobbyn ----
  set(a) {
    const set = this.set_;
    if (a.k === 'style' && Object.hasOwn(STYLES, a.v)) { if (this.style === 4) set.timer = 0; Object.assign(set, STYLES[a.v]); }
    else if (Object.hasOwn(OPTS, a.k) && OPTS[a.k].includes(a.v)) set[a.k] = a.v;
    else if (TOGGLES.includes(a.k)) set[a.k] = !!a.v;
  }
  get style() { return STYLES.findLastIndex(s => Object.keys(s).every(k => s[k] === this.set_[k])); }
  lobby() {
    const n = this.r.seats.filter(p => p.on).length;
    return { err: !this.r.humans.length || n < 2 ? 'You need at least two players. Computer players count.' : null, style: this.style };
  }

  // ---- hjälpare ----
  get top() { return this.s.pile.at(-1); }
  after(id, n = 1) { const a = this.r.seats, i = a.findIndex(p => p.id === id), m = a.length; return a[(((i + this.s.dir * n) % m) + m) % m]; }
  log(t, x = {}) { const s = this.s; s.log = [...s.log, { n: ++s.n, t, ...x }].slice(-5); }
  take(p, n) {
    const s = this.s, got = [];
    while (got.length < n) {
      if (!s.deck.length) { const top = s.pile.pop(); s.deck = shuffle(s.pile); s.pile = [top]; if (!s.deck.length) break; }
      got.push(s.deck.pop());
    }
    p.d.hand.push(...got); p.d.called = false; if (s.open === p.id) s.open = null;
    return got;
  }
  ok(k) {
    const s = this.s, top = this.top, { stack } = this.set_;
    if (s.pend) return stack === 1 ? k.k === top.k : stack === 2 ? k.k === '+4' || (k.k === '+2' && (top.k === '+2' || k.c === s.color)) : false;
    if (s.drawn && s.drawn !== k.id) return false;
    return k.c === 'w' || k.c === s.color || k.k === top.k;
  }
  jumps(k) { return this.set_.jump && !this.s.pend && k.c !== 'w' && k.c === this.top.c && k.k === this.top.k; }
  // Bestämmer när datorn (eller någon som tappat kontakten) gör sitt drag, och när tiden går ut.
  ready() {
    const s = this.s, p = this.r.p(s.turn), now = Date.now(), { timer } = this.set_;
    s.at = s.deadline = 0;
    if (s.phase !== 'play') { if (s.phase === 'result' && timer) s.deadline = now + 20000; return; }
    if (p.bot || !p.on) s.at = now + (s.open ? 2200 : 1100) + rnd(900); else if (timer) s.deadline = now + timer * 1000;
  }
  go(p) { this.s.turn = p.id; this.s.drawn = null; this.ready(); }

  // ---- spelare kommer och går ----
  add(p) { p.d = { hand: [], score: 0, wins: 0, called: false }; if (this.s.phase === 'play') this.take(p, this.set_.hand); }
  back() { this.ready(); }
  gone(p) { if (this.s.turn === p.id) this.ready(); }
  drop(p) {
    const s = this.s, left = this.r.seats.filter(q => q !== p); if (s.phase === 'over') return;
    s.pile.unshift(...p.d.hand); p.d.hand = []; if (s.open === p.id) s.open = null;
    if (s.first === p.id) s.first = this.after(p.id).id;
    if (left.length < 2) { s.phase = 'over'; s.winner = left[0]?.id || null; s.gain = 0; this.ready(); return; }
    if (s.winner === p.id) s.winner = null;
    if (s.turn === p.id) { const q = this.after(p.id); s.bluff = null; if (s.phase === 'play') this.go(q); else s.turn = q.id; }
  }

  // ---- spelets gång ----
  start() {
    for (const p of this.r.seats) p.d = { hand: [], score: 0, wins: 0, called: false };
    this.s.first = this.r.seats[rnd(this.r.seats.length)].id; this.round();
  }
  round() {
    const s = this.s, seats = this.r.seats, deck = [];
    for (let d = seats.length > 7 ? 2 : 1; d > 0; d--) {
      for (const c of COLORS) for (const k of ['0', ...'123456789', ...'123456789', 'skip', 'skip', 'rev', 'rev', '+2', '+2']) deck.push({ id: uid(), c, k });
      for (const k of ['wild', '+4']) for (let i = 0; i < 4; i++) deck.push({ id: uid(), c: 'w', k });
    }
    Object.assign(s, { phase: 'play', round: s.round + 1, deck: shuffle(deck), pile: [], dir: 1, pend: 0, bluff: null, open: null, winner: null, gain: 0, log: [] });
    for (const p of seats) { p.d.hand = s.deck.splice(-this.set_.hand); p.d.called = false; }
    const i = s.deck.findLastIndex(k => /^\d$/.test(k.k)); s.pile = s.deck.splice(i, 1); s.color = this.top.c; // börja alltid med en siffra
    const p = this.r.p(s.first); this.log(`${p.name} starts.`); this.go(p);
  }
  play(p, a) {
    const s = this.s, k = p.d.hand.find(k => k.id === String(a.id)), mine = s.turn === p.id, set = this.set_;
    if (!k || (mine ? !this.ok(k) : !this.jumps(k))) return;
    if (k.c === 'w' && !COLORS.includes(a.color)) return;
    const more = p.d.hand.length > 1, swap = set.seven && k.k === '7' && more ? this.r.p(String(a.to)) : null;
    if (set.seven && k.k === '7' && more && (!swap || swap.watch || swap === p)) return;
    const before = s.color;
    p.d.hand = p.d.hand.filter(x => x !== k); s.pile.push(k); s.color = k.c === 'w' ? a.color : k.c; s.drawn = null; s.open = null; s.bluff = null;
    let say = mine ? `${p.name} played ${label(k)}` : `${p.name} jumped in with ${label(k)}`, n = 1;
    if (k.c === 'w') say += ` and picked ${NAME[s.color]}`;
    if (k.k === 'skip') { n = 2; say += `. ${this.after(p.id).name} is skipped`; }
    if (k.k === 'rev') { s.dir *= -1; if (this.r.seats.length === 2) n = 2; }
    if (k.k === '+2') s.pend += 2;
    if (k.k === '+4') { s.pend += 4; if (set.bluff) s.bluff = { by: p.id, fair: !p.d.hand.some(x => x.c === before) }; }
    if (swap) { [p.d.hand, swap.d.hand] = [swap.d.hand, p.d.hand]; p.d.called = swap.d.called = false; say += ` and swapped hands with ${swap.name}`; }
    if (set.seven && k.k === '0' && more) {
      const seats = this.r.seats, hands = seats.map(q => q.d.hand);
      seats.forEach((q, i) => { q.d.hand = hands[(i - s.dir + seats.length) % seats.length]; q.d.called = false; }); say += '. Everyone passes their hand on';
    }
    this.log(say + '.', { card: true });
    if (!p.d.hand.length) return this.win(p);
    if (p.d.hand.length === 1 && !p.d.called) { s.open = p.id; s.openAt = this.r.seats.some(q => q.bot && q !== p) ? Date.now() + 2500 + rnd(2500) : 0; }
    this.go(this.after(p.id, n));
  }
  draw(p) {
    const s = this.s; if (s.turn !== p.id || s.drawn) return;
    if (s.open !== p.id) s.open = null;
    if (s.pend) { const n = this.take(p, s.pend).length; s.pend = 0; s.bluff = null; this.log(`${p.name} drew ${n} cards.`); return this.go(this.after(p.id)); }
    let got = this.take(p, 1), n = got.length;
    while (this.set_.till && got.length && !this.ok(got[0]) && n < 40) { got = this.take(p, 1); n += got.length; }
    this.log(`${p.name} drew ${n === 1 ? 'a card' : n + ' cards'}.`);
    if (got.length && this.ok(got[0])) { s.drawn = got[0].id; this.ready(); } else this.go(this.after(p.id));
  }
  pass(p) { if (this.s.turn === p.id && this.s.drawn) this.go(this.after(p.id)); }
  challenge(p) {
    const s = this.s, b = s.bluff; if (!b || s.turn !== p.id || !s.pend) return;
    const q = this.r.p(b.by), n = s.pend; s.bluff = null; s.pend = 0;
    if (!b.fair && q && !q.watch) { this.take(q, n); this.log(`${p.name} called the bluff! ${q.name} draws ${n}.`); this.go(p); } else { this.take(p, n + 2); this.log(`${p.name} was wrong about the bluff and draws ${n + 2}.`); this.go(this.after(p.id)); }
  }
  win(p) {
    const s = this.s, { goal } = this.set_;
    if (s.pend) { this.take(this.after(p.id), s.pend); s.pend = 0; }
    s.gain = this.r.seats.filter(q => q !== p).flatMap(q => q.d.hand).reduce((a, k) => a + points(k), 0);
    p.d.score += s.gain; p.d.wins++; s.winner = p.id; s.first = this.after(p.id).id; s.open = null;
    s.phase = (goal < 10 ? p.d.wins >= goal : p.d.score >= goal) ? 'over' : 'result'; this.ready();
  }

  // ---- datorn ----
  auto(p) {
    const s = this.s;
    if (!p.bot) { if (s.drawn) return this.pass(p); this.draw(p); if (s.turn === p.id && s.drawn) this.pass(p); return; } // borta eller för långsam: dra och passa
    const hand = p.d.hand, can = hand.filter(k => this.ok(k));
    if (s.bluff && s.pend && !can.length && rnd(6) === 0) return this.challenge(p);
    if (!can.length) return s.drawn ? this.pass(p) : this.draw(p);
    const danger = this.after(p.id).d.hand.length <= 2, count = c => hand.filter(k => k.c === c).length;
    const score = k => (k.c === 'w' ? (danger && k.k === '+4' ? 60 : 5) : 20 + count(k.c) * 2 + (/^\d$/.test(k.k) ? +k.k / 3 : danger ? 30 : 8)) + rnd(4);
    const k = can.map(k => [score(k), k]).sort((a, b) => b[0] - a[0])[0][1];
    if (hand.length === 2) p.d.called = rnd(100) < 85;
    const to = this.r.seats.filter(q => q !== p).sort((a, b) => a.d.hand.length - b.d.hand.length)[0];
    this.play(p, { id: k.id, color: [...COLORS].sort((a, b) => count(b) - count(a))[0], to: to.id });
  }
  caught(q, by) { this.s.open = null; this.take(q, 2); this.log(`${by.name} caught ${q.name}, who forgot to call last card. Draw 2!`); }
  tick(now) {
    const s = this.s; if (!this.r.humans.length) return false;
    if (s.phase === 'result') { if (s.deadline && now >= s.deadline) { this.round(); return true; } return false; }
    if (s.phase !== 'play') return false;
    if (s.open && s.openAt && now >= s.openAt) {
      s.openAt = 0; const q = this.r.p(s.open), bots = this.r.seats.filter(b => b.bot && b !== q);
      if (bots.length && rnd(100) < 60) { this.caught(q, bots[rnd(bots.length)]); return true; }
    }
    if ((s.at && now >= s.at) || (s.deadline && now >= s.deadline)) { this.auto(this.r.p(s.turn)); return true; }
    return false;
  }
  nextAt() {
    const s = this.s; if (!this.r.humans.length || s.phase === 'over') return null;
    const t = [s.at, s.deadline, s.open && s.openAt].filter(Boolean); return t.length ? Math.min(...t) : null;
  }

  // ---- kommandon ----
  act(p, a) {
    const s = this.s; if (!s) return;
    if (a.do === 'next') { if (s.phase === 'result' && a.r === s.round && (!p.watch || p.host)) this.round(); return; }
    if (p.host && a.do === 'hurry') { if (s.phase === 'play' && !this.r.p(s.turn).bot) this.auto(this.r.p(s.turn)); return; }
    if (p.watch || s.phase !== 'play') return;
    switch (a.do) {
      case 'play': return this.play(p, a);
      case 'draw': return this.draw(p);
      case 'pass': return this.pass(p);
      case 'challenge': return this.challenge(p);
      case 'call': // "Last card!": innan man lägger sitt näst sista kort, eller snabbt efteråt
        if (p.d.called || !(p.d.hand.length === 1 || (p.d.hand.length === 2 && s.turn === p.id))) return;
        p.d.called = true; if (s.open === p.id) s.open = null; this.log(`${p.name}: Last card!`); return;
      case 'catch': { const q = this.r.p(String(a.id)); if (q && q !== p && s.open === q.id) this.caught(q, p); return; }
    }
  }

  // ---- det var och en får se ----
  tag(p) { const s = this.s; return { n: p.d.hand.length, score: p.d.score, wins: p.d.wins, turn: s.phase === 'play' && s.turn === p.id, called: !!p.d.called, open: s.open === p.id, won: s.winner === p.id }; }
  view(p) {
    const s = this.s, me = p && !p.watch ? p : null, mine = !!me && s.turn === me.id && s.phase === 'play', end = s.phase !== 'play';
    return {
      phase: s.phase, round: s.round, mine, top: this.top, under: s.pile.slice(-4, -1), color: s.color, dir: s.dir, pend: s.pend, deck: s.deck.length, log: s.log.slice(-3), drawn: mine ? s.drawn : null,
      hand: me ? me.d.hand.map(k => ({ ...k, ok: !end && (mine ? this.ok(k) : this.jumps(k)) })) : [],
      bluff: mine && !!s.bluff && s.pend > 0, gain: s.gain, left: s.deadline ? Math.max(0, s.deadline - Date.now()) : null,
      hands: end ? Object.fromEntries(this.r.seats.map(q => [q.id, q.d.hand])) : null,
    };
  }
}
