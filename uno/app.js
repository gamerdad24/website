// Det som är eget för det här spelet. Lobby, anslutning och meny ligger i /games/shared/room.js.
import { boot, v, act, $, esc, patch, plural, avatar, reactButton } from '../games/shared/room.js';
import { svg, back, colorIcon, label, COLORS, NAMES } from './cards.js';

let seen = new Set(), pend = null; // pend: kortet som väntar på färg eller spelare
const who = id => v.players.find(p => p.id === id);
const seats = () => v.players.filter(p => !p.watch);
const tilt = id => 't' + (id.charCodeAt(0) + id.charCodeAt(1)) % 5;
const wins = () => v.set.goal < 10;

// ---------- lobby ----------
const STYLES = [
  ['Classic', 'The normal rules. Bluffing with a wild +4 is allowed until someone calls it.'],
  ['Stacking', 'Put a +2 on a +2 and the next player draws it all.'],
  ['Seven-Zero', 'A 7 swaps hands with someone. A 0 moves every hand one step.'],
  ['Chaos', 'Every house rule at once.'],
  ['Quick', '5 cards, 15 seconds per turn, one round.'],
];
function lobby() {
  patch('styles', STYLES.map(([t, d], i) => `<button data-act="style" data-i="${i}" data-k="st${i}" aria-pressed="${v.style === i}"${v.host ? '' : ' disabled'}><b>${t}</b><span>${d}</span></button>`).join('') +
    (v.style < 0 ? '<p><b>Custom rules.</b> The host has changed the details below.</p>' : ''));
}

// ---------- spelet ----------
function game() {
  document.body.dataset.color = v.color;
  const end = v.phase !== 'play', turn = seats().find(p => p.turn), top = v.top;
  patch('tools', `${reactButton}<button data-act="menu" data-k="menu">Menu</button>`);
  $('seats').dataset.dir = v.dir;
  patch('seats', seats().map(p => `<li class="${p.turn ? 'turn' : ''}${p.on ? '' : ' off'}${p.n === 1 && !end ? ' one' : ''}"><div>${avatar(p.av)}<b aria-label="${plural(p.n, 'card')}">${p.n}</b></div><span>${p.id === v.me ? 'You' : esc(p.name)}</span><i>${!p.on ? 'away' : p.n === 1 && p.called && !end ? 'last card!' : wins() ? (v.set.goal > 1 ? plural(p.wins, 'win') : '') : p.score + ' p'}</i></li>`).join(''));
  $('game').classList.toggle('end', end);
  $('game').classList.toggle('mine', v.mine);
  if (end) return result();
  $('res').hidden = true; $('felt').hidden = false;

  const draw = v.mine && !v.drawn;
  patch('deck', `<button data-act="draw" data-k="deck" aria-label="${v.pend ? `Draw ${v.pend} cards` : 'Draw a card'}"${draw ? '' : ' disabled'}>${back}${v.pend ? `<b class="pend">+${v.pend}</b>` : ''}</button><p>${plural(v.deck, 'card')}</p>`);
  patch('pile', v.under.map(k => `<div class="${tilt(k.id)}">${svg(k)}</div>`).join('') + `<div class="top ${tilt(top.id)}" role="img" aria-label="${label(top)}">${svg(top)}</div>`);
  patch('color', `${colorIcon(v.color)}<b>${NAMES[v.color]}</b>`);
  patch('log', v.log.map(l => `<li>${esc(l.t)}</li>`).join(''));

  const n = v.hand.length, sort = [...v.hand].sort((a, b) => 'rbgyw'.indexOf(a.c) - 'rbgyw'.indexOf(b.c) || (a.k > b.k ? 1 : a.k < b.k ? -1 : 0));
  $('hand').dataset.size = n > 20 ? 4 : n > 14 ? 3 : n > 8 ? 2 : 1;
  patch('hand', sort.map(k => `<button class="${k.ok ? 'ok' : 'no'}${seen.has(k.id) ? '' : ' new'}${k.id === v.drawn ? ' drawn' : ''}" data-act="card" data-id="${esc(k.id)}" data-k="${esc(k.id)}" aria-label="${label(k)}"${k.ok ? '' : ' disabled'}>${svg(k)}</button>`).join(''));
  seen = new Set(v.hand.map(k => k.id));
  bar(turn);
}
function bar(turn) {
  const me = who(v.me), some = v.hand.some(k => k.ok), b = [];
  let t;
  if (v.mine) {
    if (v.pend) { t = some ? `Stack a card or draw ${v.pend}.` : v.bluff ? `Draw ${v.pend}, or say they had another card that fits.` : `You have to draw ${v.pend} cards.`; b.push(`<button class="go" data-act="draw" data-k="draw">Draw ${v.pend}</button>`); if (v.bluff) b.push('<button data-act="challenge" data-k="bluff">Call the bluff</button>'); }
    else if (v.drawn) { t = 'The card you drew fits. Play it or keep it.'; b.push('<button class="go" data-act="pass" data-k="pass">Keep it</button>'); }
    else { t = some ? 'Your turn. Play a card or draw.' : 'Your turn. Nothing fits, so draw.'; b.push(`<button class="${some ? '' : 'go'}" data-act="draw" data-k="draw">Draw</button>`); }
  } else if (v.watch) t = `You are watching. ${turn?.name}'s turn.`;
  else t = some ? 'You can jump in with the same card!' : `${turn?.name}'s turn.`;
  if (!v.watch && !me.called && (me.n === 1 || (me.n === 2 && v.mine))) b.unshift('<button class="call" data-act="call" data-k="call">Last card!</button>');
  for (const p of seats()) if (p.open && p.id !== v.me && !v.watch) b.unshift(`<button class="call" data-act="catch" data-id="${esc(p.id)}" data-k="catch">Catch ${esc(p.name)}!</button>`);
  patch('bar', `<p>${esc(t)}</p><span class="clock"></span><div class="btns">${b.join('')}</div>`);
}
function result() {
  const w = seats().find(p => p.won), hands = v.hands || {};
  $('felt').hidden = true; $('res').hidden = false; patch('hand', '');
  patch('res', `<h1>${w ? (w.id === v.me ? 'You win the round' : `${esc(w.name)} wins the round`) : 'The round is over'}</h1>${w ? `<p class="lead">${wins() ? `That makes ${plural(w.wins, 'win')}.` : `${v.gain} points from the cards below. ${w.score} in total.`}</p>` : ''}
    <ul>${seats().filter(p => p !== w).sort((a, b) => a.n - b.n).map(p => `<li>${avatar(p.av)}<div><b>${esc(p.name)}</b><div class="left">${(hands[p.id] || []).map(k => `<span role="img" aria-label="${label(k)}">${svg(k)}</span>`).join('')}</div></div></li>`).join('')}</ul>`);
  patch('bar', `<p>${v.set.goal === 1 ? '' : wins() ? `First to ${v.set.goal} wins.` : `First to ${v.set.goal} points.`}</p><span class="clock"></span><div class="btns">${!v.watch || v.host ? '<button class="go" data-act="next" data-k="next">Next round</button>' : ''}</div>`);
}
function over() {
  delete document.body.dataset.color;
  const key = wins() ? 'wins' : 'score', r = seats().sort((a, b) => b[key] - a[key] || a.n - b.n), w = r.find(p => p.won) || r[0];
  patch('over', `<section><h1>${w?.id === v.me ? 'You win!' : `${esc(w?.name)} wins!`}</h1><ol>${[w, ...r.filter(p => p !== w)].filter(Boolean).map(p => `<li>${avatar(p.av)}<span>${esc(p.name)}</span><b>${wins() ? (v.set.goal > 1 ? plural(p.wins, 'win') : p.won ? 'no cards left' : plural(p.n, 'card') + ' left') : p.score + ' points'}</b></li>`).join('')}</ol>
    ${v.host ? '<button class="go" data-act="lobby">Play again or switch game</button>' : '<p>The host can start a new game.</p>'}<button class="plain" data-act="leave">Leave the room</button></section>
    <div class="fan" aria-hidden="true">${[v.top, ...v.under].filter(Boolean).slice(0, 4).map(k => `<div>${svg(k)}</div>`).join('')}</div>`);
}

// ---------- lägga kort ----------
function play(k) {
  const more = v.hand.length > 1;
  if (k.c === 'w' && !pend?.color) { pend = { id: k.id }; patch('colors', COLORS.map(c => `<button data-act="color" data-c="${c}" data-k="${c}" class="c-${c}">${colorIcon(c)}<b>${NAMES[c]}</b></button>`).join('')); return $('d-color').showModal(); }
  if (v.set.seven && k.k === '7' && more) { pend = { id: k.id }; patch('swaps', seats().filter(p => p.id !== v.me).sort((a, b) => a.n - b.n).map(p => `<button data-act="swap" data-id="${esc(p.id)}" data-k="${esc(p.id)}">${avatar(p.av)}<b>${esc(p.name)}</b><span>${plural(p.n, 'card')}</span></button>`).join('')); return $('d-swap').showModal(); }
  send({ id: k.id });
}
const send = x => { act({ do: 'play', ...x }); closeAll(); };
const closeAll = () => { pend = null; for (const d of ['d-color', 'd-swap']) if ($(d).open) $(d).close(); };
for (const d of ['d-color', 'd-swap']) $(d).addEventListener('close', () => { pend = null; });

const menuAct = a => () => { act(a); $('d-menu').close(); };
const H = [['r', '7'], ['b', 'rev'], ['w', 'wild'], ['g', '+2'], ['y', '4']];

boot({
  id: 'uno', lead: 'Match the color or the number. Empty your hand first. And say it out loud when you have one card left.',
  hero: `<div class="fan">${H.map(([c, k]) => `<div>${svg({ c, k })}</div>`).join('')}</div>`,
  credit: 'The cards are drawn for this page. This game is not affiliated with Uno or Mattel.',
  lobbyHtml: '<h2>Play style</h2><div id="styles"></div>',
  settings: [
    ['stack', 'Stack draw cards', 'Add your own draw card and pass it all on.', [[0, 'Off'], [1, 'Same card'], [2, '+2 and +4']]],
    ['seven', 'Seven and zero', 'A 7 swaps hands with someone. A 0 moves every hand one step.'],
    ['jump', 'Jump in', 'Play out of turn if you have exactly the same card.'],
    ['till', 'Draw until it fits', 'Otherwise you draw one card.'],
    ['bluff', 'Call the bluff', 'A wild +4 is only fair if you had nothing in the right color. Wrong guess: draw 2 extra.'],
    ['hand', 'Cards at the start', '', [5, 7, 10].map(n => [n, String(n)])],
    ['goal', 'The game ends after', '', [[1, 'One round'], [3, '3 wins'], [200, '200 points'], [500, '500 points']]],
    ['timer', 'Time per turn', 'When it runs out, you draw and pass.', [[0, 'No limit'], [15, '15 sec'], [30, '30 sec'], [60, '60 sec']]],
  ],
  lobby, game, over,
  update(changed) {
    if (v.phase === 'lobby') delete document.body.dataset.color;
    if (pend && (changed || !v.hand?.find(k => k.id === pend.id)?.ok)) closeAll();
  },
  reset() { seen.clear(); closeAll(); delete document.body.dataset.color; },
  turn: () => v.mine,
  hostMenu: () => v.phase === 'play' ? '<button data-act="hurry">Stop waiting, draw for the player</button>' : '',
  actions: {
    style: d => act({ do: 'set', k: 'style', v: +d.i }),
    card: d => { const k = v.hand.find(k => k.id === d.id); if (k?.ok) play(k); },
    color: d => { if (pend) send({ id: pend.id, color: d.c }); },
    swap: d => { if (pend) send({ id: pend.id, to: d.id }); },
    cancel: closeAll,
    draw: () => act({ do: 'draw' }), pass: () => act({ do: 'pass' }), challenge: () => act({ do: 'challenge' }), call: () => act({ do: 'call' }),
    catch: d => act({ do: 'catch', id: d.id }), next: () => act({ do: 'next', r: v.round }), hurry: menuAct({ do: 'hurry' }),
  },
});
