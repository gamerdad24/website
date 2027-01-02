// Det som är eget för det här spelet. Lobby, anslutning och meny ligger i /games/shared/room.js.
import { boot, v, act, $, esc, patch, plural, avatar, reactButton } from '../games/shared/room.js';
import { box, rects, from, toss, fly, pop, shake, rise, sign, say, confetti } from '../games/shared/fx.js';
import { svg, back, colorIcon, label, COLORS, NAMES } from './cards.js';

let pend = null; // pend: kortet som väntar på färg eller spelare
const who = id => v.players.find(p => p.id === id);
const seats = () => v.players.filter(p => !p.watch);
const tilt = id => 't' + (id.charCodeAt(0) + id.charCodeAt(1)) % 5;
const wins = () => v.set.goal < 10;

// ---------- spelet ----------
function game() {
  document.body.dataset.color = v.color;
  const end = v.phase !== 'play', turn = seats().find(p => p.turn), top = v.top;
  patch('tools', `${reactButton}<button data-act="menu" data-k="menu">Menu</button>`);
  $('seats').dataset.dir = v.dir;
  patch('seats', seats().map(p => `<li data-id="${esc(p.id)}" class="${p.turn ? 'turn' : ''}${p.on ? '' : ' off'}${p.n === 1 && !end ? ' one' : ''}"><div>${avatar(p.av)}<b aria-label="${plural(p.n, 'card')}">${p.n}</b></div><span>${p.id === v.me ? 'You' : esc(p.name)}</span><i>${!p.on ? 'away' : p.n === 1 && p.called && !end ? 'last card!' : wins() ? (v.set.goal > 1 ? plural(p.wins, 'win') : '') : p.score + ' p'}</i></li>`).join(''));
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
  patch('hand', sort.map(k => `<button class="${k.ok ? 'ok' : 'no'}${k.id === v.drawn ? ' drawn' : ''}" data-act="card" data-id="${esc(k.id)}" data-k="${esc(k.id)}" aria-label="${label(k)}"${k.ok ? '' : ' disabled'}>${svg(k)}</button>`).join(''));
  // Antalet kort och varje korts plats: på datorn räknar style.css ut hur handen ska läggas i en rad.
  $('hand').style.setProperty('--n', n); [...$('hand').children].forEach((e, i) => e.style.setProperty('--i', i));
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
  if (v.now) t = v.now;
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

// ---------- lagom takt (se games/shared/room.js) ----------
// Kortet landar, sedan kommer följden, och först därefter är det nästa spelares tur.
const LAND = 850, EFFECT = 1050, DEAL = 1500;
function steps(o, x) {
  if (x.phase === 'play' && (o.phase !== 'play' || o.round !== x.round)) return [[hold(x, null, 'Dealing the cards.'), DEAL]];
  if (o.phase !== 'play') return null;
  const list = x.players.filter(p => !p.watch), m = list.length, was = id => o.players.find(p => p.id === id && !p.watch), turn = o.players.find(p => p.turn)?.id;
  const you = p => (p?.id === x.me ? 'You' : p?.name), next = by => list[(list.indexOf(by) + x.dir + m) % m], news = x.log.filter(l => l.n > (o.log.at(-1)?.n || 0));
  const played = x.top?.id !== o.top?.id && x.log.findLast(l => l.card), by = played && player(played, list);
  if (played && (!by || news.filter(l => l.card).length > 1)) return []; // man har missat något, till exempel när nätet försvann
  if (by) {
    const jump = played.t.startsWith(by.name + ' jumped in with '), k = x.top, end = x.phase !== 'play', text = `${you(by)} ${jump ? 'jumped in with' : 'played'} ${label(k)}`;
    // Händerna som de var, utom kortet som ligger på högen: byten och straffkort hör till följden.
    const rest = o.hand.filter(h => h.id !== k.id), same = rest.length === x.hand.length && rest.every(h => x.hand.some(q => q.id === h.id));
    const players = x.players.map(p => { const q = was(p.id); return q ? { ...p, n: q.n - (p === by ? 1 : 0) } : p; });
    const log = x.log.map(l => (l === played ? { ...l, t: l.t.replace(/( and picked \w+)?(\. .+ is skipped| and swapped hands with .+|\. Everyone passes their hand on)?\.$/, '.') } : l)); // följden står inte i loggen förrän den syns
    const land = () => hold(x, by.id, end ? `${text}. No cards left!` : text + '.', { log, dir: o.dir, pend: o.pend, color: k.c === 'w' ? o.color : x.color, players, ...(same ? {} : { hand: rest.map(h => ({ ...h, ok: false })) }) });
    if (end) return [[land(), LAND + 550]];
    const other = list.find(p => played.t.includes(` and swapped hands with ${p.name}.`)), all = played.t.endsWith('Everyone passes their hand on.'), say = [];
    let fx = null;
    if (k.k === 'skip') { const q = next(by); fx = { k: 'skip', id: q.id }; say.push(q.id === x.me ? 'You are skipped.' : `${q.name} is skipped.`); }
    if (k.k === 'rev') { fx = { k: 'rev' }; say.push(m === 2 ? `${you(by)} ${by.id === x.me ? 'go' : 'goes'} again.` : 'The direction turns around.'); }
    if (k.c === 'w') { fx = { k: 'more' }; say.push(`The color is now ${NAMES[x.color].toLowerCase()}.`); }
    if (x.pend > o.pend) { const q = next(by); fx = { k: 'more' }; say.push(`That is +${x.pend} for ${q.id === x.me ? 'you' : q.name}.`); }
    if (other) { fx = { k: 'swap', pairs: [[by.id, other.id], [other.id, by.id]] }; say.push(`${you(by)} and ${other.id === x.me ? 'you' : other.name} swap hands.`); }
    if (all) { fx = { k: 'swap', pairs: list.map((p, i) => [list[(i - x.dir + m) % m].id, p.id]) }; say.push('Everyone passes their hand on.'); }
    return fx ? [[land(), LAND - 100], [hold(x, by.id, say.join(' '), { fx }), EFFECT]] : [[land(), LAND]];
  }
  const more = Math.max(0, ...list.map(p => (was(p.id) ? p.n - was(p.id).n : 0))), now = list.find(p => p.turn)?.id;
  if (more) { // någon drog kort, blev påkommen eller hade fel om en bluff
    const mine = x.players.find(p => p.id === x.me)?.name, t = (news.at(-1)?.t || '').replace(/^(.+?) was wrong about the bluff and draws /, (all, n) => (n === mine ? 'You were wrong about the bluff and draw ' : all));
    const text = mine && t.startsWith(mine + ' ') ? 'You' + t.slice(mine.length) : t;
    if (now === turn && o.mine === x.mine && !x.drawn && !/drew|bluff/.test(t)) return [[{ ...x, now: text }, 1300]]; // mitt i någons tur: den får fortsätta
    return [[hold(x, turn, text), 650 + 85 * Math.min(more, 6) + (more > 1 ? 450 : 0) + (/bluff/.test(t) ? 700 : 0)]];
  }
  return now !== turn || x.phase !== 'play' ? [] : null;
}
const player = (l, list) => list.find(p => l.t.startsWith(p.name + ' jumped in with ') || l.t.startsWith(p.name + ' played ')); // vem som la kortet, enligt loggen
// Läget medan något händer: turen ligger kvar hos den som gjorde draget, men den som får hoppa in får göra det direkt.
const hold = (x, id, now, more = {}) => ({ ...x, phase: 'play', mine: false, drawn: null, bluff: false, now, hand: x.hand.map(k => ({ ...k, ok: k.ok && !x.mine && x.phase === 'play' && !!id })), ...more, players: (more.players || x.players).map(p => ({ ...p, turn: p.id === id })) });

// ---------- rörelser (se games/shared/fx.js) ----------
const ring = (c, t) => `<svg viewBox="-50 -50 100 100"><circle r="46" fill="#fff" stroke="#1f1b2b" stroke-width="6"/><g fill="none" stroke="${c}" stroke-width="11">${t}</g></svg>`;
const SKIP = ring('#c9161d', '<circle r="25"/><path d="M-17 17 17-17"/>');
const TURN = ring('#1f1b2b', '<path d="M-25-3A25 25 0 0 1 17-18M25 3A25 25 0 0 1-17 18"/><path d="M27-29 23-7 6-21zM-27 29-23 7-6 21z" fill="#1f1b2b" stroke="none"/>');
const measure = () => ({ hand: rects('#hand button'), seats: rects('#seats li', '.av'), pile: box($('pile')) });
function moves(o, at) {
  const list = seats(), m = list.length, was = id => o.players.find(p => p.id === id), li = id => [...$('seats').children].find(e => e.dataset.id === id), av = id => box(li(id)?.querySelector('.av')) || at.seats.get(id);
  const hand = [...$('hand').children], top = $('pile').lastElementChild, deck = box($('deck').firstElementChild);
  if (v.phase === 'play' && (o.phase !== 'play' || o.round !== v.round)) { // ny runda: korten delas ut
    hand.forEach((e, i) => from(e, deck, { delay: i * 55, turn: -30 }));
    list.filter(p => p.id !== v.me).forEach((p, i) => { for (let n = 0; n < 3; n++) fly(back, deck, av(p.id), { delay: n * 140 + i * 45 }); });
    return from(top, deck, { delay: 480, turn: -90 });
  }
  if (o.phase !== 'play') return;

  // Vem la kortet, och varifrån kom det?
  const log = v.top?.id !== o.top?.id && v.log.findLast(l => l.card), jump = log && list.find(p => log.t.startsWith(p.name + ' jumped in with '));
  const by = log && player(log, list), src = by && (at.hand.get(v.top.id) || av(by.id)), fx = v.fx && !o.fx ? v.fx : null;
  if (v.phase !== 'play') return finale();
  for (const e of hand) from(e, at.hand.get(e.dataset.id), { ms: 220 }); // resten av handen glider ihop
  if (by) toss(top, src, { turn: at.hand.has(v.top.id) ? 8 : -40 });
  if (jump) say('Jumped in!', av(jump.id), 'call');
  if (fx?.k === 'skip') { sign(SKIP, av(fx.id), { size: 62 }); shake(li(fx.id), { delay: 60 }); }
  if (fx?.k === 'rev') { sign(TURN, box($('pile')), { size: 118, spin: v.dir * 270 }); for (const e of $('seats').children) e.animate({ rotate: ['180deg', '0deg'] }, { duration: 450, easing: 'ease-in-out', pseudoElement: '::before' }); }
  const fresh = hand.filter(e => !o.hand.some(k => k.id === e.dataset.id));
  if (fx?.k === 'swap') for (const [a, b] of fx.pairs) { if (b === v.me) fresh.forEach((e, i) => from(e, av(a), { ms: 480, delay: i * 35 })); else for (let n = 0; n < 3; n++) fly(back, av(a), av(b), { ms: 620, delay: n * 80 }); }
  else for (const p of list) { // den som fick fler kort än den hade drog dem från högen
    const n = p.n - (was(p.id)?.n ?? p.n) + (p === by ? 1 : 0); if (n < 1) continue;
    if (p.id === v.me) fresh.forEach((e, i) => from(e, deck, { delay: i * 75, turn: -20 }));
    else { for (let i = 0; i < Math.min(n, 6); i++) fly(back, deck, av(p.id), { delay: i * 85 }); pop(li(p.id)?.querySelector('b'), { delay: 330, size: 1.5 }); }
    if (n > 1) { say(`+${n}`, av(p.id), 'bad', { delay: 250 }); shake(li(p.id), { delay: 300 }); }
  }
  if (v.color !== o.color) pop($('color').firstElementChild, { delay: by ? 420 : 0, size: 1.45 });
  if (v.pend > o.pend) pop($('deck').querySelector('.pend'), { size: 1.7 });
  for (const p of list) { if (p.called && !was(p.id)?.called) say('Last card!', av(p.id), 'call'); if (p.turn && !was(p.id)?.turn) pop(li(p.id), { size: 1.1 }); }
  if (v.mine && !o.mine) rise([$('bar').firstElementChild], { y: 10 });
}
// Rundan är slut, och det sista kortet har landat.
function finale() {
  rise($(v.phase === 'over' ? 'over' : 'res').querySelectorAll('h1,.lead,li'), { step: 70 }); confetti(['#e0262d', '#1763d9', '#12853f', '#ffc21a', '#fff']);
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
  styles: [
    ['Classic', 'The normal rules. Bluffing with a wild +4 is allowed until someone calls it.'],
    ['Stacking', 'Put a +2 on a +2 and the next player draws it all.'],
    ['Seven-Zero', 'A 7 swaps hands with someone. A 0 moves every hand one step.'],
    ['Chaos', 'Every house rule at once.'],
    ['Quick', '5 cards, 15 seconds per turn, one round.'],
  ],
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
  game, over, steps, live: ['called', 'open'], measure, moves,
  update(changed) {
    if (v.phase === 'lobby') delete document.body.dataset.color;
    if (pend && (changed || !v.hand?.find(k => k.id === pend.id)?.ok)) closeAll();
  },
  reset() { closeAll(); delete document.body.dataset.color; },
  turn: () => v.mine,
  hostMenu: () => v.phase === 'play' ? '<button data-act="hurry">Stop waiting, draw for the player</button>' : '',
  actions: {
    card: d => { const k = v.hand.find(k => k.id === d.id); if (k?.ok) play(k); },
    color: d => { if (pend) send({ id: pend.id, color: d.c }); },
    swap: d => { if (pend) send({ id: pend.id, to: d.id }); },
    cancel: closeAll,
    draw: () => act({ do: 'draw' }), pass: () => act({ do: 'pass' }), challenge: () => act({ do: 'challenge' }), call: () => act({ do: 'call' }),
    catch: d => act({ do: 'catch', id: d.id }), next: () => act({ do: 'next', r: v.round }), hurry: menuAct({ do: 'hurry' }),
  },
});
