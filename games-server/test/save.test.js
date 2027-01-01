// Servern sover mellan dragen. Rummet sparas då som JSON och byggs upp igen, och partiet ska fortsätta som om inget hänt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Uno } from '../src/games/uno/engine.js';
import { Monopoly } from '../src/games/monopoly/engine.js';
import { Party } from '../src/party.js';

const games = { uno: Uno, monopoly: Monopoly };
for (const id of Object.keys(games)) test(`${id}: sparas och laddas mitt i partiet`, () => {
  const real = Date.now; let now = real(); Date.now = () => now;
  try {
    let g = new Party(games, id); const a = g.join({ name: 'A' }, 'a'.repeat(24)).id; g.act(a, { do: 'set', k: 'style', v: 3 }); g.act(a, { do: 'set', k: 'bots', v: 3 }); g.act(a, { do: 'start' });
    let n = 0;
    while (g.s.g.phase !== 'over' && n++ < 9000) {
      const text = JSON.stringify(g.s), before = JSON.stringify(g.view(a)); g = new Party(games, null, JSON.parse(text));
      assert.equal(JSON.stringify(g.s), text); assert.equal(JSON.stringify(g.view(a)), before);
      if (g.s.g.phase === 'result') g.act(a, { do: 'next', r: g.s.g.round });
      const next = g.nextAt(); if (next) { now = Math.max(now + 1, next); g.tick(now); } else g.act(a, { do: 'hurry' });
    }
    assert.equal(g.s.g.phase, 'over'); g.act(a, { do: 'lobby' }); g.act(a, { do: 'game', id: id === 'uno' ? 'monopoly' : 'uno' }); assert.equal(g.playing, false); assert.equal(g.view(a).game, id === 'uno' ? 'monopoly' : 'uno');
  } finally { Date.now = real; }
});
