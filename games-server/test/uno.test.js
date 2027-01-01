import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Uno, STYLES } from '../src/games/uno/engine.js';
import { Party } from '../src/party.js';

const tok = i => String(i).padStart(24, 'a');
function room(n = 3, set = {}, go = true) {
  const g = new Party({ uno: Uno }, 'uno'), ps = Array.from({ length: n }, (_, i) => g.join({ name: 'P' + i }, tok(i)));
  for (const [k, v] of Object.entries(set)) g.act(ps[0].id, { do: 'set', k, v });
  if (go) { g.act(ps[0].id, { do: 'start' }); assert.ok(g.playing); }
  return { g, ps, s: g.s.g, e: g.g };
}
const C = (c, k) => ({ id: 'x' + Math.random().toString(36).slice(2, 9), c, k });
// Riggar ett läge: översta kortet och händerna.
function rig(r, top, ...hands) { const { g, s, e, ps } = r; s.pile = [top]; s.color = top.c; s.pend = 0; s.dir = 1; s.bluff = s.open = null; hands.forEach((h, i) => { ps[i].d.hand = h; ps[i].d.called = false; }); e.go(ps[0]); return g; }
const total = g => { const s = g.s.g, a = [...s.deck, ...s.pile, ...g.seats.flatMap(p => p.d.hand)].map(k => k.id); assert.equal(new Set(a).size, a.length); return a.length; };
const play = (r, i, k, x = {}) => r.g.act(r.ps[i].id, { do: 'play', id: k.id, ...x });

test('grundregler: färg, siffra, joker och fel kort', () => {
  const r = room(3), a = C('r', '5'), b = C('b', '5'), c = C('g', '1'), w = C('w', 'wild'); const g = rig(r, C('r', '3'), [a, b, c, w, C('g', '9')], [C('g', '2')], [C('g', '2')]), s = r.s;
  play(r, 0, c); play(r, 0, b); assert.equal(s.turn, r.ps[0].id); play(r, 1, a); play(r, 0, w); assert.equal(s.pile.length, 1, 'joker kräver färg'); play(r, 0, w, { color: 'x' }); assert.equal(s.pile.length, 1);
  play(r, 0, a); assert.equal(s.color, 'r'); assert.equal(s.turn, r.ps[1].id); r.e.go(r.ps[0]); play(r, 0, b); assert.equal(s.color, 'b'); r.e.go(r.ps[0]); play(r, 0, w, { color: 'g' }); assert.equal(s.color, 'g');
  assert.ok(g.view(r.ps[1].id).hand[0].ok); assert.ok(!g.view(r.ps[2].id).hand[0].ok);
});
test('hoppa över, vänd och två spelare', () => {
  let r = room(3), k = C('r', 'skip'), v = C('r', 'rev'); rig(r, C('r', '3'), [k, v, C('b', '1')], [C('b', '2'), C('b', '3')], [C('b', '2'), C('b', '3')]);
  play(r, 0, k); assert.equal(r.s.turn, r.ps[2].id); r.e.go(r.ps[0]); play(r, 0, v); assert.equal(r.s.turn, r.ps[2].id); assert.equal(r.s.dir, -1);
  r = room(2); v = C('r', 'rev'); rig(r, C('r', '3'), [v, C('b', '1'), C('b', '1')], [C('b', '2')]); play(r, 0, v); assert.equal(r.s.turn, r.ps[0].id);
});
test('+2 utan och med stapling', () => {
  for (const [stack, want] of [[0, false], [1, true], [2, true]]) {
    const r = room(3, { stack }), a = C('r', '+2'), b = C('b', '+2'), four = C('w', '+4'); rig(r, C('r', '3'), [a, C('b', '1'), C('b', '1')], [b, four, C('b', '9')], [C('g', '1')]);
    play(r, 0, a); assert.equal(r.s.pend, 2); play(r, 1, four, { color: 'g' }); if (stack === 2) { assert.equal(r.s.pend, 6); r.g.act(r.ps[2].id, { do: 'draw' }); assert.equal(r.ps[2].d.hand.length, 7); continue; }
    play(r, 1, b); assert.equal(r.s.pend, want ? 4 : 2); const p = r.ps[want ? 2 : 1], n = p.d.hand.length; r.g.act(p.id, { do: 'draw' }); assert.equal(p.d.hand.length, n + (want ? 4 : 2)); assert.equal(r.s.pend, 0); assert.notEqual(r.s.turn, p.id);
  }
});
test('+4 och bluff', () => {
  for (const fair of [true, false]) {
    const r = room(3, { style: 0 }), f = C('w', '+4'); rig(r, C('r', '3'), [f, C(fair ? 'b' : 'r', '1'), C('g', '1')], [C('b', '2')], [C('b', '2')]); play(r, 0, f, { color: 'b' });
    assert.ok(r.g.view(r.ps[1].id).bluff && !r.g.view(r.ps[2].id).bluff); r.g.act(r.ps[2].id, { do: 'challenge' }); assert.equal(r.s.pend, 4); r.g.act(r.ps[1].id, { do: 'challenge' });
    assert.equal(r.ps[0].d.hand.length, fair ? 2 : 6); assert.equal(r.ps[1].d.hand.length, fair ? 7 : 1); assert.equal(r.s.turn, r.ps[fair ? 2 : 1].id);
  }
});
test('sju och nolla byter händer', () => {
  const r = room(3, { style: 2 }), k = C('r', '7'), z = C('r', '0'), h1 = [C('b', '2'), C('b', '3'), C('b', '4')]; rig(r, C('r', '3'), [k, C('g', '1'), C('g', '2')], h1, [z, C('y', '1')]);
  play(r, 0, k); play(r, 0, k, { to: r.ps[0].id }); assert.equal(r.s.pile.length, 1); play(r, 0, k, { to: r.ps[1].id }); assert.equal(r.ps[0].d.hand, h1); assert.equal(r.ps[1].d.hand.length, 2);
  r.e.go(r.ps[2]); const [a, b] = [r.ps[0].d.hand, r.ps[1].d.hand]; play(r, 2, z); assert.equal(r.ps[1].d.hand, a); assert.equal(r.ps[2].d.hand, b); assert.equal(r.ps[0].d.hand.length, 1);
});
test('hoppa in med exakt samma kort', () => {
  const r = room(3, { jump: true }), k = C('r', '5'); rig(r, C('r', '5'), [C('b', '1'), C('b', '1')], [C('b', '1'), C('b', '1')], [k, C('r', '6'), C('b', '1')]);
  play(r, 2, r.ps[2].d.hand[1]); assert.equal(r.s.pile.length, 1); play(r, 2, k); assert.equal(r.s.pile.length, 2); assert.equal(r.s.turn, r.ps[0].id);
});
test('dra: ett kort, tills det går, spela eller passa', () => {
  let r = room(2), k = C('r', '9'); rig(r, C('r', '3'), [C('b', '1')], [C('b', '1')]); r.s.deck = [C('b', '8'), k]; r.g.act(r.ps[0].id, { do: 'draw' }); assert.equal(r.s.drawn, k.id); r.g.act(r.ps[0].id, { do: 'draw' }); assert.equal(r.ps[0].d.hand.length, 2);
  r.g.act(r.ps[0].id, { do: 'pass' }); assert.equal(r.s.turn, r.ps[1].id); r.g.act(r.ps[1].id, { do: 'pass' }); r.g.act(r.ps[1].id, { do: 'draw' }); assert.equal(r.s.turn, r.ps[0].id);
  r = room(2, { till: true }); k = C('r', '9'); rig(r, C('r', '3'), [C('b', '1')], [C('b', '1')]); r.s.deck = [k, C('b', '8'), C('g', '8'), C('y', '8')]; r.g.act(r.ps[0].id, { do: 'draw' }); assert.equal(r.ps[0].d.hand.length, 5); assert.equal(r.s.drawn, k.id);
});
test('glömma att säga sista kortet', () => {
  const mk = () => { const r = room(3), k = C('r', '5'); rig(r, C('r', '3'), [k, C('b', '1')], [C('b', '2'), C('r', '2'), C('g', '4')], [C('b', '2')]); return [r, k]; };
  let [r, k] = mk(); play(r, 0, k); assert.ok(r.g.view(r.ps[2].id).players[0].open); r.g.act(r.ps[2].id, { do: 'catch', id: r.ps[0].id }); assert.equal(r.ps[0].d.hand.length, 3);
  [r, k] = mk(); r.g.act(r.ps[0].id, { do: 'call' }); play(r, 0, k); r.g.act(r.ps[2].id, { do: 'catch', id: r.ps[0].id }); assert.equal(r.ps[0].d.hand.length, 1);
  [r, k] = mk(); play(r, 0, k); play(r, 1, r.ps[1].d.hand[1]); r.g.act(r.ps[2].id, { do: 'catch', id: r.ps[0].id }); assert.equal(r.ps[0].d.hand.length, 1, 'för sent');
});
test('poäng och flera rundor', () => {
  const r = room(3, { goal: 200 }), k = C('r', '+2'); rig(r, C('r', '3'), [k], [C('w', 'wild'), C('b', '9')], [C('g', 'skip')]); r.s.deck = [C('b', '1'), C('b', '2')]; play(r, 0, k);
  assert.equal(r.s.phase, 'result'); assert.equal(r.s.gain, 50 + 9 + 20 + 3); assert.equal(r.g.view(r.ps[1].id).hands[r.ps[2].id].length, 1); r.g.act(r.ps[1].id, { do: 'next', r: 1 }); assert.equal(r.s.round, 2); assert.equal(r.ps[0].d.score, 82);
});
test('spelstilar och egna val', () => {
  const { g, ps } = room(2, {}, false), h = ps[0].id; assert.equal(g.view(h).style, 0);
  STYLES.forEach((_, i) => { g.act(h, { do: 'set', k: 'style', v: i }); assert.equal(g.view(h).style, i); }); g.act(h, { do: 'set', k: 'style', v: 3 }); g.act(h, { do: 'set', k: 'jump', v: false }); assert.equal(g.view(h).style, -1);
  g.act(h, { do: 'set', k: 'style', v: '__proto__' }); g.act(h, { do: 'set', k: 'hand', v: 9999 }); assert.equal(g.s.cfg.uno.set.hand, 7);
});
test('ingen ser andras kort', () => {
  const { g, ps } = room(3); g.join({ name: 'W', watch: true }, tok(9)); for (const p of g.s.players) { const v = JSON.stringify(g.view(p.id)); for (const q of ps) if (q !== p) for (const k of q.d.hand) assert.ok(!v.includes(k.id)); }
});
// Hela partier med datorspelare i alla stilar, medan folk går in och ut. Klockan spolas fram.
test('hela partier i alla stilar tar slut och tappar inga kort', () => {
  const real = Date.now; let now = real(); Date.now = () => now;
  try {
    for (let i = 0; i < 60; i++) {
      const { g, ps } = room(1 + (i % 4), { style: i % 5, goal: [1, 3, 200][i % 3], bots: 1 + (i % 5) }); let n = total(g), t = 100, steps = 0, round = 1;
      while (g.s.g.phase !== 'over') {
        const s = g.s.g, r = Math.random(); if (s.phase === 'result') { g.act(g.s.players.find(p => p.host).id, { do: 'next', r: s.round }); }
        else if (r < .01) g.join({ name: 'N' }, tok(t++)); else if (r < .015 && g.humans.length > 1) g.remove(g.humans.at(-1)); else if (r < .03) { const p = g.s.players.find(p => !p.bot); g.act(p.id, { do: p.watch ? 'sit' : 'watch' }); }
        else { const p = g.p(s.turn); if (!p.bot && p.on && Math.random() < .8) { const k = p.d.hand.find(k => g.g.ok(k)); if (p.d.hand.length === 2) g.act(p.id, { do: 'call' }); if (k) g.act(p.id, { do: 'play', id: k.id, color: 'rbgy'[steps % 4], to: g.seats.find(q => q !== p).id }); else g.act(p.id, { do: s.drawn ? 'pass' : 'draw' }); } else { now = Math.max(now + 1, g.nextAt() || now + 1e5); g.tick(now); if (!g.humans.length) { const w = g.s.players.find(p => !p.bot); g.act(w.id, { do: 'sit' }); } else if (!g.p(g.s.g.turn).bot) g.g.auto(g.p(g.s.g.turn)); } }
        if (g.s.g.round !== round || g.s.g.phase === 'over') { round = g.s.g.round; n = null; } if (g.s.g.phase === 'over') break; n ??= total(g); assert.equal(total(g), n); assert.ok(g.seats.some(p => p.id === g.s.g.turn), 'turen finns'); for (const p of g.s.players) g.view(p.id);
        assert.ok(++steps < 20000, 'fastnat');
      }
    }
  } finally { Date.now = real; }
});
