// CAH: det som är eget för det här spelet. Lobby, anslutning och meny ligger i /games/shared/room.js.
import { boot, v, act, $, esc, patch, toast, copy, store, plural, names, avatar, reactButton } from '../games/shared/room.js';
import { box, rects, from, fly, flip, pop, rise, sign, say, confetti } from '../games/shared/fx.js';
import { parseList, fill, fillText, cap, MAX_OWN } from './cards.js';

let sel = [], pickSub = null, sent = false;
// Fönster som är stora nog för datorns egen layout. Samma villkor som sist i style.css.
const BIG = matchMedia('(min-width:1000px) and (min-height:600px) and (hover:hover)');

// ---------- kort ----------
const size = t => t.length > 95 ? ' l' : t.length > 52 || /[^\s-]{13}/.test(t) ? ' m' : '';
const by = k => k.name ? `<small>by ${esc(k.name)}</small>` : '<small>Bad Judgement</small>';
const blanks = t => esc(cap(t)).replace(/___/g, '_____');
const face = k => `<span><span>${blanks(k.t)}</span>${by(k)}</span>`;
const filled = (b, cards) => fill(b, cards).map((x, i, a) => (x.svar ? `<u>${esc(x.t)}</u>` : esc(x.t)) + (x.svar && a[i + 1]?.svar ? ' ' : '')).join('');
const blackCard = (k, cards) => `<div class="card b${size(k.t + (cards || []).join(''))}"><span><span>${cards ? filled(k.t, cards) : blanks(k.t)}</span>${by(k)}</span></div>`;
const white = k => `<div class="card${size(k.t)}">${face(k)}</div>`;
const BACK = '<div class="card back"></div>';

// ---------- egna kort ----------
const mine = () => store('mine') || '';
function preview() {
  const all = parseList($('mine-t').value), a = all.slice(0, MAX_OWN), b = a.filter(k => k.c === 'b').length;
  $('mine-sum').textContent = all.length > MAX_OWN ? `The limit is ${MAX_OWN} cards. Only the first ${MAX_OWN} are used.` : a.length ? `${b} black and ${a.length - b} white` : 'This is how your cards will look';
  $('mine-p').innerHTML = a.slice(-60).reverse().map(k => `<div class="card ${k.c}${size(k.t)}"><span>${blanks(k.t)}</span></div>`).join('');
}
$('mine-t').oninput = preview;
$('mine-x').onclick = () => $('d-mine').close();
$('mine-save').onclick = () => {
  store('mine', $('mine-t').value.slice(0, 60000)); $('d-mine').close();
  if (v?.host) act({ do: 'mine', text: mine() });
  toast('Your cards are saved.');
};
$('mine-out').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('mine-t').value], { type: 'text/plain' })); a.download = 'my-cards.txt'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('mine-in').onclick = () => $('mine-f').click();
$('mine-f').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 200000) return toast('That file is too big.');
  $('mine-t').value = [$('mine-t').value.trim(), (await f.text()).trim()].filter(Boolean).join('\n'); preview();
};

// ---------- lobby ----------
const CATS = [
  ['vardag', 'Everyday and absurd'], ['sex', 'Sex'], ['kropp', 'Pee, poop and the body'], ['kand', 'Celebrities and pop culture'], ['pol', 'Politics, religion and history'],
  ['morkt', 'Really dark', 'Jokes about rape, genocide, racism and real victims.'], ['nya', 'New cards', 'Written for this game.'],
];
const REGS = [['us', 'USA'], ['uk', 'United Kingdom'], ['ca', 'Canada'], ['au', 'Australia']];
function lobby() {
  const own = v.own.b + v.own.w;
  // Värdens sparade kort läggs i automatiskt, en gång.
  if (v.host && !sent) { sent = true; if (!own && mine()) act({ do: 'mine', text: mine() }); }
  patch('pool', `<b>${v.pool.b} black and ${v.pool.w} white cards</b> are in the game.`);
  const box = (list, k, info) => list.map(([n, t, d]) => {
    const on = v.set[k][n], id = `s-${k}-${n}`, label = `${t}<small>${d ? d + ' ' : ''}${info[n].b} black, ${info[n].w} white</small>`;
    return `<div class="set">${v.host ? `<label for="${id}">${label}</label><input type="checkbox" id="${id}" data-set="${k}" data-n="${n}" data-k="${id}"${on ? ' checked' : ''}>` : `<b>${label}</b><b class="val">${on ? 'In' : 'Out'}</b>`}</div>`;
  }).join('');
  patch('decks', `<div><h3>Categories</h3>${box(CATS, 'cats', v.cats)}</div><div><h3>Jokes that belong to a country</h3>${box(REGS, 'regs', v.regs)}</div>`);
  patch('own', v.host ? `<h3>Your own cards</h3><p>${own ? `You added ${plural(own, 'card')}. The others only see them in the game.` : 'Write cards about yourselves. Only the host can add them.'}</p><button data-act="mine" data-k="mine">${own ? 'Edit your cards' : 'Add your own cards'}</button>` : own ? `<p>The host added ${plural(own, 'secret card')}.</p>` : '');
}

// ---------- spelet ----------
// Vad en spelare gör just nu. data-s är den korta varianten när många ska få plats.
const state = p => { const [t, s = t] = !p.on ? ['away'] : p.czar ? ['judge'] : p.won ? ['won the round', '+1'] : v.phase !== 'play' ? ['points', ''] : p.done ? ['has played', '✓'] : ['thinking', '']; return `<i data-s="${s}">${t}</i>`; };
// Rubriken, och till höger (bara på datorn) hur många som har svarat.
const head = (h, p, x = '') => `<div class="top"><h2>${h}</h2>${p ? `<p>${p}</p>` : ''}${x}</div>`;
const inText = crew => `<b>${crew.filter(p => p.done).length} of ${crew.length} ${crew.length === 1 ? 'is' : 'are'} in</b>`;
const inPile = crew => `<div class="in">${inText(crew)}<span>${crew.map(p => `<i data-id="${esc(p.id)}"${p.done ? ' class="on"' : ''}></i>`).join('')}</span></div>`;
// En plats per spelare: svaret med baksidan upp, eller den som fortfarande tänker. Syns bara på datorn.
const slots = crew => crew.map(p => `<div class="slot${p.done ? ' on' : ''}" data-id="${esc(p.id)}">${p.done ? BACK : avatar(p.av)}<b>${esc(p.name)}</b>${p.done ? '' : `<i>${p.on ? 'thinking' : 'away'}</i>`}</div>`).join('');
// Antal kolumner (k) och rader (r) på datorn, så att alla svar får plats utan att man rullar.
const fit = (n, k, most = 5) => ` data-k="${k}" data-r="${Math.min(most, Math.ceil(n / k))}"`;
const grid = (n, each) => fit(n, each > 1 ? (n < 3 || each > 2 ? 2 : n < 10 ? 3 : 4) : n < 4 ? 3 : n < 5 ? 4 : 5);
const rest = (n, each) => fit(n, each > 2 ? (n < 6 ? 1 : 2) : each > 1 ? (n < 3 ? 1 : n < 11 ? 2 : 3) : n < 3 ? 2 : n < 10 ? 3 : n < 13 ? 4 : 5, 7); // bredvid vinnaren, som är lika hög som alla rader: annars hamnar någon under den
function game() {
  const czar = v.players.find(p => p.czar), res = v.phase === 'result', winner = res && v.subs.find(s => s.win), seats = v.players.filter(p => !p.watch);
  patch('tools', `${reactButton}<button data-act="menu" class="menu" data-k="menu">Menu</button>`);
  patch('score', [...seats].sort((a, b) => b.score - a.score).map(p => `<li data-id="${esc(p.id)}" class="${p.czar ? 'czar' : ''}${p.won ? ' won' : ''}${p.on ? '' : ' off'}">${avatar(p.av)}<b>${p.score}</b><div><span>${esc(p.name)}${p.id === v.me ? ' (you)' : ''}</span><br>${state(p)}</div></li>`).join(''));
  const best = v.crown ?? pickSub, answer = winner ? winner.cards : v.phase !== 'play' ? (BIG.matches && v.subs[best]?.cards) || null : sel.length ? sel : v.played, crew = seats.filter(p => !p.czar);
  patch('black', blackCard(v.black, answer?.map(k => k.t)));

  let t = '';
  if (v.phase === 'play') {
    if (v.watch) t = `${head('You are watching', `${esc(czar?.name)} is the judge. The answers show up here once everyone has played.`, `<div class="in">${inText(crew)}</div>`)}<div class="subs wait"${grid(crew.length, 1)}>${slots(crew)}</div>`;
    else if (v.czar) t = head('You are the judge this round', 'Read the black card out loud. The answers show up here once everyone has played.', inPile(crew));
    else if (v.played) t = `${head('Your answer is in', '', `<div class="in">${inText(crew)}</div>`)}<div class="subs wait"${grid(crew.length - 1 + v.played.length, 1)}><div class="sub n${v.played.length}">${v.played.map(white).join('')}</div>${slots(crew.filter(p => p.id !== v.me))}</div>`;
    else t = head(v.pick > 1 ? `Pick ${v.pick} cards in the right order` : 'Pick your best answer', `${esc(czar?.name)} is the judge. ${v.pick > 1 ? 'The first card goes in the first blank.' : 'Tap a card to see how it fits.'}`, inPile(crew));
  } else {
    const all = v.subs.every(s => s.cards), n = v.subs.length, each = v.subs[0]?.n || 1;
    t = `${head(res ? `${esc(winner.name)} wins the round` : v.czar ? (all ? 'Pick your favorite' : 'Turn the cards and read them out loud') : `${esc(czar?.name)} is judging`)}<div class="subs${res ? ' done' : ''}"${res ? rest(n - 1, each) : grid(n, each)}>${v.subs.map((s, i) => {
      const cls = `sub n${s.n}${s.win ? ' win' : res || (v.crown ?? i) !== i ? ' lost' : ''}${best === i ? ' sel' : ''}`, body = s.cards ? s.cards.map(white).join('') : BACK.repeat(s.n);
      if (res) return `<div class="${cls}">${body}<p>${esc(s.name)}</p></div>`;
      if (!v.czar) return `<div class="${cls}">${body}</div>`;
      return `<button class="${cls}" data-act="sub" data-i="${i}" data-k="sub${i}"${s.cards ? (all ? '' : ' aria-disabled="true"') : ' aria-label="Turn this answer"'}>${body}</button>`;
    }).join('')}</div>`;
  }
  patch('table', t);

  const can = v.phase === 'play' && !v.czar && !v.played;
  patch('hand', v.phase === 'play' && !v.played && !v.watch ? `<h2>${v.czar ? 'Your hand (you sit this one out)' : 'Your hand'}</h2>` + v.hand.map(k => {
    const at = sel.findIndex(s => s.id === k.id);
    return `<button class="card${size(k.t)}${at >= 0 ? ' sel' : ''}" data-act="card" data-id="${esc(k.id)}" data-k="c${esc(k.id)}" aria-pressed="${at >= 0}"${can ? '' : ' disabled'}>${face(k)}${at >= 0 && v.pick > 1 ? `<b class="nr">${at + 1}</b>` : ''}</button>`;
  }).join('') : '');
  bar(czar); squeeze(); if (!$('game').offsetWidth) requestAnimationFrame(squeeze); // första gången syns spelet inte än, och då går inget att mäta
}
// Text som inte får plats på sitt kort blir mindre tills den gör det (bara i datorns layout).
function squeeze() {
  for (const e of document.querySelectorAll('#game .card>span')) {
    e.style.fontSize = ''; if (!BIG.matches) continue;
    for (let f = parseFloat(getComputedStyle(e).fontSize); f > 9 && e.scrollHeight > e.clientHeight + 1;) e.style.fontSize = --f + 'px';
  }
}
addEventListener('resize', squeeze); document.fonts?.ready.then(squeeze);
function bar(czar) {
  const wait = v.players.filter(p => !p.watch && p.on && !p.bot && !p.czar && !p.done).map(p => p.id === v.me ? 'you' : p.name);
  let t = '', b = '';
  if (v.phase === 'play') {
    if (v.czar || v.watch) t = wait.length ? `Waiting for ${names(wait)}.` : 'Waiting for more players.';
    else if (v.played) { t = `Waiting for ${names(wait)}.`; b = '<button data-act="undo" data-k="undo">Take it back</button>'; }
    else { const left = v.pick - sel.length; t = left ? `Pick ${left === 1 ? (sel.length ? 'one more card' : 'a card') : left + ' cards'}.` : 'Happy with that?'; b = `<button class="go" data-act="play" data-k="play"${left ? ' disabled' : ''}>Play ${v.pick > 1 ? 'the cards' : 'the card'}</button>`; }
  } else if (v.phase === 'judge') {
    const left = v.subs.filter(s => !s.cards).length;
    if (!v.czar) t = left ? `${czar?.name} is turning the cards.` : `${czar?.name} is picking a winner.`;
    else if (left) { t = `${plural(left, 'answer')} left to turn.`; b = '<button data-act="flip" data-k="flip">Turn the next one</button>'; }
    else { t = pickSub === null ? 'Tap the best answer.' : 'Are you sure?'; b = `<button class="go" data-act="win" data-k="win"${pickSub === null ? ' disabled' : ''}>Crown the winner</button>`; }
  } else { t = `Round ${v.round} is over. First to ${v.set.goal} points wins.`; if (!v.watch || v.host) b = '<button class="go" data-act="next" data-k="next">Next round</button>'; }
  if (v.hold) b = b.replace(/ disabled>|>/, ' disabled>'); if (v.now) t = v.now;
  $('bar').classList.toggle('mine', !v.watch && (v.phase === 'play' ? !v.czar && !v.played : v.phase === 'judge' && v.czar && v.crown === undefined)); // raden tänds när det är din tur
  patch('bar', `<p>${esc(t)}</p><span class="clock"></span>${b}`);
}
function over() {
  const r = v.players.filter(p => !p.watch).sort((a, b) => b.score - a.score);
  patch('over', `<section><h1>${esc(r[0]?.name)} has the worst judgement</h1><ol>${r.map(p => `<li>${avatar(p.av)}<span>${esc(p.name)}</span><span>${p.score}</span></li>`).join('')}</ol>
    ${v.host ? '<button class="go" data-act="lobby">Play again or switch game</button>' : '<p>The host can start a new game.</p>'}<button data-act="best">Copy all winning answers for Discord</button><button class="plain" data-act="leave">Leave the room</button></section>
    <section><h2>All winning answers</h2><div class="best">${v.wins.map(w => `<div class="card b${size(w.black + w.cards.join(''))}"><span><span>${filled(w.black, w.cards)}</span><small>${esc(w.name)}</small></span></div>`).join('')}</div></section>`);
}
function toggle(id) {
  const at = sel.findIndex(s => s.id === id), k = v.hand.find(k => k.id === id); if (!k) return;
  if (at >= 0) sel.splice(at, 1); else { if (sel.length >= v.pick) sel.pop(); sel.push({ id, t: k.t }); }
  game(); if (at < 0) pop(document.querySelector('#hand .sel[data-id="' + CSS.escape(id) + '"]'), { size: 1.06, ms: 220 });
}
// ---------- lagom takt (se games/shared/room.js) ----------
// Det sista svaret landar innan korten blandas, varje kort hinner vändas, och valet syns innan vinnaren visas.
function steps(o, x) {
  const hold = (ms, now, more) => [{ ...x, hold: true, now, ...more }, ms], czar = x.players.find(p => p.czar), out = ['result', 'over'].includes(x.phase);
  if (x.phase === 'play') {
    if (o.phase === 'play' && o.round === x.round) return null; // svaren får komma när de vill
    return [hold(900, 'Here comes a new question.', { hold: false, subs: 0, players: x.players.map(p => ({ ...p, done: false })) })];
  }
  const list = [];
  if (o.phase === 'play' && o.round === x.round) {
    const gone = o.hand.filter(k => !x.hand.some(h => h.id === k.id)), nr = k => sel.findIndex(s => s.id === k.id);
    const done = p => !p.czar && !p.watch && (p.on || p.bot || !!o.players.find(q => q.id === p.id)?.done);
    list.push(hold(1000, 'All the answers are in.', { phase: 'play', subs: x.subs.length, played: o.played || (gone.length && !x.watch && !x.czar ? gone.sort((a, b) => nr(a) - nr(b)) : null), players: x.players.map(p => ({ ...p, done: done(p), won: false })) }));
    if (!out) return [...list, hold(900, 'The answers are shuffled.')];
  }
  if (out && !['result', 'over'].includes(o.phase)) { // först vilket svar som valdes, sedan vem som skrev det
    const i = x.subs.findIndex(s => s.win), before = x.players.map(p => ({ ...p, won: false, score: o.players.find(q => q.id === p.id)?.score ?? p.score }));
    if (i >= 0) list.push(hold(1400, x.czar ? 'You have picked a winner.' : `${czar?.name || 'The judge'} has picked a winner.`, { phase: 'judge', crown: i, subs: x.subs.map(s => ({ cards: s.cards, n: s.n })), players: before }));
    if (i >= 0 && x.phase === 'over') list.push(hold(2800, `${x.subs[i].name} wins the whole game.`, { phase: 'result' }));
    return list;
  }
  if (x.phase === 'judge' && o.phase === 'judge' && x.subs.some((s, i) => s.cards && !o.subs[i]?.cards)) return [hold(650)];
  return o.phase === x.phase && o.round === x.round ? null : [];
}

// ---------- rörelser (se games/shared/fx.js) ----------
const answers = () => [...document.querySelectorAll('#table .sub')];
function measure() {
  const cards = rects('#hand .card'); if (v.phase === 'play' && v.played) answers()[0]?.querySelectorAll('.card').forEach((e, i) => cards.set(v.played[i]?.id, box(e)));
  return { cards, score: rects('#score li'), slots: rects('#table .slot'), subs: answers().map(box) };
}
function moves(o, at) {
  const li = id => [...$('score').children].find(e => e.dataset.id === id), was = id => o.players.find(p => p.id === id), black = $('black').firstElementChild, hand = [...document.querySelectorAll('#hand .card')];
  if (v.phase === 'over') {
    if (o.phase === 'over') return;
    rise(document.querySelectorAll('#over h1,#over li'), { step: 80 }); rise(document.querySelectorAll('.best .card'), { delay: 300, step: 70, y: 40 });
    return confetti(['var(--ink)', 'var(--soft)', 'var(--rule)'], { delay: 200 });
  }
  const avatars = rects('#score li', '.av'); // mäts innan raden börjar glida
  for (const e of $('score').children) from(e, at.score.get(e.dataset.id), { ms: 420, keep: true }); // den som får poäng kliver fram i raden
  if (v.phase === 'play' && (o.phase !== 'play' || o.round !== v.round)) { // ny runda
    flip(black, '<div class="card b"></div>'); return rise(hand, { delay: 160, step: 40, y: 60 });
  }
  if (v.phase === 'play') {
    const mine = answers()[0]?.querySelectorAll('.card');
    if (v.played && !o.played) mine?.forEach((e, i) => from(e, at.cards.get(v.played[i].id), { ms: 520, delay: i * 110 }));
    if (!v.played) { // nya kort på handen, eller ett svar som togs tillbaka
      const fresh = hand.filter(e => !at.cards.has(e.dataset.id)); rise(fresh, { step: 40, y: 60 });
      for (const e of hand) from(e, at.cards.get(e.dataset.id));
    }
    // Andras svar läggs på sin plats, eller på det svarta kortet där platserna inte syns, med baksidan upp.
    const b = box(black), spot = b && { left: b.right - 62, top: b.bottom - 58, width: 50, height: 70 }, place = id => [...document.querySelectorAll('#table :is(.slot,.in i)')].find(e => e.dataset.id === id);
    for (const p of v.players) if (p.done && !was(p.id)?.done) { const e = li(p.id)?.querySelector('.av'); pop(e); if (p.id !== v.me) { const to = place(p.id), card = to?.querySelector('.card'); if (box(card)) { from(card, avatars.get(p.id), { ms: 560, turn: -60 }); continue; } fly(BACK, avatars.get(p.id), box(to) || spot, { ms: 560, turn: -60 }); if (box(to)) pop(to, { delay: 510, size: 1.3, ms: 260 }); } }
  } else if (o.phase === 'play') {
    const old = [...at.slots.values()].reverse(); // från någon annans plats: så ser det ut som att svaren blandas
    answers().forEach((s, i) => s.querySelectorAll('.card').forEach(e => from(e, old[i % old.length] || box(black), { ms: 420, delay: i * (old.length ? 45 : 90), turn: -14, keep: true })));
  }
  if (v.phase !== 'play') v.subs.forEach((s, i) => { if (s.cards && Array.isArray(o.subs) && !o.subs[i]?.cards) answers()[i]?.querySelectorAll('.card').forEach((e, n) => flip(e, BACK, { delay: n * 160 })); });
  if (v.crown !== undefined && o.crown === undefined) { const e = answers()[v.crown]; pop(e, { size: 1.06, ms: 420 }); sign('👑', box(e), { size: 96, spin: 20, delay: 120 }); }
  if (v.phase === 'result' && o.phase !== 'result') {
    if (BIG.matches && o.phase === 'judge') answers().forEach((e, i) => from(e, at.subs[i], { ms: 560 })); // vinnaren växer fram bredvid det svarta kortet
    else pop(document.querySelector('#table .win'), { size: 1.08, ms: 520, delay: 120 });
    rise([$('table').querySelector('h2')], { y: -14 });
    for (const p of v.players) if (p.won) { const e = li(p.id); pop(e, { size: 1.12, delay: 420 }); say('+1', avatars.get(p.id), '', { delay: 420, up: 8 }); }
  }
}

const menuAct = a => () => { act(a); $('d-menu').close(); };

const HEROES = [
  ["IKEA's new flat-pack range: ___. Assembly required.", 'A moose who knows what you did.', 'Three badgers in a trench coat.', 'A sauna full of accountants.'],
  ['I forgot I was screen sharing. Now everyone knows about ___.', 'The goat from earlier.', 'A printer that can smell fear.', 'Four litres of melted butter.'],
  ['First came ___. Then came ___. Then came the police.', 'A swan with a grudge.', 'Emotional support vodka.', 'An accordion solo nobody asked for.'],
];
const [hb, ...hw] = HEROES[Math.floor(Math.random() * HEROES.length)];

boot({
  id: 'cah', lead: 'A black card asks the question. You answer with the worst thing in your hand. The judge picks a favorite.',
  hero: hw.map(t => white({ t })).join('') + blackCard({ t: hb }),
  credit: 'For adults. The original cards are by <a href="https://www.cardsagainsthumanity.com/" rel="noopener" target="_blank">Cards Against Humanity</a> and are used for free under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" rel="noopener" target="_blank">CC BY-NC-SA 4.0</a>. The list has been sorted and shortened, and new cards have been added. This game is not affiliated with Cards Against Humanity.',
  lobbyHtml: '<h2>Deck</h2><div id="pool"></div><div id="decks"></div><div id="own"></div>',
  settings: [
    ['goal', 'Points to win', '', [3, 5, 7, 10, 15].map(n => [n, String(n)])],
    ['hand', 'Cards in hand', '', [5, 7, 10].map(n => [n, String(n)])],
    ['timer', 'Time to think', 'When it runs out, chance decides.', [[0, 'No limit'], [45, '45 sec'], [60, '60 sec'], [90, '90 sec'], [120, '2 min']]],
  ],
  botText: 'They play random cards and never judge.',
  lobby, game, over, steps, now: (o, x) => x.phase === 'play' && o.phase === 'play' && !x.played !== !o.played, measure, moves,
  update(changed) {
    if (changed) { pickSub = null; if (v.phase !== 'play') sel = []; }
    if (v.phase === 'lobby') return;
    sel = v.czar || v.played ? [] : sel.filter(s => v.hand.some(k => k.id === s.id));
  },
  reset() { sel = []; pickSub = null; sent = false; },
  turn: () => (v.phase === 'play' && !v.czar && !v.played) || (v.phase === 'judge' && v.czar),
  menu: () => v.phase === 'play' && !v.watch && !v.czar && !v.played ? `<button data-act="swap"${v.players.find(p => p.id === v.me).score ? '' : ' disabled'}>Swap your whole hand (costs 1 point)</button>` : '',
  hostMenu: () => `<button data-act="mine">Add your own cards</button>${['play', 'judge'].includes(v.phase) ? '<button data-act="hurry">Stop waiting, let chance decide</button><button data-act="skip">Skip this round</button>' : ''}`,
  actions: {
    mine: () => { $('d-menu').close(); $('mine-t').value = mine(); preview(); $('d-mine').showModal(); $('mine-t').focus(); },
    card: d => toggle(d.id),
    play: () => { if (sel.length === v.pick) act({ do: 'play', cards: sel.map(s => ({ id: s.id })) }); },
    undo: () => act({ do: 'undo' }),
    sub: d => { const i = +d.i; if (!v.subs[i].cards) act({ do: 'show', i }); else if (v.subs.every(s => s.cards)) { pickSub = pickSub === i ? null : i; game(); } },
    flip: () => act({ do: 'show', i: v.subs.findIndex(s => !s.cards) }),
    win: () => { if (pickSub !== null) act({ do: 'win', i: pickSub }); },
    next: () => act({ do: 'next', r: v.round }),
    swap: menuAct({ do: 'swap' }), hurry: menuAct({ do: 'hurry' }), skip: menuAct({ do: 'skip' }),
    best: () => copy(v.wins.map(w => `**${w.name}:** ${fillText(w.black, w.cards)}`).join('\n'), 'Copied. Paste it in Discord.'),
  },
});
