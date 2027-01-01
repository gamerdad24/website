import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDeck, CATS } from '../src/games/cah/deck.js';
import { makeCah } from '../src/games/cah/engine.js';
import { Party } from '../src/party.js';
import { fillText, parseLine, parseList } from '../../cah/cards.js';

const read = f => readFileSync(new URL('../src/games/cah/cards/' + f, import.meta.url), 'utf8');
const DECK = [...parseDeck(read('original.txt'), 'o'), ...parseDeck(read('nya.txt'), 'n')];
// Ett minimalt låtsasspel utan sen anslutning och med få platser, för att testa det gemensamma rummet.
class Toy {
  static title = 'Toy'; static maxPlayers = 3; static maxBots = 2; static lateJoin = false;
  static config() { return { set: {} }; }
  constructor(r) { this.r = r; }
  fresh() { return { phase: 'play', log: [] }; } set() {} lobby() { return { err: null }; } start() {} add() { throw new Error('ingen sen anslutning'); }
  back() {} gone() {} drop(p) { this.r.s.g.log.push(p.name); } act() {} tick() { return false; } nextAt() { return null; } tag() { return {}; } view() { return { phase: 'play' }; }
}
const GAMES = { cah: makeCah(DECK), toy: Toy };
const tok = i => String(i).padStart(24, 'a');
function room(n = 4, set = {}) {
  const g = new Party(GAMES, 'cah'), ps = Array.from({ length: n }, (_, i) => g.join({ name: 'P' + i }, tok(i)));
  for (const [k, v] of Object.entries(set)) g.act(ps[0].id, { do: 'set', k, v });
  return { g, ps, host: ps[0].id, go: () => { g.act(ps[0].id, { do: 'start' }); assert.ok(g.playing); return g.g; } };
}
const playAll = g => { for (const p of g.g.waiting()) g.act(p.id, { do: 'play', cards: p.d.hand.slice(0, g.view(p.id).pick).map(k => ({ id: k.id })) }); };
function judge(g, i = 0) { const c = g.s.g.czar; g.s.g.subs.forEach((_, i) => g.act(c, { do: 'show', i })); g.act(c, { do: 'win', i: Math.min(i, g.s.g.subs.length - 1) }); }
// Alla kort i omlopp ska vara unika och inga får försvinna.
const total = g => { const s = g.s.g, a = [...s.wp, ...s.wd, ...s.subs.flatMap(x => x.cards), ...g.seats.flatMap(p => p.d.hand)].map(k => k.id); assert.equal(new Set(a).size, a.length, 'dubblett'); return a.length; };

test('kortlistan: giltiga kategorier, inga konstiga tecken', () => {
  assert.ok(DECK.length > 1600);
  for (const k of DECK) { assert.ok(CATS.includes(k.cat)); assert.ok(k.t.length <= 200, k.t); if (k.c === 'w') assert.ok(!k.t.includes('___'), k.t); assert.ok(!/^\((us|uk|ca|au)?\s?\d*\)/.test(k.t), k.t); }
});
test('kortval: bara ikryssade kategorier och länder, en variant per grupp', () => {
  const { g, host } = room(), set = g.s.cfg.cah.set;
  const checkPool = () => { const groups = new Set(); for (const k of g.g.pool()) { assert.ok(set.cats[k.cat]); assert.ok(!k.reg || set.regs[k.reg]); if (k.g) { assert.ok(!groups.has(k.g), k.t); groups.add(k.g); } } };
  assert.equal(set.cats.morkt, false); checkPool();
  for (const n of ['uk', 'ca', 'au']) g.act(host, { do: 'set', k: 'regs', n, v: true });
  g.act(host, { do: 'set', k: 'cats', n: 'morkt', v: true }); g.act(host, { do: 'set', k: 'cats', n: 'sex', v: false }); checkPool();
  assert.ok(!g.g.pool().some(k => k.cat === 'sex')); assert.ok(g.g.pool().some(k => k.t === 'Queuing.'));
  g.act(host, { do: 'set', k: 'cats', n: '__proto__', v: true }); g.act(host, { do: 'set', k: '__proto__', n: 'x', v: 1 }); assert.equal({}.x, undefined);
  g.act(host, { do: 'game', id: 'constructor' }); g.act(host, { do: 'game', id: '__proto__' }); assert.equal(g.s.game, 'cah');
});
test('bara värden får ändra val, lägga till kort, starta, byta spel och kicka', () => {
  const { g, ps } = room(), before = JSON.stringify(g.s);
  for (const a of [{ do: 'set', k: 'goal', v: 3 }, { do: 'set', k: 'bots', v: 2 }, { do: 'set', k: 'lock', v: true }, { do: 'mine', text: 'hej' }, { do: 'start' }, { do: 'lobby' }, { do: 'game', id: 'toy' }]) g.act(ps[1].id, a);
  assert.equal(JSON.stringify(g.s), before);
  g.act(ps[0].id, { do: 'mine', text: 'Kalle\nVad gör ___?\n# inte med' }); assert.equal(g.s.cfg.cah.custom.length, 2);
  assert.equal(g.kick(ps[0].id), null); g.kick(ps[1].id); assert.equal(g.s.players.length, 3);
  assert.match(g.join({ name: 'Igen' }, tok(1)).err, /removed/);
});
test('ett helt parti går att spela klart, med och utan datorspelare', () => {
  for (const bots of [0, 3]) {
    const { g, host, go } = room(5, { goal: 3, bots }); go();
    const n = total(g), czars = []; let r = 0;
    while (g.s.g.phase !== 'over') { assert.equal(g.s.g.phase, 'play'); czars.push(g.s.g.czar); playAll(g); assert.equal(g.s.g.phase, 'judge'); assert.equal(g.s.g.subs.length, 4 + bots); judge(g, r % 4); if (g.s.g.phase === 'result') g.act(host, { do: 'next', r: g.s.g.round }); assert.equal(total(g), n); assert.ok(++r < 60); }
    assert.equal(new Set(czars.slice(0, 5)).size, Math.min(5, r), "domaren går runt"); assert.ok(czars.every(c => !g.p(c).bot));
    assert.equal(g.view(host).wins.length, r);
    g.act(host, { do: 'lobby' }); assert.equal(g.view(host).phase, 'lobby'); assert.equal(g.seats.length, 5 + bots); go();
  }
});
test('två spelare och en datorspelare räcker', () => {
  const { g, host } = room(2); g.act(host, { do: 'start' }); assert.ok(!g.playing); assert.match(g.s.note.t, /three players/);
  g.act(host, { do: 'set', k: 'bots', v: 1 }); g.act(host, { do: 'start' }); assert.ok(g.playing); playAll(g); judge(g); assert.equal(g.s.g.phase, 'result');
  g.act(host, { do: 'set', k: 'bots', v: 0 }); assert.equal(g.seats.length, 3, 'kan inte ändras mitt i');
});
test('korten räcker även när högen tar slut', () => {
  const { g, host, go } = room(3, { goal: 15, hand: 5 });
  for (const n of CATS) g.act(host, { do: 'set', k: 'cats', n, v: false });
  assert.match(g.g.lobby().err, /black/);
  g.act(host, { do: 'mine', text: [...Array(5)].map((_, i) => `Fråga ${i} ___?`).join('\n') + '\n' + [...Array(26)].map((_, i) => 'kort ' + i).join('\n') });
  assert.equal(g.g.lobby().err, null); go(); const n = total(g);
  for (let i = 0; i < 20 && g.s.g.phase !== 'over'; i++) { playAll(g); judge(g, i % 2); assert.equal(total(g), n); g.act(host, { do: 'next', r: g.s.g.round }); }
  assert.ok(g.s.g.round > 14);
});
test('ingen ser andras händer eller vem som lagt vad, inte ens åskådare', () => {
  const { g, ps, go } = room(); go(); const w = g.join({ name: 'W', watch: true }, tok(40));
  const others = me => g.seats.filter(p => p.id !== me).flatMap(p => p.d.hand.map(k => k.id));
  for (const p of [...ps, w]) { const v = JSON.stringify(g.view(p.id)); for (const id of others(p.id)) assert.ok(!v.includes(id)); assert.ok(!v.includes('aaaaaaaa'), 'token läcker'); }
  const late = g.g.waiting(); playAll(g);
  for (const id of [g.s.g.czar, w.id]) assert.ok(g.view(id).subs.every(s => s.cards === null && !s.name));
  g.act(g.s.g.czar, { do: 'show', i: 0 }); const x = g.view(late[0].id); assert.ok(x.subs[0].cards && !x.subs[0].name && !x.subs[1].cards);
});
test('fusk avvisas', () => {
  const { g, host, go } = room(); go(); const s = g.s.g;
  const [a, b] = g.g.waiting(), pick = g.view(a.id).pick, mine = a.d.hand.slice(0, pick).map(k => ({ id: k.id }));
  const bad = c => { const before = s.subs.length; g.act(a.id, { do: 'play', cards: c }); assert.equal(s.subs.length, before); };
  bad(b.d.hand.slice(0, pick).map(k => ({ id: k.id }))); bad([]); bad('x'); bad([null]); bad([...mine, ...mine]); bad(null);
  g.act(s.czar, { do: 'play', cards: mine }); g.act(a.id, { do: 'win', i: 0 }); g.act(a.id, { do: 'show', i: 0 }); assert.equal(s.phase, 'play');
  g.act(a.id, { do: 'play', cards: mine }); g.act(a.id, { do: 'play', cards: a.d.hand.slice(0, pick) }); assert.equal(s.subs.length, 1);
  g.act(a.id, { do: 'undo' }); assert.equal(a.d.hand.length, 10);
  for (const x of [null, 1, 'a', [], { do: 'constructor' }, { do: null }]) { g.act(a.id, x); g.act(host, x); }
  const av = g.join({ name: 'z', av: { f: 99, c: '<b>' } }, tok(41)).av; assert.ok(Number.isInteger(av.f) && av.f < 12 && Number.isInteger(av.c) && av.c < 10);
});
test('domaren tappar kontakten: ny runda med ny domare, och kan komma tillbaka', () => {
  const { g, go } = room(4); go(); const n = total(g);
  const old = g.s.g.czar, one = g.g.waiting()[0]; g.act(one.id, { do: 'play', cards: one.d.hand.slice(0, g.view(one.id).pick) });
  g.away(old); assert.ok(g.nextAt() > Date.now()); assert.equal(g.tick(), false);
  g.tick(Date.now() + 13000); assert.equal(g.p(old).on, false); assert.notEqual(g.s.g.czar, old); assert.equal(g.s.g.phase, 'play'); assert.equal(total(g), n);
  assert.ok(g.seats.every(p => p.d.hand.length <= 10));
  assert.equal(g.join({}, g.p(old).token).id, old); assert.equal(g.p(old).on, true);
});
test('omladdning inom 12 sekunder märks inte', () => {
  const { g, go } = room(3); go(); const c = g.s.g.czar, r = g.s.g.round;
  g.away(c); g.join({}, g.p(c).token); g.tick(Date.now() + 60000); assert.equal(g.s.g.round, r); assert.equal(g.p(c).on, true);
});
test('folk lämnar, tittar på och sätter sig mitt i, även domaren och värden', () => {
  for (let k = 0; k < 80; k++) {
    const { g, go } = room(6, { bots: k % 3 }); go(); const n = total(g); let t = 100;
    while (g.s.players.filter(p => !p.bot).length > 2) {
      const s = g.s.g, r = Math.random(), any = g.s.players.filter(p => !p.bot), x = any[Math.floor(Math.random() * any.length)];
      if (s.phase === 'over') break;
      if (r < .4 && s.phase === 'play') playAll(g); else if (s.phase === 'judge' && r < .5) judge(g); else if (s.phase === 'result') g.g.next();
      if (r < .2) g.remove(x); else if (r < .5) g.act(x.id, { do: x.watch ? 'sit' : 'watch' }); else if (r < .55) g.join({ name: 'N' }, tok(t++)); else if (r < .7) { g.away(x.id); g.tick(Date.now() + 13000); } else if (!x.on) g.join({}, x.token);
      const hosts = g.s.players.filter(p => p.host).length; assert.ok(hosts === 1 || (hosts === 0 && !g.s.players.some(p => !p.bot && p.on)), 'en värd'); assert.equal(total(g), n);
      if (g.humans.length && ['play', 'judge'].includes(g.s.g.phase)) { const c = g.p(g.s.g.czar); assert.ok(c && !c.watch && c.on, 'domare finns vid bordet'); }
      for (const p of g.s.players) g.view(p.id);
    }
  }
});
test('värdrollen går vidare efter en minut', () => {
  const { g, host } = room(3); g.away(host); const t = Date.now(); g.tick(t + 13000); assert.ok(g.p(host).host); assert.ok(g.nextAt() <= Date.now() + 60000);
  g.tick(t + 90000); assert.equal(g.p(host).host, false); assert.equal(g.s.players.filter(p => p.host).length, 1);
});
test('alla borta: klockan stannar, och spelet fortsätter när någon kommer', () => {
  const { g, ps, go } = room(3, { timer: 45 }); go(); assert.ok(g.s.g.deadline);
  for (const p of ps) g.away(p.id); g.tick(Date.now() + 13000); assert.equal(g.humans.length, 0); assert.equal(g.s.g.deadline, 0); assert.equal(g.nextAt(), null);
  g.join({}, ps[1].token); assert.ok(g.p(g.s.g.czar).on); assert.ok(g.s.g.deadline);
});
test('tidsgränsen: slumpen spelar och dömer', () => {
  const { g, go } = room(4, { timer: 45, bots: 1 }); go();
  g.tick(Date.now() + 46000); assert.equal(g.s.g.phase, 'judge'); assert.equal(g.s.g.subs.length, 4);
  g.tick(Date.now() + 100000); assert.ok(['result', 'over'].includes(g.s.g.phase)); g.tick(Date.now() + 200000); assert.equal(g.s.g.phase, 'play');
});
test('låst rum, fullt bord och namn', () => {
  const { g, host } = room(3); g.act(host, { do: 'set', k: 'lock', v: true }); assert.match(g.join({ name: 'Ny' }, tok(77)).err, /locked/); assert.ok(g.join({}, tok(1)).id);
  g.act(host, { do: 'set', k: 'lock', v: false }); assert.equal(g.join({ name: 'p0' }, tok(50)).name, 'p0 2'); assert.equal(g.join({ name: '  \u202e ' }, tok(51)).name, 'Anonymous');
  for (let i = 60; i < 80; i++) g.join({ name: 'n' }, tok(i)); assert.equal(g.seats.length, 16); assert.equal(g.s.players.length, 25);
  for (let i = 100; i < 120; i++) g.join({ name: 'n' }, tok(i)); assert.equal(g.s.players.length, 40); assert.match(g.join({ name: 'n' }, tok(130)).err, /full/);
});
test('byta spel behåller rummet, och den som kommer sent får vänta i spel som kräver det', () => {
  const { g, host, ps } = room(4, { goal: 15 }); g.act(host, { do: 'game', id: 'toy' });
  assert.equal(g.s.game, 'toy'); assert.equal(g.seats.length, 3); assert.equal(g.p(ps[3].id).watch, true); assert.equal(g.p(ps[3].id).token, tok(3));
  g.act(ps[2].id, { do: 'watch' }); g.act(host, { do: 'start' }); const n = g.join({ name: 'sen' }, tok(9));
  assert.ok(n.watch && n.next); g.act(host, { do: 'game', id: 'cah' }); assert.equal(g.s.game, 'toy', 'inte mitt i ett parti');
  g.act(host, { do: 'lobby' }); assert.ok(!n.watch && !n.next); g.act(host, { do: 'game', id: 'cah' }); assert.equal(g.s.cfg.cah.set.goal, 15, 'valen finns kvar');
});
test('nya egna kort mitt i spelet', () => {
  const { g, host, go } = room(3); go(); const n = total(g);
  g.act(host, { do: 'mine', text: 'eget ett\neget två\nVad ___?' }); assert.equal(total(g), n + 2);
  g.act(host, { do: 'mine', text: 'eget ett' }); assert.equal(total(g), n + 1);
});
test('rummet överlever att servern vilar', () => {
  const { g, host, go } = room(4); go(); playAll(g); const h = new Party(GAMES, 'cah', JSON.parse(JSON.stringify(g.s)));
  assert.deepEqual(h.view(host), g.view(host)); judge(h); assert.equal(h.s.g.phase, 'result');
});
test('ifyllda meningar', () => {
  assert.equal(fillText('I drink to forget ___.', ['A goat.']), 'I drink to forget a goat.');
  assert.equal(fillText('___. High five, bro.', ['Being on fire.']), 'Being on fire. High five, bro.');
  assert.equal(fillText('I love ___.', ['BATMAN!']), 'I love BATMAN!');
  assert.equal(fillText('___ + ___ = Hipsters', ['Bees?', 'Bono.']), 'Bees? + Bono = Hipsters');
  assert.equal(fillText("What's that smell?", ['Another goat.']), "What's that smell? Another goat.");
  assert.equal(fillText('It says "___."', ['A goat.']), 'It says "A goat."');
  assert.deepEqual(parseLine('Vad är _ för något'), { c: 'b', t: 'Vad är ___ för något' });
  assert.equal(parseLine('min_fil.txt').c, 'w'); assert.equal(parseLine('svart: Skriv en dikt').c, 'b'); assert.equal(parseLine('black: Write a poem').c, 'b'); assert.equal(parseList('a\nA\nb').length, 2);
});
