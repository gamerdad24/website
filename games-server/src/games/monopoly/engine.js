// Reglerna för Kindergarten Tycoon (som Monopol). Namn, priser och kort ligger i /monopoly/board.js.
// p.d = { cash, pos, jail (försök kvar i skamvrån), passes, out, place }. s.own[i] = { by, h (0-5), m (belånad) }.
import { uid, rnd, shuffle } from '../../party.js';
import { TILES, SETS, CARDS, RAIL, WORDS, money, setTiles } from '../../../../monopoly/board.js';

const N = TILES.length, JAIL = TILES.findIndex(t => t.k === 'jail'), BAIL = 50, SALARY = 200;
const OPTS = { cash: [1000, 1500, 2000, 3000], deal: [0, 2, 3, 4], limit: [0, 30, 60, 90], timer: [0, 30, 60, 120] };
const TOGGLES = ['auction', 'pot', 'dbl'];
// Spelstilar: fyller i reglerna, som värden sedan kan ändra en och en.
export const STYLES = [
  { cash: 1500, auction: true, pot: false, dbl: false, deal: 0, limit: 0, timer: 0 },   // Classic
  { cash: 1500, auction: false, pot: true, dbl: true, deal: 0, limit: 0, timer: 0 },    // House rules
  { cash: 1500, auction: true, pot: false, dbl: false, deal: 3, limit: 30, timer: 30 }, // Quick
  { cash: 3000, auction: true, pot: true, dbl: true, deal: 2, limit: 60, timer: 0 },    // Rich kids
];
const int = n => Number.isSafeInteger(n);

export class Monopoly {
  static maxPlayers = 8;
  static maxBots = 5;
  static lateJoin = false;
  static config() { return { set: { ...STYLES[0] } }; }

  constructor(room) { this.r = room; }
  get s() { return this.r.s.g; }
  get o() { return this.r.s.cfg.monopoly.set; }
  get alive() { return this.r.seats.filter(p => !p.d.out); }
  fresh() { return { phase: 'play', round: 0, turn: null, step: 'roll', dice: null, rolls: 0, again: false, doubles: 0, own: {}, pot: 0, debts: [], then: null, auction: null, offers: [], decks: { surprise: [], lunchbox: [] }, card: null, log: [], n: 0, at: 0, deadline: 0, until: 0, winner: null, asked: {}, quit: null }; }

  // ---- lobbyn ----
  set(a) {
    if (a.k === 'style' && Object.hasOwn(STYLES, a.v)) Object.assign(this.o, STYLES[a.v]);
    else if (Object.hasOwn(OPTS, a.k) && OPTS[a.k].includes(a.v)) this.o[a.k] = a.v;
    else if (TOGGLES.includes(a.k)) this.o[a.k] = !!a.v;
  }
  lobby() {
    const n = this.r.seats.filter(p => p.on).length;
    return { err: !this.r.humans.length || n < 2 ? 'You need at least two players. Computer players count.' : null, style: STYLES.findIndex(s => Object.keys(s).every(k => s[k] === this.o[k])) };
  }

  // ---- hjälpare ----
  log(t, by) { const s = this.s; s.log = [...s.log, { n: ++s.n, t, by: by?.id }].slice(-12); }
  owns(p, set) { return setTiles(set).filter(i => this.s.own[i]?.by === p.id); }
  full(p, set) { return this.owns(p, set).length === setTiles(set).length; }
  built(set) { return setTiles(set).some(i => this.s.own[i]?.h > 0); }
  rent(i, mult = 1) {
    const s = this.s, t = TILES[i], o = s.own[i], p = this.r.p(o.by), n = this.owns(p, t.set).length;
    if (t.k === 'rail') return RAIL[n - 1] * mult;
    if (t.k === 'util') return (s.dice[0] + s.dice[1]) * (n > 1 || mult > 1 ? 10 : 4);
    return o.h ? t.rent[o.h] : t.rent[0] * (this.full(p, t.set) ? 2 : 1);
  }
  worth(p) { return Object.entries(this.s.own).reduce((a, [i, o]) => o.by !== p.id ? a : a + TILES[i].price / (o.m ? 2 : 1) + (o.h ? o.h * SETS[TILES[i].set].house : 0), p.d.cash || 0); }
  // Vems drag väntar vi på? Den som är skyldig pengar går före den som har turen.
  get actor() { const s = this.s; return s.phase !== 'play' || s.auction ? null : this.r.p(s.debts[0]?.who || s.turn); }
  // När sidan har visat klart det som just hände (se steps() i monopoly/app.js). Datorn väntar tills alla har hunnit se det.
  seen() {
    const s = this.s, now = Date.now(), [rolls, n] = s.saw || [0, 0], more = s.n - n; s.saw = [s.rolls, s.n]; s.free = Math.max(s.free || 0, now);
    if (more > 0) s.free += s.rolls > rolls ? 2800 + (s.way || 0) + (s.card ? 2600 : 0) + (more > 1 ? 1400 : 0) : 1500;
    return s.free;
  }
  ready() {
    const s = this.s, p = this.actor, now = Date.now(), free = this.seen(); s.at = s.deadline = 0; if (!p) return;
    if (p.bot || !p.on) s.at = free + (s.step === 'end' && !s.debts.length ? 300 : 700) + rnd(500); else if (this.o.timer) s.deadline = free + this.o.timer * 1000;
  }
  step(x) { this.s.step = x; this.ready(); }

  // ---- pengar ----
  move(p, n, to) { p.d.cash -= n; const q = to && this.r.p(to); if (q && !q.d.out) q.d.cash += n; else if (this.o.pot) this.s.pot += n; }
  pay(p, n, to = null) { if (n <= 0) return; if (p.d.cash >= n && !this.s.debts.some(d => d.who === p.id)) this.move(p, n, to); else this.s.debts.push({ who: p.id, n, to }); }
  settle(p) {
    const s = this.s; let d, did = false;
    while ((d = s.debts.find(d => d.who === p.id)) && p.d.cash >= d.n) { s.debts.splice(s.debts.indexOf(d), 1); this.move(p, d.n, d.to); this.log(`${p.name} paid ${money(d.n)}.`, p); did = true; }
    if (did) { if (s.debts.length) this.ready(); else this.resume(); }
  }
  // Fortsätter turen när inget längre är i vägen.
  resume() {
    const s = this.s; if (s.debts.length || s.auction) return this.ready();
    const go = s.then, p = this.r.p(s.turn); s.then = null;
    if (s.quit) { const q = this.r.p(s.quit); s.quit = null; return this.begin(q); } // den som hade turen har lämnat
    if (go) return this.walk(p, go);
    this.step(s.again && !p.d.jail ? 'roll' : 'end');
  }

  // ---- start, turordning och slut ----
  start() {
    const s = this.s, seats = this.r.seats;
    for (const p of seats) p.d = { cash: this.o.cash, pos: 0, jail: 0, passes: 0, out: false };
    if (this.o.limit) s.until = Date.now() + this.o.limit * 60000;
    if (this.o.deal) {
      const pile = shuffle(TILES.map((t, i) => (t.price ? i : -1)).filter(i => i >= 0)), n = Math.min(this.o.deal, Math.floor(pile.length / seats.length));
      for (const p of seats) for (let i = 0; i < n; i++) s.own[pile.pop()] = { by: p.id, h: 0, m: false };
      this.log(`Everyone starts with ${n} properties.`);
    }
    const p = seats[rnd(seats.length)]; s.round = 1; this.log(`${p.name} goes first.`, p); this.begin(p);
  }
  after(p) { const a = this.r.seats, i = a.indexOf(p); for (let n = 1; n <= a.length; n++) { const q = a[(i + n) % a.length]; if (!q.d.out) return q; } return p; }
  begin(p) { const s = this.s; Object.assign(s, { turn: p.id, doubles: 0, again: false, then: null }); this.step('roll'); }
  next(from = this.r.p(this.s.turn)) {
    const s = this.s, a = this.r.seats, p = this.after(from);
    if (a.indexOf(p) <= a.indexOf(from)) s.round++;
    if (s.until && Date.now() >= s.until) return this.finish('Time is up.');
    this.begin(p);
  }
  finish(why) {
    const s = this.s, a = [...this.alive].sort((x, y) => this.worth(y) - this.worth(x));
    a.forEach((p, i) => { p.d.place = i + 1; }); s.winner = a[0]?.id || null; s.phase = 'over'; s.auction = null; s.offers = []; s.debts = []; this.log(why); this.ready();
  }

  // ---- tärningar och rutor ----
  roll(p) {
    const s = this.s, a = 1 + rnd(6), b = 1 + rnd(6), dbl = a === b; s.dice = [a, b]; s.rolls++; s.card = null; s.way = 0;
    if (p.d.jail) {
      if (dbl) { p.d.jail = 0; this.log(`${p.name} rolled a double and leaves ${WORDS.jail}.`, p); return this.walk(p, a + b); }
      if (--p.d.jail) { this.log(`${p.name} rolled ${a} and ${b}. No double, so no way out.`, p); return this.step('end'); }
      this.log(`${p.name} missed three times and pays ${money(BAIL)} to leave.`, p); s.then = a + b; this.pay(p, BAIL); return this.resume();
    }
    s.again = dbl;
    if (dbl && ++s.doubles === 3) { this.log(`${p.name} rolled three doubles in a row. That is cheating.`, p); return this.jail(p); }
    this.log(`${p.name} rolled ${a + b}${dbl ? ', a double' : ''}.`, p); this.walk(p, a + b);
  }
  walk(p, n, mult) {
    const to = p.d.pos + n, far = Math.abs(n); p.d.pos = (to + N) % N; this.s.way = (this.s.way || 0) + Math.max(0, far - 13) * 50 + Math.min(far, 13) * 145; // så länge går pjäsen på sidan (ms)
    if (to >= N) { const win = SALARY * (this.o.dbl && to === N ? 2 : 1); p.d.cash += win; this.log(`${p.name} got ${money(win)} at ${TILES[0].name}.`, p); }
    this.land(p, mult);
  }
  jail(p) { const s = this.s; p.d.pos = JAIL; p.d.jail = 3; s.again = false; s.then = null; this.log(`${p.name} was sent to ${WORDS.jail}.`, p); this.step('end'); }
  land(p, mult) {
    const s = this.s, i = p.d.pos, t = TILES[i], o = s.own[i];
    if (t.price) {
      if (!o) return this.step('buy');
      const q = this.r.p(o.by);
      if (q !== p && o.m) this.log(`${t.name} is mortgaged, so ${p.name} stays for free.`, p);
      else if (q !== p) { const n = this.rent(i, mult); this.log(`${p.name} owes ${q.name} ${money(n)} for ${t.name}.`, p); this.pay(p, n, q.id); }
    } else if (t.k === 'tax') { this.log(`${t.name}: ${p.name} pays ${money(t.n)}.`, p); this.pay(p, t.n); }
    else if (t.k === 'free' && s.pot) { p.d.cash += s.pot; this.log(`${p.name} takes the whole pot: ${money(s.pot)}!`, p); s.pot = 0; }
    else if (t.k === 'gojail') return this.jail(p);
    else if (CARDS[t.k]) return this.draw(p, t.k);
    this.resume();
  }
  draw(p, k) {
    const s = this.s; if (!s.decks[k].length) s.decks[k] = shuffle(CARDS[k].map((_, i) => i));
    const c = CARDS[k][s.decks[k].pop()]; s.card = { k, t: c.t, by: p.id, cash: c.cash || 0 }; this.log(`${p.name} drew a card: ${c.t}`, p);
    const at = p.d.pos, fwd = i => (i - at + N) % N;
    if (c.jail) return this.jail(p);
    if (c.go !== undefined) return this.walk(p, fwd(c.go) || N);
    if (c.back) return this.walk(p, -c.back);
    if (c.near) return this.walk(p, Math.min(...setTiles(c.near).map(i => fwd(i) || N)), 2);
    if (c.pass) p.d.passes++;
    if (c.cash > 0) p.d.cash += c.cash; else if (c.cash) this.pay(p, -c.cash);
    if (c.each) for (const q of this.alive) if (q !== p) { if (c.each > 0) this.pay(q, c.each, p.id); else this.pay(p, -c.each, q.id); }
    if (c.fix) { const n = Object.values(s.own).reduce((a, o) => a + (o.by !== p.id || !o.h ? 0 : o.h === 5 ? c.fix[1] : o.h * c.fix[0]), 0); this.log(n ? `That costs ${money(n)}.` : 'Nothing to repair.', p); this.pay(p, n); }
    this.resume();
  }

  // ---- köpa, auktion ----
  take(p, i, n) { p.d.cash -= n; this.s.own[i] = { by: p.id, h: 0, m: false }; this.log(`${p.name} bought ${TILES[i].name} for ${money(n)}.`, p); }
  buy(p) { const i = p.d.pos, t = TILES[i]; if (p.d.cash < t.price) return; this.take(p, i, t.price); this.resume(); }
  decline(p) {
    const s = this.s, i = p.d.pos; if (!this.o.auction) { this.log(`${p.name} did not buy ${TILES[i].name}.`, p); return this.resume(); }
    this.log(`${TILES[i].name} goes to auction.`); s.auction = { i, bid: 0, by: null, no: [], ends: Date.now() + 12000, max: {}, at: Date.now() + 1500 };
    for (const q of this.alive) if (q.bot) s.auction.max[q.id] = Math.min(q.d.cash - 40, Math.round(this.value(q, i) * (.65 + rnd(45) / 100)));
    this.ready(); this.hammer();
  }
  bid(p, n) { const a = this.s.auction; if (!int(n) || n <= a.bid || n > p.d.cash || a.by === p.id) return; Object.assign(a, { bid: n, by: p.id, no: a.no.filter(x => x !== p.id), ends: Math.max(a.ends, Date.now() + 7000), at: Date.now() + 1100 + rnd(900) }); this.hammer(); }
  // Slår klubban direkt om ingen annan kan eller vill bjuda mer.
  hammer(force) {
    const s = this.s, a = s.auction, can = this.alive.filter(p => p.id !== a.by && p.d.cash > a.bid && !a.no.includes(p.id) && (p.bot ? a.max[p.id] > a.bid : p.on));
    if (can.length && !force) return;
    s.auction = null; if (a.by) this.take(this.r.p(a.by), a.i, a.bid); else this.log(`Nobody wanted ${TILES[a.i].name}.`); this.resume();
  }

  // ---- bygga och belåna ----
  canBuild(p, i) { const s = this.s, t = TILES[i], o = s.own[i]; return t?.k === 'street' && o?.by === p.id && o.h < 5 && this.full(p, t.set) && setTiles(t.set).every(j => !s.own[j].m && s.own[j].h >= o.h) && p.d.cash >= SETS[t.set].house; }
  canSell(p, i) { const s = this.s, o = s.own[i]; return o?.by === p.id && o.h > 0 && setTiles(TILES[i].set).every(j => s.own[j].h <= o.h); }
  canMort(p, i) { const o = this.s.own[i]; return o?.by === p.id && !o.m && !this.built(TILES[i].set); }
  lift(i) { return Math.ceil(TILES[i].price * .55); }
  build(p, i) { const t = TILES[i], o = this.s.own[i]; p.d.cash -= SETS[t.set].house; o.h++; this.log(`${p.name} built a ${o.h === 5 ? WORDS.hotel : WORDS.house} on ${t.name}.`, p); }
  sell(p, i) { p.d.cash += SETS[TILES[i].set].house / 2; this.s.own[i].h--; }
  mort(p, i) { p.d.cash += TILES[i].price / 2; this.s.own[i].m = true; }
  // Det mesta man kan få ihop utan att byta med någon.
  reach(p) { return Object.entries(this.s.own).reduce((a, [i, o]) => o.by !== p.id ? a : a + (o.h ? o.h * SETS[TILES[i].set].house / 2 : 0) + (o.m ? 0 : TILES[i].price / 2), p.d.cash); }
  raise(p, n) {
    const mine = () => TILES.map((_, i) => i).filter(i => this.s.own[i]?.by === p.id);
    while (p.d.cash < n) {
      const m = mine().filter(i => this.canMort(p, i)).sort((a, b) => this.owns(p, TILES[a].set).length - this.owns(p, TILES[b].set).length || TILES[a].price - TILES[b].price), loose = m.find(i => !this.full(p, TILES[i].set));
      const h = mine().filter(i => this.canSell(p, i)).sort((a, b) => TILES[a].price - TILES[b].price)[0];
      if (loose !== undefined) this.mort(p, loose); else if (h !== undefined) this.sell(p, h); else if (m.length) this.mort(p, m[0]); else break;
    }
  }
  bankrupt(p, quit) {
    const s = this.s, debt = s.debts.find(d => d.who === p.id), to = !quit && debt?.to && this.r.p(debt.to), left = this.alive.length;
    for (const [i, o] of Object.entries(s.own)) if (o.by === p.id) { if (o.h) { p.d.cash += o.h * SETS[TILES[i].set].house / 2; o.h = 0; } if (to) o.by = to.id; else delete s.own[i]; }
    if (to) { to.d.cash += p.d.cash; to.d.passes += p.d.passes; }
    Object.assign(p.d, { cash: 0, passes: 0, jail: 0, out: true, place: left });
    s.debts = s.debts.filter(d => d.who !== p.id).map(d => (d.to === p.id ? { ...d, to: null } : d)); s.offers = s.offers.filter(o => o.from !== p.id && o.to !== p.id);
    this.log(quit ? `${p.name} left. Their properties are for sale again.` : `${p.name} is broke${to ? `. ${to.name} takes everything` : ''}.`, p);
    if (left - 1 < 2) return this.finish('Only one player is left.');
    if (s.quit === p.id) s.quit = this.after(p).id;
    if (s.turn === p.id) { s.then = null; s.again = false; if (!s.auction && !s.debts.length) return this.next(p); s.quit = this.after(p).id; }
    if (s.auction) { const a = s.auction; if (a.by === p.id) Object.assign(a, { by: null, bid: 0, no: [] }); return this.hammer(); }
    if (debt && !s.debts.length) this.resume(); else this.ready();
  }

  // ---- byteshandel ----
  side(p, x) {
    const tiles = [...new Set(Array.isArray(x?.tiles) ? x.tiles.slice(0, N) : [])], cash = x?.cash || 0, passes = x?.passes || 0;
    return int(cash) && cash >= 0 && cash <= p.d.cash && int(passes) && passes >= 0 && passes <= p.d.passes && tiles.every(i => int(i) && Object.hasOwn(this.s.own, i) && this.s.own[i].by === p.id && !this.built(TILES[i].set)) ? { cash, tiles, passes } : null;
  }
  offer(p, a) {
    const s = this.s, q = this.r.p(String(a.to)); if (!q || q === p || q.watch || q.d.out || p.d.out) return;
    const give = this.side(p, a.give), get = this.side(q, a.get); if (!give || !get || ![give, get].some(x => x.cash || x.tiles.length || x.passes)) return;
    s.offers = [...s.offers.filter(o => o.from !== p.id), { id: uid(), from: p.id, to: q.id, give, get, at: q.bot || !q.on ? Date.now() + 1800 : p.bot ? Date.now() + 40000 : 0 }]; this.log(`${p.name} made ${q.name} an offer.`, p);
  }
  deal(o) {
    const s = this.s, p = this.r.p(o.from), q = this.r.p(o.to); s.offers = s.offers.filter(x => x !== o);
    if (!this.side(p, o.give) || !this.side(q, o.get)) return this.log('The offer no longer works.');
    p.d.cash += o.get.cash - o.give.cash; q.d.cash += o.give.cash - o.get.cash; p.d.passes += o.get.passes - o.give.passes; q.d.passes += o.give.passes - o.get.passes;
    for (const i of o.give.tiles) s.own[i].by = q.id; for (const i of o.get.tiles) s.own[i].by = p.id;
    const say = x => [...x.tiles.map(i => TILES[i].name), ...(x.cash ? [money(x.cash)] : []), ...(x.passes ? [`a ${WORDS.pass}`] : [])].join(', ') || 'nothing';
    this.log(`${p.name} traded ${say(o.give)} for ${say(o.get)} with ${q.name}.`, p); this.prune(); this.settle(p); this.settle(q);
  }
  prune() { const s = this.s; s.offers = s.offers.filter(o => { const p = this.r.p(o.from), q = this.r.p(o.to); return p && q && !p.watch && !q.watch && this.side(p, o.give) && this.side(q, o.get); }); }

  // ---- datorn ----
  // Vad en ruta är värd för p, med hänsyn till vad p redan har i samma färg.
  value(p, i) { const t = TILES[i], all = setTiles(t.set).length, n = this.owns(p, t.set).filter(j => j !== i).length; return t.price * (n === all - 1 ? 2.3 : n ? 1.35 : 1) - (this.s.own[i]?.m ? t.price / 2 : 0); }
  fair(p, q, give, get) { // är bytet bra för p?
    const sum = x => x.cash + x.passes * 45 + x.tiles.reduce((a, i) => a + this.value(p, i), 0), helps = give.tiles.reduce((a, i) => a + (this.value(q, i) > TILES[i].price * 2 ? TILES[i].price : 0), 0);
    return sum(get) >= sum(give) * 1.08 + helps;
  }
  haggle(p) { // föreslår ett byte när en enda ruta saknas i en färg
    const s = this.s; if (s.round - (s.asked[p.id] ?? -3) < 4 || s.offers.some(o => o.from === p.id)) return;
    for (const set of shuffle(Object.keys(SETS))) {
      const miss = setTiles(set).filter(i => s.own[i]?.by !== p.id); if (miss.length !== 1 || !s.own[miss[0]]) continue;
      const q = this.r.p(s.own[miss[0]].by), cash = Math.min(p.d.cash - 120, Math.round(this.value(q, miss[0]) * 1.6 / 10) * 10 + TILES[miss[0]].price); if (cash < TILES[miss[0]].price) continue;
      s.asked[p.id] = s.round; return this.offer(p, { to: q.id, give: { cash }, get: { tiles: miss } });
    }
  }
  auto(p) {
    const s = this.s, debt = s.debts.find(d => d.who === p.id);
    if (debt) { this.raise(p, debt.n); return p.d.cash < debt.n ? this.bankrupt(p) : this.settle(p); }
    if (s.step === 'roll') {
      if (p.bot && p.d.jail) { const busy = Object.keys(s.own).length < 20; if (p.d.passes && busy) this.free(p, true); else if (busy && p.d.cash > 400) this.free(p); }
      return this.roll(p);
    }
    if (s.step === 'buy') { const i = p.d.pos, keep = this.value(p, i) > TILES[i].price * 2 ? 0 : 50 + rnd(80); return p.bot && p.d.cash - TILES[i].price >= keep ? this.buy(p) : this.decline(p); }
    if (p.bot) {
      for (let n = 0; n < 12; n++) { const i = TILES.map((_, i) => i).filter(i => this.canBuild(p, i) && p.d.cash - SETS[TILES[i].set].house > 180).sort((a, b) => s.own[a].h - s.own[b].h || TILES[b].price - TILES[a].price)[0]; if (i === undefined) break; this.build(p, i); }
      const m = TILES.findIndex((_, i) => s.own[i]?.by === p.id && s.own[i].m && p.d.cash - this.lift(i) > 350); if (m >= 0) { p.d.cash -= this.lift(m); s.own[m].m = false; }
      this.haggle(p);
    }
    this.next();
  }
  free(p, pass) { if (pass) p.d.passes--; else { if (p.d.cash < BAIL) return; this.move(p, BAIL); } p.d.jail = 0; this.log(pass ? `${p.name} used a ${WORDS.pass}.` : `${p.name} paid ${money(BAIL)} to leave ${WORDS.jail}.`, p); }

  // ---- klockan ----
  tick(now) {
    const s = this.s; if (s.phase !== 'play' || !this.r.humans.length) return false;
    const o = s.offers.find(o => o.at && now >= o.at);
    if (o) { const p = this.r.p(o.from), q = this.r.p(o.to); o.at = 0; if (q.bot && this.fair(q, p, o.get, o.give)) { if (s.auction) o.at = now + 2000; else this.deal(o); } else { s.offers = s.offers.filter(x => x !== o); this.log(`${q.name} said no.`, q); } return true; }
    if (s.auction) {
      const a = s.auction; if (now >= a.ends) { this.hammer(true); return true; }
      if (a.at && now >= a.at) {
        a.at = 0; const b = shuffle(this.alive.filter(p => p.bot && p.id !== a.by && a.max[p.id] > a.bid))[0];
        if (b) { const up = Math.max(10, Math.round(TILES[a.i].price / 80) * 10); this.bid(b, Math.min(a.max[b.id], a.bid + up)); } return true;
      }
      return false;
    }
    if ((s.at && now >= s.at) || (s.deadline && now >= s.deadline)) { this.auto(this.actor); return true; }
    return false;
  }
  nextAt() {
    const s = this.s; if (s.phase !== 'play' || !this.r.humans.length) return null;
    const t = [s.at, s.deadline, s.auction?.ends, s.auction?.at, ...s.offers.map(o => o.at)].filter(Boolean); return t.length ? Math.min(...t) : null;
  }

  // ---- spelare kommer och går ----
  add() { /* man går med i nästa parti */ }
  back() { if (this.s.phase === 'play') { this.ready(); if (this.s.auction) this.s.auction.ends = Math.max(this.s.auction.ends, Date.now() + 5000); } }
  gone(p) { if (this.actor === p) this.ready(); else if (this.s.auction) this.hammer(); }
  drop(p) { if (this.s.phase === 'play' && !p.d.out) this.bankrupt(p, true); }

  // ---- kommandon ----
  act(p, a) {
    const s = this.s; if (!s || s.phase !== 'play') return;
    if (a.do === 'hurry') { if (p.host) { if (s.auction) this.hammer(true); else this.auto(this.actor); } return; }
    if (p.watch || p.d.out) return;
    const i = a.i, my = s.turn === p.id && !s.debts.length && !s.auction, owes = s.debts.some(d => d.who === p.id), idle = !s.auction;
    switch (a.do) {
      case 'roll': if (my && s.step === 'roll') this.roll(p); return;
      case 'bail': case 'pass': if (my && s.step === 'roll' && p.d.jail && (a.do === 'bail' || p.d.passes)) { this.free(p, a.do === 'pass'); this.ready(); } return;
      case 'buy': if (my && s.step === 'buy') this.buy(p); return;
      case 'decline': if (my && s.step === 'buy') this.decline(p); return;
      case 'end': if (my && s.step === 'end') this.next(); return;
      case 'bid': if (s.auction) this.bid(p, a.n); return;
      case 'nobid': if (s.auction && s.auction.by !== p.id && !s.auction.no.includes(p.id)) { s.auction.no.push(p.id); this.hammer(); } return;
      case 'build': if (my && s.step !== 'buy' && int(i) && this.canBuild(p, i)) this.build(p, i); break;
      case 'sell': if (idle && int(i) && this.canSell(p, i)) { this.sell(p, i); this.log(`${p.name} sold a building on ${TILES[i].name}.`, p); this.settle(p); } break;
      case 'mort': if (idle && int(i) && this.canMort(p, i)) { this.mort(p, i); this.log(`${p.name} mortgaged ${TILES[i].name}.`, p); this.settle(p); } break;
      case 'lift': if (idle && !owes && int(i) && s.own[i]?.by === p.id && s.own[i].m && p.d.cash >= this.lift(i)) { p.d.cash -= this.lift(i); s.own[i].m = false; this.log(`${p.name} paid off ${TILES[i].name}.`, p); } break;
      case 'offer': if (idle) this.offer(p, a); return;
      case 'yes': { const o = s.offers.find(o => o.id === a.id && o.to === p.id); if (o && idle) this.deal(o); return; }
      case 'no': { const o = s.offers.find(o => o.id === a.id && (o.to === p.id || o.from === p.id)); if (o) { s.offers = s.offers.filter(x => x !== o); this.log(o.to === p.id ? `${p.name} said no.` : `${p.name} took the offer back.`, p); } return; }
      case 'broke': if (owes && idle) this.bankrupt(p); return;
    }
    if (s.phase === 'play') this.prune();
  }

  // ---- det var och en får se. Allt ligger öppet i det här spelet, utom datorns högsta bud och andras byten ----
  tag(p) { const s = this.s, d = p.d; return { cash: d.cash, pos: d.pos, jail: d.jail, passes: d.passes, out: !!d.out, place: d.place || 0, worth: this.worth(p), turn: s.phase === 'play' && s.turn === p.id, won: s.winner === p.id }; }
  view(p) {
    const s = this.s, me = p && !p.watch && !p.d.out ? p : null, a = s.auction, now = Date.now(), act = this.actor, debt = me && s.debts.find(d => d.who === me.id), ok = f => (me ? TILES.map((_, i) => i).filter(i => f(i)) : []);
    const mine = !!me && !a && s.turn === me.id && !s.debts.length && s.phase === 'play', idle = !a && s.phase === 'play';
    return {
      phase: s.phase, round: s.round, step: s.step, mine, wait: act?.id || null, dice: s.dice, rolls: s.rolls, again: s.again, pot: s.pot, card: s.card, log: s.log,
      own: Object.fromEntries(Object.entries(s.own).map(([i, o]) => [i, [o.by, o.h, o.m ? 1 : 0]])),
      can: idle ? { build: mine && s.step !== 'buy' ? ok(i => this.canBuild(me, i)) : [], sell: ok(i => this.canSell(me, i)), mort: ok(i => this.canMort(me, i)), lift: debt ? [] : ok(i => s.own[i]?.by === me?.id && s.own[i].m && me.d.cash >= this.lift(i)) } : {},
      debt: debt ? { n: debt.n, to: debt.to, reach: this.reach(me) } : null, rent: s.own ? Object.fromEntries(Object.entries(s.own).filter(([i, o]) => !o.m && TILES[i].k !== 'util').map(([i]) => [i, this.rent(+i)])) : {},
      auction: a && { i: a.i, bid: a.bid, by: a.by, no: !!me && a.no.includes(me.id) }, offers: me ? s.offers.filter(o => o.from === me.id || o.to === me.id).map(({ at, ...o }) => o) : [],
      left: a ? Math.max(0, a.ends - now) : s.deadline ? Math.max(0, s.deadline - now) : null, ends: s.until ? Math.max(0, Math.ceil((s.until - now) / 60000)) : null,
    };
  }
}
