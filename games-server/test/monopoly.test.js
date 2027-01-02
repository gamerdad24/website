import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Monopoly, STYLES } from '../src/games/monopoly/engine.js';
import { TILES, SETS, CARDS, setTiles } from '../../monopoly/board.js';
import { Party } from '../src/party.js';

const tok = i => String(i).padStart(24, 'a');
function room(n = 3, set = {}, go = true) {
  const g = new Party({ monopoly: Monopoly }, 'monopoly'), ps = Array.from({ length: n }, (_, i) => g.join({ name: 'P' + i }, tok(i)));
  for (const [k, v] of Object.entries(set)) g.act(ps[0].id, { do: 'set', k, v });
  const r = { g, ps }; if (go) { g.act(ps[0].id, { do: 'start' }); assert.ok(g.playing); r.s = g.s.g; r.e = g.g; r.e.begin(ps[0]); }
  return r;
}
const own = (r, i, p, h = 0, m = false) => { r.s.own[i] = { by: r.ps[p].id, h, m }; };
const set = (r, name, p, h) => setTiles(name).forEach(i => own(r, i, p, h));
const act = (r, p, a) => r.g.act(r.ps[p].id, typeof a === 'string' ? { do: a } : a);
// Går n steg som om tärningen visat det.
const go = (r, p, n, dice = [1, 2]) => { r.s.dice = dice; r.e.walk(r.ps[p], n); };
const D = (r, p) => r.ps[p].d;
const stack = (r, k, t) => { const i = CARDS[k].findIndex(c => t(c)); assert.ok(i >= 0); r.s.decks[k] = [i]; };

test('brädet: 40 rutor, 28 går att köpa och alla har rätt fält', () => {
  assert.equal(TILES.length, 40); assert.equal(TILES.filter(t => t.price).length, 28); assert.equal(CARDS.surprise.length, 16); assert.equal(CARDS.lunchbox.length, 16);
  for (const t of TILES) { assert.ok(t.name && t.icon); if (t.k === 'street') { assert.equal(t.rent.length, 6); assert.ok(SETS[t.set]); } }
  assert.equal(new Set(TILES.filter(t => t.price).map(t => t.name)).size, 28);
});
test('köpa, hyra, full färg och hus', () => {
  const r = room(2); go(r, 0, 1); assert.equal(r.s.step, 'buy'); act(r, 1, 'buy'); assert.ok(!r.s.own[1]); act(r, 0, 'buy'); assert.equal(D(r, 0).cash, 1440); assert.equal(r.s.step, 'end'); act(r, 0, 'end'); assert.equal(r.s.turn, r.ps[1].id);
  go(r, 1, 1); assert.equal(D(r, 1).cash, 1498); own(r, 3, 0); assert.equal(r.e.rent(1), 4); r.s.own[1].h = 2; assert.equal(r.e.rent(1), 30); r.s.own[1] = { by: r.ps[0].id, h: 0, m: true }; const c = D(r, 1).cash; D(r, 1).pos = 0; go(r, 1, 1); assert.equal(D(r, 1).cash, c);
});
test('transport och el: antal och tärning', () => {
  const r = room(2); own(r, 5, 0); assert.equal(r.e.rent(5), 25); own(r, 15, 0); own(r, 25, 0); own(r, 35, 0); assert.equal(r.e.rent(5), 200); own(r, 12, 0); r.s.dice = [3, 4]; assert.equal(r.e.rent(12), 28); own(r, 28, 0); assert.equal(r.e.rent(12), 70);
});
test('lön, skatt, pott och dubbel lön', () => {
  let r = room(2, { style: 1 }); D(r, 0).pos = 38; go(r, 0, 2); assert.equal(D(r, 0).cash, 1900); go(r, 0, 4); assert.equal(D(r, 0).cash, 1700); assert.equal(r.s.pot, 200); D(r, 0).pos = 19; go(r, 0, 1); assert.equal(D(r, 0).cash, 1900); assert.equal(r.s.pot, 0);
  r = room(2); D(r, 0).pos = 38; go(r, 0, 2); assert.equal(D(r, 0).cash, 1700); go(r, 0, 4); assert.equal(r.s.pot, 0);
});
test('skamvrån: dit, betala, kort och tre försök', () => {
  const r = room(2); D(r, 0).pos = 28; go(r, 0, 2); assert.equal(D(r, 0).pos, 10); assert.equal(D(r, 0).jail, 3); assert.equal(D(r, 0).cash, 1500); assert.equal(r.s.step, 'end');
  r.e.begin(r.ps[0]); act(r, 0, 'pass'); assert.equal(D(r, 0).jail, 3); act(r, 0, 'bail'); assert.equal(D(r, 0).jail, 0); assert.equal(D(r, 0).cash, 1450); act(r, 0, 'bail'); assert.equal(D(r, 0).cash, 1450);
  D(r, 0).jail = 3; D(r, 0).passes = 1; act(r, 0, 'pass'); assert.deepEqual([D(r, 0).jail, D(r, 0).passes], [0, 0]);
  let out = 0, miss = 0; for (let i = 0; i < 300; i++) { const q = room(2); D(q, 0).pos = 10; D(q, 0).jail = 1; act(q, 0, 'roll'); assert.equal(D(q, 0).jail, D(q, 0).pos === 10 ? D(q, 0).jail : 0); const [a, b] = q.s.dice; if (a === b) out++; else miss++; assert.notEqual(q.s.step === 'roll', true); } assert.ok(out > 20 && miss > 150);
});
test('tre dubblar i rad ger skamvrån och dubbel ger ett kast till', () => {
  let j = 0, again = 0; for (let i = 0; i < 400; i++) { const r = room(2); r.s.doubles = 2; act(r, 0, 'roll'); if (r.s.dice[0] === r.s.dice[1]) { j++; assert.equal(D(r, 0).jail, 3); assert.equal(r.s.step, 'end'); } const q = room(2); act(q, 0, 'roll'); if (q.s.step === 'buy') act(q, 0, 'buy'); if (q.s.step === 'roll') { again++; assert.equal(q.s.dice[0], q.s.dice[1]); } } assert.ok(j > 30 && again > 10);
});
test('bygga och sälja jämnt, hotell och belåning', () => {
  const r = room(2); own(r, 1, 0); act(r, 0, { do: 'build', i: 1 }); assert.equal(r.s.own[1].h, 0); own(r, 3, 0); act(r, 1, { do: 'build', i: 1 }); assert.equal(r.s.own[1].h, 0);
  act(r, 0, { do: 'build', i: 1 }); act(r, 0, { do: 'build', i: 1 }); assert.equal(r.s.own[1].h, 1, 'jämnt'); for (const i of [3, 1, 3, 1, 3, 1, 3, 1, 3, 1]) act(r, 0, { do: 'build', i }); assert.deepEqual([r.s.own[1].h, r.s.own[3].h], [5, 5]); assert.equal(D(r, 0).cash, 1000);
  act(r, 0, { do: 'mort', i: 1 }); assert.ok(!r.s.own[1].m); act(r, 0, { do: 'sell', i: 1 }); act(r, 0, { do: 'sell', i: 1 }); assert.equal(r.s.own[1].h, 4); for (const i of [3, 1, 3, 1, 3, 1, 3, 1, 3]) act(r, 0, { do: 'sell', i }); assert.equal(D(r, 0).cash, 1250);
  act(r, 0, { do: 'mort', i: 1 }); assert.equal(D(r, 0).cash, 1280); act(r, 0, { do: 'build', i: 3 }); assert.equal(r.s.own[3].h, 0, 'belånad granne'); act(r, 0, { do: 'lift', i: 1 }); assert.equal(D(r, 0).cash, 1247);
  for (const i of ['__proto__', -1, 999, 1.5, null, '1']) for (const d of ['build', 'sell', 'mort', 'lift']) act(r, 0, { do: d, i });
});
test('auktion', () => {
  const r = room(3); go(r, 0, 1); act(r, 0, 'decline'); assert.ok(r.s.auction); act(r, 1, { do: 'bid', n: 10 }); act(r, 2, { do: 'bid', n: 10 }); act(r, 2, { do: 'bid', n: 9999 }); act(r, 2, { do: 'bid', n: 12.5 }); assert.equal(r.s.auction.by, r.ps[1].id); act(r, 2, { do: 'bid', n: 25 }); act(r, 2, { do: 'bid', n: 50 });
  assert.equal(r.s.auction.bid, 25); act(r, 0, 'roll'); act(r, 0, 'nobid'); act(r, 1, 'nobid'); assert.equal(r.s.auction, null); assert.equal(r.s.own[1].by, r.ps[2].id); assert.equal(D(r, 2).cash, 1475); assert.equal(r.s.step, 'end');
  const q = room(2); go(q, 0, 1); act(q, 0, 'decline'); q.g.tick(Date.now() + 20000); assert.equal(q.s.auction, null); assert.ok(!q.s.own[1]); const h = room(2, { auction: false }); go(h, 0, 1); act(h, 0, 'decline'); assert.equal(h.s.auction, null); assert.equal(h.s.step, 'end');
});
test('skuld: sälja, belåna och betala, sedan fortsätter turen', () => {
  const r = room(2); own(r, 39, 1); own(r, 1, 0); own(r, 5, 0); D(r, 0).cash = 10; D(r, 0).pos = 36; go(r, 0, 3); assert.equal(r.s.debts.length, 1); act(r, 0, 'end'); act(r, 0, 'roll'); assert.equal(r.s.turn, r.ps[0].id); assert.equal(r.g.view(r.ps[0].id).debt.n, 50);
  act(r, 0, { do: 'mort', i: 1 }); assert.equal(D(r, 0).cash, 40); act(r, 0, { do: 'mort', i: 5 }); assert.equal(D(r, 0).cash, 90); assert.equal(D(r, 1).cash, 1550); assert.equal(r.s.step, 'end'); assert.equal(r.s.debts.length, 0);
});
test('konkurs: fordringsägaren tar allt, banken lägger ut igen', () => {
  let r = room(3); set(r, 'blue', 1, 5); set(r, 'brown', 0, 2); D(r, 0).cash = 10; D(r, 0).passes = 1; D(r, 0).pos = 36; act(r, 0, 'broke'); assert.ok(!D(r, 0).out); go(r, 0, 3); act(r, 0, 'broke');
  assert.ok(D(r, 0).out); assert.equal(r.s.own[1].by, r.ps[1].id); assert.equal(r.s.own[1].h, 0); assert.equal(D(r, 1).cash, 1500 + 10 + 100); assert.equal(D(r, 1).passes, 1); assert.equal(r.s.turn, r.ps[1].id); act(r, 1, 'roll');
  r = room(3); own(r, 1, 0); D(r, 0).cash = 0; D(r, 0).pos = 1; go(r, 0, 3); act(r, 0, 'broke'); assert.ok(!r.s.own[1]); r.g.remove(r.ps[1]); assert.equal(r.s.phase, 'over'); assert.equal(r.s.winner, r.ps[2].id); assert.equal(D(r, 0).place, 3);
});
test('kort: alla får, alla betalar, laga, närmaste, backa', () => {
  let r = room(3); stack(r, 'lunchbox', c => c.each === 10); D(r, 1).cash = 4; own(r, 1, 1); go(r, 0, 2); assert.equal(D(r, 0).cash, 1510); assert.equal(r.s.debts.length, 1); assert.equal(r.s.debts[0].who, r.ps[1].id); act(r, 0, 'end'); assert.equal(r.s.turn, r.ps[0].id); act(r, 1, { do: 'mort', i: 1 }); assert.equal(D(r, 0).cash, 1520); act(r, 0, 'end'); assert.equal(r.s.turn, r.ps[1].id);
  r = room(3); stack(r, 'surprise', c => c.each === -50); D(r, 0).cash = 60; go(r, 0, 7); assert.equal(D(r, 1).cash, 1550); assert.equal(r.s.debts.length, 1); act(r, 0, 'broke'); assert.ok(D(r, 0).out); assert.equal(D(r, 2).cash, 1510);
  r = room(2); own(r, 15, 1); stack(r, 'surprise', c => c.near === 'rail'); go(r, 0, 7); assert.equal(D(r, 0).pos, 15); assert.equal(D(r, 0).cash, 1450); stack(r, 'surprise', c => c.back); D(r, 0).pos = 20; go(r, 0, 2); assert.equal(D(r, 0).pos, 19); assert.equal(r.s.step, 'buy');
  r = room(2); set(r, 'brown', 0, 5); r.s.own[3].h = 4; stack(r, 'surprise', c => c.fix); go(r, 0, 7); assert.equal(D(r, 0).cash, 1500 - 200); stack(r, 'surprise', c => c.go === 5); D(r, 0).pos = 20; go(r, 0, 2); assert.equal(D(r, 0).pos, 5); assert.equal(D(r, 0).cash, 1500);
});
test('byteshandel', () => {
  const r = room(3); own(r, 1, 0); own(r, 3, 1); own(r, 39, 2); const give = { cash: 100, tiles: [1] }, get = { tiles: [3] };
  for (const bad of [{ to: r.ps[1].id, give: { cash: 9999 }, get }, { to: r.ps[1].id, give: { cash: -5 }, get }, { to: r.ps[1].id, give: { tiles: [39] }, get }, { to: r.ps[1].id, give, get: { tiles: [39] } }, { to: r.ps[0].id, give, get }, { to: 'x', give, get }, { to: r.ps[1].id }, { to: r.ps[1].id, give: { tiles: ['constructor'] }, get }, { to: r.ps[1].id, give: { passes: 1 }, get }]) { act(r, 0, { do: 'offer', ...bad }); assert.equal(r.s.offers.length, 0, JSON.stringify(bad)); }
  act(r, 0, { do: 'offer', to: r.ps[1].id, give, get }); const id = r.s.offers[0].id; assert.equal(r.g.view(r.ps[1].id).offers.length, 1); assert.equal(r.g.view(r.ps[2].id).offers.length, 0); act(r, 2, { do: 'yes', id }); act(r, 0, { do: 'yes', id }); assert.equal(r.s.own[1].by, r.ps[0].id);
  act(r, 1, { do: 'yes', id }); assert.equal(r.s.own[1].by, r.ps[1].id); assert.equal(r.s.own[3].by, r.ps[0].id); assert.deepEqual([D(r, 0).cash, D(r, 1).cash], [1400, 1600]);
  act(r, 0, { do: 'offer', to: r.ps[1].id, give: { tiles: [3] }, get: { cash: 10 } }); act(r, 0, { do: 'mort', i: 3 }); assert.equal(r.s.offers.length, 1); D(r, 1).cash = 5; act(r, 0, { do: 'lift', i: 3 }); assert.equal(r.s.offers.length, 0, 'går inte längre');
});
test('datorn tar inte vad som helst i ett byte', () => {
  const r = room(1, { bots: 2 }, false); r.g.act(r.ps[0].id, { do: 'start' }); r.s = r.g.s.g; r.e = r.g.g; const b = r.g.seats.find(p => p.bot), me = r.ps[0]; r.s.own[39] = { by: b.id, h: 0, m: false }; r.s.own[1] = { by: me.id, h: 0, m: false };
  const t = Date.now(); r.g.act(me.id, { do: 'offer', to: b.id, give: { tiles: [1] }, get: { tiles: [39] } }); r.e.tick(t + 2500); assert.equal(r.s.own[39].by, b.id); assert.equal(r.s.offers.length, 0); r.g.act(me.id, { do: 'offer', to: b.id, give: { cash: 900 }, get: { tiles: [39] } }); r.e.tick(t + 2500); assert.equal(r.s.own[39].by, me.id);
});
test('tidsgräns, utdelade rutor och spelstilar', () => {
  const r = room(3, { style: 2 }); assert.equal(Object.keys(r.s.own).length, 9); D(r, 1).cash = 9000; r.s.until = Date.now() - 1; r.s.step = 'end'; act(r, 0, 'end'); assert.equal(r.s.phase, 'over'); assert.equal(r.s.winner, r.ps[1].id);
  const q = room(2, {}, false), h = q.ps[0].id; STYLES.forEach((_, i) => { q.g.act(h, { do: 'set', k: 'style', v: i }); assert.equal(q.g.view(h).style, i); }); q.g.act(h, { do: 'set', k: 'cash', v: 1e9 }); assert.equal(q.g.view(h).style, 3); q.g.act(h, { do: 'set', k: 'pot', v: false }); assert.equal(q.g.view(h).style, -1);
});
test('datorn väntar tills alla har sett vad som hände', () => {
  const r = room(1, { bots: 2 }, false); r.g.act(r.ps[0].id, { do: 'start' }); r.s = r.g.s.g; r.e = r.g.g; const b = r.g.seats.find(p => p.bot), wait = () => r.s.at - Date.now(); r.s.free = 0; r.s.own = {};
  r.e.begin(b); assert.ok(wait() > 600 && wait() < 1300, 'inget att visa: ' + wait()); b.d.pos = 0; r.e.roll(b); assert.ok(wait() > 3500 && wait() < 11000, 'ett kast: ' + wait());
  r.s.free = 0; r.e.begin(b); r.s.step = 'buy'; b.d.pos = 1; r.e.buy(b); assert.ok(wait() > 1700 && wait() < 2800, 'ett köp: ' + wait());
  r.e.o.timer = 30; r.s.free = 0; r.s.own = {}; r.e.begin(r.ps[0]); r.ps[0].d.pos = 0; r.e.roll(r.ps[0]); assert.ok(r.s.deadline - Date.now() > 33000, 'tiden att tänka börjar när kastet har visats'); r.e.o.timer = 0;
  delete r.s.free; delete r.s.saw; r.e.begin(b); assert.ok(r.s.at > Date.now(), 'ett parti som började före ändringen');
});
// Hela partier med datorspelare och slumpade, ibland trasiga, kommandon. Klockan spolas fram.
for (const part of [0, 1, 2, 3]) test(`hela partier håller ihop (del ${part + 1})`, () => {
  const real = Date.now; let now = real(), ended = 0; Date.now = () => now;
  const R = n => Math.floor(Math.random() * n), pick = a => a[R(a.length)];
  try {
    for (let game = 0; game < 12; game++) {
      const { g, ps } = room(1 + (game % 4), { bots: 1 + R(5), style: part, ...(game % 2 ? { limit: 30 } : {}) }, false); g.act(ps[0].id, { do: 'start' }); assert.ok(g.playing);
      let steps = 0;
      while (g.s.g.phase !== 'over' && steps++ < 4000) {
        const s = g.s.g, p = pick(g.s.players), x = Math.random(), t = R(42) - 1;
        if (x < .0008 && g.humans.length > 1) { if (x < .0004) g.remove(g.humans.at(-1)); else g.act(g.humans.at(-1).id, { do: 'watch' }); }
        else if (x < .004 && !p.bot) { g.online(p, !p.on); if (!g.humans.length) g.online(g.s.players.find(q => !q.bot && !q.watch), true); }
        else if (x < .5 && !p.bot) { const q = pick(g.seats), mine = Object.keys(s.own).map(Number).filter(i => s.own[i].by === p.id), his = Object.keys(s.own).map(Number).filter(i => s.own[i].by === q.id);
          g.act(p.id, pick([{ do: 'roll' }, { do: 'roll' }, { do: 'end' }, { do: 'end' }, { do: 'buy' }, { do: 'buy' }, { do: 'decline' }, { do: 'bail' }, { do: 'pass' }, { do: 'build', i: t }, { do: 'build', i: pick(mine) }, { do: 'mort', i: pick(mine) }, { do: 'sell', i: t }, { do: 'lift', i: pick(mine) }, { do: 'bid', n: (s.auction?.bid || 0) + R(60) }, { do: 'nobid' }, { do: 'offer', to: q.id, give: { cash: R(300), tiles: mine.slice(0, R(3)) }, get: { cash: R(50), tiles: his.slice(0, R(3)) } }, { do: 'yes', id: s.offers[0]?.id }, { do: 'no', id: s.offers[0]?.id }, ...(Math.random() < .2 ? [{ do: 'broke' }] : [])])); }
        else { now = Math.max(now + 1, g.nextAt() || now + 500); g.tick(now); if (!s.auction && s.phase === 'play' && !g.p(s.debts[0]?.who || s.turn).bot && Math.random() < .5) g.g.auto(g.g.actor); }
        if (s.phase === 'over') break;
        // det här måste alltid stämma
        const alive = new Set(g.seats.filter(p => !p.d.out).map(p => p.id)); assert.ok(alive.size > 1); assert.ok(s.auction || s.debts.length || alive.has(s.turn), 'turen');
        for (const p of g.seats) { assert.ok(Number.isSafeInteger(p.d.cash) && p.d.cash >= 0, 'pengar ' + p.d.cash); assert.ok(p.d.pos >= 0 && p.d.pos < 40); }
        for (const [i, o] of Object.entries(s.own)) { assert.ok(alive.has(o.by), 'ägare'); if (o.h) { const a = setTiles(TILES[i].set).map(j => s.own[j]); assert.ok(a.every(q => q?.by === o.by && !q.m && Math.abs(q.h - o.h) <= 1), 'hus'); } }
        for (const d of s.debts) assert.ok(alive.has(d.who) && d.n > 0); if (steps % 20 === 0) for (const p of g.s.players) g.view(p.id);
        if (s.phase === 'play' && g.humans.length) assert.ok(s.auction || s.at || s.deadline || !g.g.actor.bot, 'någon är på gång');
      }
      if (g.s.g.phase === 'over') { ended++; assert.ok(g.p(g.s.g.winner)); g.view(ps[0].id); }
    }
    assert.ok(ended >= 5, 'för få partier tog slut: ' + ended);
  } finally { Date.now = real; }
});
