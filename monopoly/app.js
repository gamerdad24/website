// Det som är eget för det här spelet. Namn, priser och kort ligger i board.js. Lobby och meny ligger i /games/shared/room.js.
import { boot, v, act, $, esc, patch, plural, avatar, reactButton } from '../games/shared/room.js';
import { calm, box, fly, pop, shake, slam, rise, count, vanish, sign, say, confetti } from '../games/shared/fx.js';
import { gameInfo } from '../games/shared/games.js';
import { COLORS } from '../games/shared/avatars.js';
import { TILES, SETS, RAIL, WORDS, money } from './board.js';
import * as dice from './dice.js?v=1';

const TITLE = gameInfo('monopoly').title, N = TILES.length;
const who = id => v.players.find(p => p.id === id), seats = () => v.players.filter(p => !p.watch), me = () => who(v.me);
const name = p => (p?.id === v.me ? 'You' : esc(p?.name)), turn = () => v.players.find(p => p.turn);
const own = i => v.own[i] && { by: who(v.own[i][0]), h: v.own[i][1], m: !!v.own[i][2] };
const mine = p => Object.keys(v.own).map(Number).filter(i => v.own[i][0] === p.id);
const color = t => SETS[t.set]?.color || (t.set ? '#3a3a48' : '#fff');
const dot = (i, cls = '') => `<svg class="dot ${cls}" viewBox="0 0 12 12" aria-hidden="true"><rect width="12" height="12" rx="3" fill="${color(TILES[i])}"/></svg>`;
// Leksaksbokstäver, en färg per bokstav.
const toy = t => `<span class="toy" role="img" aria-label="${t}">${t.split(' ').map((w, k) => `<span>${[...w].map((c, i) => `<i class="y${(i + k * 2) % 6}">${c}</i>`).join('')}</span>`).join(' ')}</span>`;

// Två spelare kan ha valt samma färg. Här får alla en egen, så att man ser vem som äger vad.
function skins() {
  const used = new Set(), out = {};
  for (const p of seats()) { let c = p.av.c; while (used.has(c)) c = (c + 1) % COLORS.length; used.add(c); out[p.id] = { f: p.av.f, c }; }
  return out;
}
let skin = {};
// Fönster som är stora nog för datorns egen layout. Samma villkor som sist i style.css.
const BIG = matchMedia('(min-width:1000px) and (min-height:600px) and (hover:hover)');
const face = (p, cls) => avatar(skin[p?.id] || p?.av, cls);

// ---------- brädet ----------
const cell = i => i <= 10 ? [11, 11 - i] : i < 20 ? [21 - i, 1] : i <= 30 ? [1, i - 19] : [i - 29, 11]; // [rad, kolumn]
const mid1 = c => (c === 1 ? .8 : c === 11 ? 11.4 : c + .1) / 12.2 * 100, side = i => i % 10 === 0 ? 'c' : 'blTr'[Math.floor(i / 10)].toLowerCase();
const tiles = TILES.map((t, i) => {
  const b = document.createElement('button'), [r, c] = cell(i); b.className = `tile ${side(i)} k-${t.k}`; b.dataset.act = 'tile'; b.dataset.i = i; b.style.gridArea = `${r} / ${c}`;
  b.innerHTML = `${t.k === 'street' ? '<span class="band"></span>' : ''}<span class="ic">${t.icon}</span><span class="nm">${t.name}</span><span class="pr"></span><span class="ow"></span>`;
  if (t.k === 'street') b.firstChild.style.background = color(t); $('board').append(b); return b;
});
const houses = h => !h ? '' : `<svg viewBox="0 0 ${h === 5 ? 16 : h * 11} 11" aria-hidden="true">${h === 5 ? '<path d="M1 11V3h3v2h2V1h4v4h2V3h3v8z" fill="#fff" stroke="#111" stroke-width=".8"/>' : Array.from({ length: h }, (_, i) => `<path d="M${i * 11 + 1} 10.400V5l4.500-4 4.500 4v5.400z" fill="#fff" stroke="#111" stroke-width=".8"/>`).join('')}</svg>`;
function board() {
  const can = new Set(v.can?.build || []); let n = 0;
  TILES.forEach((t, i) => {
    const o = own(i), b = tiles[i], key = [o?.by?.id, o && JSON.stringify(skin[o.by?.id]), o?.h, o?.m, can.has(i), t.k === 'free' && v.pot].join(); if (b._k === key) return; const first = b._k === undefined && v.rolls, had = b._o || {}; b._k = key; b._o = o && { by: o.by?.id, h: o.h, m: o.m };
    b.classList.toggle('m', !!o?.m); b.classList.toggle('can', can.has(i));
    b.querySelector('.ow').innerHTML = o ? face(o.by) : ''; if (t.k === 'street') b.querySelector('.band').innerHTML = houses(o?.h);
    b.querySelector('.pr').textContent = t.k === 'free' && v.pot ? money(v.pot) : t.k === 'tax' ? money(t.n) : t.price && !o ? money(t.price) : '';
    b.setAttribute('aria-label', [t.name, t.price && !o ? `for sale, ${money(t.price)}` : '', o ? `owned by ${o.by?.name}` : '', o?.h ? (o.h === 5 ? WORDS.hotel : plural(o.h, WORDS.house)) : '', o?.m ? 'mortgaged' : ''].filter(Boolean).join(', '));
    if (!o || first) return; // det som är nytt på rutan stämplas dit
    if (had.by !== o.by?.id) slam(b.querySelector('.ow'), { delay: v.rolls ? 0 : 300 + n++ * 60 }); else if (had.h !== o.h) slam(b.querySelector('.band svg')); else if (had.m !== o.m && !calm()) b.animate({ scale: ['1 1', '0 1', '1 1'] }, 380);
  });
}
// ---------- pjäserna går en ruta i taget ----------
const shown = {}, HOP = 145, LEAP = 50; let walking = null, due = 0;
const hops = n => Math.max(0, n - 13) * LEAP + Math.min(n, 13) * HOP; // långa vägar går fort tills det är 13 rutor kvar
const token = id => [...$('tokens').children].find(e => e.dataset.id === id);
function place() {
  const at = {}; for (const p of seats()) if (!p.out && p.id in shown) (at[shown[p.id] + (p.jail && shown[p.id] === 10 ? 'j' : '')] ??= []).push(p);
  const field = $('tokens');
  for (const e of [...field.children]) if (!seats().some(p => p.id === e.dataset.id && !p.out)) vanish(e);
  for (const [k, list] of Object.entries(at)) list.forEach((p, n) => {
    let e = token(p.id); if (!e) { e = document.createElement('div'); e.dataset.id = p.id; field.append(e); }
    if (e._k !== JSON.stringify(skin[p.id])) { e._k = JSON.stringify(skin[p.id]); e.innerHTML = face(p); }
    const [r, c] = cell(parseInt(k)), m = list.length, w = m > 4 ? 3 : m > 1 ? 2 : 1, dx = (n % w - (w - 1) / 2) * 3, dy = (Math.floor(n / w) - (Math.ceil(m / w) - 1) / 2) * 3;
    e.style.left = mid1(c) + dx + '%'; e.style.top = mid1(r) + dy + '%'; e.classList.toggle('turn', !!p.turn); e.classList.toggle('jail', k.endsWith('j'));
  });
}
function walk() {
  if (walking) return place();
  due = performance.now(); hop();
}
function hop() {
  walking = null; let far = 0; const go = [];
  for (const p of seats()) {
    const a = shown[p.id]; if (a === p.pos) continue;
    const d = (p.pos - a + N) % N;
    if (a === undefined || p.jail || p.out || calm()) { shown[p.id] = p.pos; if (a !== undefined && p.jail) carry(p.id); } else { go.push(p.id); shown[p.id] = d >= N - 3 ? (a + N - 1) % N : (a + 1) % N; far = Math.max(far, d); }
  }
  place(); if (far && far <= 13) for (const id of go) token(id)?.firstElementChild.animate({ translate: ['0 0', '0 -42%', '0 0'] }, HOP);
  if (far) walking = setTimeout(() => { hop(); if (!walking) { const t = turn(); pop(tiles[t?.pos]?.querySelector('.ic'), { size: 1.5 }); late(); } }, Math.max(0, (due += far > 13 ? LEAP : HOP) - performance.now()));
}
// Till skamvrån går man inte: man blir buren dit genom luften.
function carry(id) {
  const e = token(id); if (!e || calm()) return; e.classList.add('far'); setTimeout(() => e.classList.remove('far'), 700);
  e.firstElementChild.animate({ scale: [1, 2, 1], rotate: ['0deg', '360deg'] }, { duration: 650, easing: 'ease-in-out' }); shake(tiles[10].querySelector('.ic'), { delay: 620 }); sign('🚨', box($('mid')), { size: 90 });
}

// ---------- pengarna ----------
// purse är summan som står på sidan. Den ändras först när pjäsen är framme, så att man inte ser hyran innan man har gått.
const purse = {}, line = id => [...$('folks').children].map(e => e.firstElementChild).find(e => e.dataset.id === id);
function folks() {
  patch('folks', seats().map(p => `<li><button data-act="who" data-id="${esc(p.id)}" data-k="w${esc(p.id)}" class="${p.turn ? 'turn' : ''}${p.out ? ' out' : ''}${p.on ? '' : ' off'}${mine(p).length || p.jail || !p.on ? '' : ' bare'}">${face(p)}<b>${name(p)}</b><span>${p.out ? 'broke' : money(purse[p.id] ?? p.cash)}</span><i>${mine(p).map(i => dot(i, v.own[i][2] ? 'm' : '')).join('')}</i>${!p.on && !p.out ? '<em>away</em>' : p.jail ? `<em>in ${WORDS.jail}</em>` : ''}</button></li>`).join(''));
}
function pay() {
  const diff = seats().map(p => ({ p, a: purse[p.id] ?? p.cash, n: p.cash - (purse[p.id] ?? p.cash) })).filter(d => d.n), face = p => box(line(p.id)?.querySelector('.av'));
  for (const p of seats()) purse[p.id] = p.cash;
  folks();
  for (const { p, a, n } of diff) { // lappen täcker aldrig summan: till vänster om den på datorn, över namnet på mobilen
    const e = line(p.id)?.querySelector('span'), r = box(e), all = box(line(p.id)), wide = innerWidth > 900 && !(BIG.matches && all?.width < 330); if (!r) continue; if (!p.out) count(e, a, p.cash, money);
    say((n > 0 ? '+' : '') + money(n), wide ? { left: r.left - 54, top: r.top, width: 0, height: r.height } : all, n > 0 ? 'good' : 'bad', { up: wide ? 0 : all.height / 2 - 3 });
  }
  for (const d of diff) if (d.n < 0) for (const q of diff) if (q.n > 0) for (let i = 0; i < 3; i++) fly('💵', face(d.p), face(q.p), { ms: 520, delay: i * 110, turn: 40 }); // från den som betalar till den som får
}

// ---------- lagfart: kortet för en ruta ----------
function deed(i) {
  const t = TILES[i], o = own(i);
  const head = `<div class="deed-h">${t.k === 'street' ? `<svg viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true"><rect width="10" height="10" fill="${color(t)}"/></svg>` : ''}<span>${t.icon}</span><b>${t.name}</b></div>`;
  if (!t.price) return `<div class="deed">${head}<p>${t.k === 'free' && v.pot ? `The pot is ${money(v.pot)}. Land here and take it.` : t.text || 'Draw a card and do what it says.'}</p></div>`;
  const row = (a, b, on) => `<tr${on ? ' class="on"' : ''}><td>${a}</td><td>${b}</td></tr>`, n = o ? seats().length && Object.entries(v.own).filter(([j, x]) => x[0] === o.by?.id && TILES[j].set === t.set).length : 0;
  const rows = t.k === 'street' ? t.rent.map((r, h) => row(h === 0 ? 'Rent' : h === 5 ? WORDS.hotel : plural(h, WORDS.house), money(r), o && !o.m && o.h === h)).join('')
    : t.k === 'rail' ? RAIL.map((r, h) => row(h ? `Owner has ${h + 1}` : 'Rent', money(r), o && !o.m && n === h + 1)).join('') : row('Rent', '4 times the dice', o && n === 1) + row('Owner has both', '10 times the dice', n === 2);
  return `<div class="deed">${head}<table>${rows}</table><p class="small">${t.k === 'street' ? `A ${WORDS.house} costs ${money(SETS[t.set].house)}.<br>` : ''}Mortgage: ${money(t.price / 2)}</p></div>`;
}

// ---------- spelet ----------
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
const die = n => `<svg viewBox="-16 -16 32 32" aria-hidden="true"><rect x="-15" y="-15" width="30" height="30" rx="7" fill="#fff" stroke="#111" stroke-width="2"/>${PIPS[n].map(([x, y]) => `<circle cx="${x * 7.5}" cy="${y * 7.5}" r="2.900" fill="#111"/>`).join('')}</svg>`;
// På datorn är tärningarna kuber i 3D också när de ligger still. Kastet, se dice.js.
const plain = n => die(n).replace(/<rect.*?>/, '<rect x="-16" y="-16" width="32" height="32" rx="6.500" fill="#fffdf6"/>'), TILT = .44;
function table() {
  patch('dice', v.dice ? `<div data-n="${v.rolls}" role="img" aria-label="Dice: ${v.dice.join(' and ')}">${v.dice.map(BIG.matches ? () => dice.die(plain) : die).join('')}</div>` : '');
  const turn = dice.turns(v.rolls); document.querySelectorAll('#dice .d3').forEach((e, i) => dice.rest(e, v.dice[i], TILT, turn[i]));
}
BIG.addEventListener('change', () => { if (v?.phase === 'play') table(); });
function cast() {
  const all = $('dice').firstElementChild, land = () => { $('dice').classList.remove('air'); if (v?.dice?.[0] === v?.dice?.[1]) for (const e of all.children) pop(e, { size: 1.3 }); };
  all.classList.add('thrown'); $('dice').classList.add('air');
  dice.roll([...all.children].map(box), v.dice, box(line(turn()?.id)?.querySelector('.av')), box($('board')), { seed: v.rolls, tilt: BIG.matches ? TILT : 0, side: BIG.matches ? plain : die }, land);
}
function game() {
  skin = skins();
  patch('tools', `${v.ends !== null ? `<p>${v.ends} min left</p>` : ''}${reactButton}<button data-act="menu" data-k="menu">Menu</button>`);
  folks();
  board(); walk();
  table();
  offers(); props();
  if (walking) $('game').classList.toggle('mine', turn()?.id === v.me), patch('bar', `<p>${v.now ? esc(v.now) : v.dice ? `${name(turn())} rolled ${v.dice[0] + v.dice[1]}.` : ''}</p>`); else late();
  if ($('d-tile').open) tile(+$('d-tile').dataset.i);
}
// Det som ska vänta tills pjäsen är framme.
function late() {
  if (v?.phase !== 'play') return; pay();
  const i = v.show !== undefined ? v.show : v.auction ? v.auction.i : v.step === 'buy' ? turn()?.pos : null;
  patch('mid-top', i !== null && i !== undefined ? `<div data-n="${v.rolls}">${deed(i)}</div>` : v.card ? `<div class="card ${v.card.k}" data-n="${v.rolls}"><b>${TILES.find(t => t.k === v.card.k).icon} ${TILES.find(t => t.k === v.card.k).name}</b><p>${v.card.t}</p>${v.card.cash ? `<strong>${v.card.cash > 0 ? '+' : ''}${money(v.card.cash)}</strong>` : ''}</div>` : `<div class="logo">${toy(TITLE)}</div>`);
  patch('log', v.log.slice(-6).map(l => `<li>${esc(l.t)}</li>`).join('')); $('log').scrollTop = 1e4;
  bar();
}
function bar() {
  if (v.hold) { $('game').classList.toggle('mine', turn()?.id === v.me); return patch('bar', `<p>${esc(v.now)}</p>`); }
  const t = turn(), m = me(), play = !v.watch && !m.out, b = []; let s;
  const B = (a, text, go, x = '') => b.push(`<button class="${go ? 'go' : ''}" data-act="${a}" data-k="${a}${x}" ${x}>${text}</button>`);
  if (v.auction) {
    const a = v.auction, top = a.by && who(a.by), step = Math.max(10, Math.round(TILES[a.i].price / 100) * 10);
    s = top ? `<b>${TILES[a.i].name}</b>: ${name(top)} ${a.by === v.me ? 'lead' : 'leads'} with ${money(a.bid)}.` : `<b>${TILES[a.i].name}</b> goes to the highest bidder.`;
    if (play && a.by !== v.me && !a.no) { for (const n of [1, 2, 5]) { const x = a.bid + n * step; if (x <= m.cash) B('bid', money(x), n === 1, `data-n="${x}"`); } B('nobid', 'I am out'); } else if (play && a.no) s += ' You are out.';
  } else if (v.debt) {
    s = `You owe ${v.debt.to ? esc(who(v.debt.to)?.name) : 'the bank'} <b>${money(v.debt.n)}</b> and have ${money(m.cash)}. ${v.debt.reach < v.debt.n ? 'You cannot raise that much. Make a trade or give up.' : 'Sell buildings or mortgage something. It is paid as soon as you have enough.'}`;
    if (v.debt.reach >= v.debt.n) B('raise', 'Choose what to sell', true); B('broke', 'Give up', v.debt.reach < v.debt.n);
  } else if (v.mine && v.step === 'roll') {
    if (m.jail) { s = `You are in ${WORDS.jail}. ${plural(m.jail, 'try', 'tries')} left to roll a double.`; B('roll', 'Roll for a double', true); if (m.cash >= 50) B('bail', `Pay ${money(50)}`); if (m.passes) B('pass', `Use a ${WORDS.pass}`); }
    else { s = v.again ? 'A double! Roll again.' : 'Your turn.'; B('roll', 'Roll the dice', true); }
  } else if (v.mine && v.step === 'buy') {
    const p = TILES[m.pos].price; s = m.cash >= p ? `<b>${TILES[m.pos].name}</b> is for sale. You have ${money(m.cash)}.` : `<b>${TILES[m.pos].name}</b> costs ${money(p)}. You need ${money(p - m.cash)} more.`;
    b.push(`<button class="go" data-act="buy" data-k="buy"${m.cash >= p ? '' : ' disabled'}>Buy for ${money(p)}</button>`); B('decline', v.set.auction ? 'Send it to auction' : 'No thanks');
  } else if (v.mine) { s = v.can.build.length ? 'You can build. Otherwise end your turn.' : 'All done?'; B('end', 'End turn', true); } else {
    const w = who(v.wait); s = `${w?.id !== t?.id ? `${name(w)} has to raise money.` : `${name(t)} ${t?.jail && v.step === 'roll' ? `is in ${WORDS.jail}.` : v.step === 'roll' ? 'is about to roll.' : v.step === 'buy' ? `is looking at ${TILES[t.pos].name}.` : 'is finishing the turn.'}`}`;
    if (v.watch) s = `You are watching. ${s}`; else if (m.out) s = `You are out. ${s}`;
  }
  if (v.now) s = esc(v.now);
  $('game').classList.toggle('mine', play && b.length > 0); // raden tänds när spelet väntar på dig
  if (play && !v.auction && seats().filter(p => !p.out).length > 1) B('trade', 'Trade');
  patch('bar', `<p${s.length > 110 ? ' class="long"' : ''}>${s}</p><span class="clock"></span><div class="btns">${b.join('')}</div>`);
}
// Mina rutor, med knappar för det som går att göra just nu.
function acts(i, all) {
  const t = TILES[i], c = v.can || {}, b = [], has = k => c[k]?.includes(i);
  if (has('build')) b.push(['build', `Build ${money(SETS[t.set].house)}`]);
  if (all && has('sell')) b.push(['sell', `Sell a building +${money(SETS[t.set].house / 2)}`]);
  if (all && has('mort')) b.push(['mort', `Mortgage +${money(t.price / 2)}`]);
  if (has('lift')) b.push(['lift', `Pay off ${money(Math.ceil(t.price * .55))}`]);
  return b.map(([a, x]) => `<button data-act="own" data-do="${a}" data-i="${i}" data-k="${a}${i}">${x}</button>`).join('');
}
const full = i => TILES.every((t, j) => t.set !== TILES[i].set || v.own[j]?.[0] === v.own[i][0]);
const list = (p, all) => mine(p).map(i => { const o = own(i); return `<li data-i="${i}" data-set="${TILES[i].set || ''}"${full(i) ? ' class="full"' : ''}><button class="prop${o.m ? ' m' : ''}" data-act="tile" data-i="${i}" data-k="p${i}">${dot(i)}<b>${TILES[i].name}</b><span>${o.m ? 'mortgaged' : TILES[i].k === 'util' ? 'rent: dice' : `rent ${money(v.rent[i])}`}</span>${houses(o.h)}</button>${p.id === v.me ? acts(i, all) : ''}</li>`; }).join('');
function props() {
  const m = me(); if (v.watch || m.out) return patch('props', '');
  const l = list(m, !!v.debt);
  patch('props', `<h2>Your properties</h2>${m.passes ? `<p>You have ${m.passes === 1 ? `a ${WORDS.pass}` : `${m.passes} ${WORDS.pass}es`}.</p>` : ''}${l ? `<ul>${l}</ul>` : '<p>You own nothing yet. Land on something and buy it.</p>'}`);
  for (const e of $('props').querySelectorAll('li')) e.style.setProperty('--c', color(TILES[e.dataset.i])); // färgen överst på kortet, på datorn
}
function tile(i) {
  $('d-tile').dataset.i = i; const o = own(i);
  patch('tile-b', `${deed(i)}${o ? `<p class="by">${face(o.by)}<span>${o.by?.id === v.me ? 'You own this' : `${esc(o.by?.name)} owns this`}${o.m ? ', and it is mortgaged, so nobody pays rent' : ''}.</span></p>${o.by?.id === v.me ? `<div class="row">${acts(i, true)}</div>${TILES[i].k === 'street' && !o.h && !v.can?.build?.includes(i) ? '<p class="small">You can build on your own turn once you own the whole color and nothing in it is mortgaged.</p>' : ''}` : ''}` : TILES[i].price ? `<p>For sale: <b>${money(TILES[i].price)}</b></p>` : ''}`);
}

// ---------- byteshandel ----------
const side2 = x => [...x.tiles.map(i => `<span class="chip">${dot(i)}${TILES[i].name}${v.own[i]?.[2] ? ' (mortgaged)' : ''}</span>`), ...(x.cash ? [`<span class="chip">${money(x.cash)}</span>`] : []), ...(x.passes ? [`<span class="chip">${WORDS.pass}</span>`] : [])].join('') || '<span class="chip">nothing</span>';
function offers() {
  patch('offers', v.offers.map(o => { const sent = o.from === v.me, q = who(sent ? o.to : o.from); return `<div>${face(q)}<div><p><b>${sent ? `Your offer to ${esc(q?.name)}` : `${esc(q?.name)} wants to trade`}</b></p><p>You give ${side2(sent ? o.give : o.get)}</p><p>You get ${side2(sent ? o.get : o.give)}</p></div><div class="row">${sent ? '' : `<button class="go" data-act="yes" data-id="${esc(o.id)}" data-k="y${esc(o.id)}">Accept</button>`}<button data-act="no" data-id="${esc(o.id)}" data-k="n${esc(o.id)}">${sent ? 'Take it back' : 'No thanks'}</button>${sent ? '' : `<button data-act="trade" data-id="${esc(q?.id)}" data-k="c${esc(o.id)}">Make another offer</button>`}</div></div>`; }).join(''));
}
let partner = null;
function trade(id) {
  const all = seats().filter(p => !p.out && p.id !== v.me); partner = all.find(p => p.id === id)?.id || all.find(p => p.id === partner)?.id || all[0]?.id; if (!partner) return;
  const free = i => !Object.keys(v.own).some(j => TILES[j].set === TILES[i].set && v.own[j][1]);
  const col = (p, k, h) => `<fieldset><legend>${h}</legend><label for="c-${k}">Money (has ${money(p.cash)})</label><input id="c-${k}" type="number" inputmode="numeric" min="0" max="${p.cash}" step="10" placeholder="0">${mine(p).map(i => `<label class="pick${free(i) ? '' : ' no'}"><input type="checkbox" data-side="${k}" value="${i}"${free(i) ? '' : ' disabled'}>${dot(i)}<span>${TILES[i].name}${v.own[i][2] ? ' (mortgaged)' : free(i) ? '' : ' (has buildings)'}</span></label>`).join('')}${p.passes ? `<label class="pick"><input type="checkbox" data-side="${k}" value="pass">${WORDS.pass}</label>` : ''}</fieldset>`;
  $('trade-b').innerHTML = `<div class="with">${all.map(p => `<button data-act="with" data-id="${esc(p.id)}" aria-pressed="${p.id === partner}">${face(p)}<b>${esc(p.name)}</b></button>`).join('')}</div><div class="cols">${col(me(), 'give', 'You give')}${col(who(partner), 'get', `You get from ${esc(who(partner).name)}`)}</div>`;
}
function send() {
  const pick = k => { const x = [...document.querySelectorAll(`#trade-b [data-side=${k}]:checked`)].map(e => e.value); return { cash: Math.max(0, Math.floor(+$('c-' + k).value) || 0), tiles: x.filter(i => i !== 'pass').map(Number), passes: x.includes('pass') ? 1 : 0 }; };
  const give = pick('give'), get = pick('get'), err = $('trade-e'), empty = x => !x.cash && !x.tiles.length && !x.passes;
  err.textContent = give.cash > me().cash ? 'You do not have that much money.' : get.cash > who(partner).cash ? `${who(partner).name} does not have that much money.` : empty(give) && empty(get) ? 'Pick something to trade first.' : '';
  if (err.textContent) return; act({ do: 'offer', to: partner, give, get }); $('d-trade').close();
}

function over() {
  clearTimeout(walking); walking = null; skin = skins();
  const r = seats().sort((a, b) => (a.place || 99) - (b.place || 99)), w = r[0];
  patch('over', `<section><h1>${toy(w?.id === v.me ? 'You win!' : 'Game over')}</h1><p class="lead">${w?.id === v.me ? '' : `${esc(w?.name)} wins. `}${r.filter(p => !p.out).length > 1 ? 'Time ran out, so the richest player takes it.' : 'Everyone else is broke.'}</p><ol>${r.map(p => `<li>${face(p)}<span>${esc(p.name)}</span><b>${p.out ? 'broke' : money(p.worth)}</b></li>`).join('')}</ol>
    ${v.host ? '<button class="go" data-act="lobby">Play again or switch game</button>' : '<p>The host can start a new game.</p>'}<button class="plain" data-act="leave">Leave the room</button></section>`);
}

// ---------- lagom takt (se games/shared/room.js) ----------
// Servern gör ett helt kast på en gång. Här visas det i ordning: tärningarna, vägen dit, kortet man drog, och sist pengarna.
const VERBS = { owes: 'owe', got: 'got', pays: 'pay', takes: 'take', stays: 'stay', was: 'were', is: 'are', leaves: 'leave' };
function tell(x, t = '') { // händelsen som den låter för den som läser
  const n = x.players.find(p => p.id === x.me)?.name; if (!n) return t;
  if (t.startsWith(n + ' ')) t = 'You' + t.slice(n.length).replace(/^ (\w+)/, (a, w) => ' ' + (VERBS[w] || w));
  return t.replace(` owes ${n} `, ' owes you ').replace(`: ${n} pays `, ': you pay ').replace(`, so ${n} stays `, ', so you stay ').replace(` with ${n}.`, ' with you.');
}
function steps(o, x) {
  if (o.phase !== 'play') return x.phase === 'play' ? [] : null;
  const was = id => o.players.find(p => p.id === id), old = o.players.find(p => p.turn), p = x.players.find(q => q.id === old?.id), seen = o.log.at(-1)?.n || 0, news = x.log.filter(l => l.n > seen);
  const you = (q, a, b) => (q?.id === x.me ? `You ${a}` : `${q?.name} ${b}`), until = re => { const l = news.find(l => re.test(l.t)); return l ? x.log.filter(k => k.n <= l.n) : o.log; };
  const hold = (ms, now, more = {}) => [{ ...x, phase: 'play', hold: true, mine: false, debt: null, auction: null, step: '', now, ...more, players: (more.players || x.players).map(q => ({ ...q, turn: q.id === old?.id })) }, ms];
  const out = x.players.find(q => q.out && was(q.id) && !was(q.id).out);
  if (out) return [hold(2200, tell(x, news.find(l => / is broke| left\. /.test(l.t))?.t || `${out.name} is out.`))];
  if (x.phase !== 'play') return [hold(1800, tell(x, x.log.at(-1)?.t))];

  const thrower = news.find(l => / rolled | missed three /.test(l.t))?.by; if (x.rolls > o.rolls && (x.rolls > o.rolls + 1 || thrower !== old?.id)) return []; // man har missat något, till exempel när nätet försvann
  if (p && x.rolls === o.rolls + 1) {
    const sum = x.dice[0] + x.dice[1], home = old.pos, cheat = news.some(l => / three doubles /.test(l.t)), sat = !!p.jail && p.jail < old.jail, stuck = old.jail && !p.jail && p.pos === home && !x.card;
    const before = (pos, jail) => ({ pot: o.pot, players: x.players.map(q => { const a = was(q.id); return a ? { ...q, cash: a.cash, passes: a.passes, pos: q === p ? pos : a.pos, jail: q === p ? jail : a.jail } : q; }) });
    const rolled = `${you(p, 'rolled', 'rolled')} ${sum}${x.dice[0] === x.dice[1] ? ', a double' : ''}.`, said = { card: null, log: until(/ rolled | missed three /) };
    const list = [hold(dice.ROLL, `${you(p, 'roll', 'rolls')} the dice.`, { throw: true, card: null, log: o.log, ...before(home, old.jail) }), hold(600, rolled, { ...said, ...before(home, old.jail) })];
    let at = home;
    if (!sat && !cheat && !stuck) { at = (home + sum) % N; list.push(hold(hops(sum) + 400, rolled, { ...said, ...before(at, 0) })); }
    if (x.card) list.push(hold(2200, `${you(p, 'drew', 'drew')} a card.`, { log: until(/ drew a card: /), ...before(at, 0) }));
    if (p.jail && !sat) list.push(hold(1300, `${you(p, 'go', 'goes')} to ${WORDS.jail}.`, { log: x.log, ...before(p.pos, p.jail) }));
    else if (!sat && !stuck && p.pos !== at) { const d = (p.pos - at + N) % N; list.push(hold(hops(d >= N - 3 ? N - d : d) + 400, `${you(p, 'move', 'moves')} to ${TILES[p.pos].name}.`, before(p.pos, 0))); }
    const gain = p.cash - was(p.id).cash, last = news.findLast(l => !/ rolled \d+[.,]| drew a card: | was sent to /.test(l.t))?.t;
    if (x.players.some(q => was(q.id) && was(q.id).cash !== q.cash) || (last && !sat && !cheat)) list.push(hold(1400, last ? tell(x, last) : `${gain < 0 ? you(p, 'pay', 'pays') : you(p, 'get', 'gets')} ${money(Math.abs(gain))}.`));
    else if (sat) list.push(hold(1000, `No double. ${you(p, 'stay', 'stays')} in ${WORDS.jail}.`));
    return list;
  }
  if (o.auction && !x.auction) { const i = o.auction.i, by = x.players.find(q => q.id === x.own[i]?.[0]), n = by && was(by.id).cash - by.cash; return [hold(1700, by ? `Sold! ${you(by, 'get', 'gets')} ${TILES[i].name} for ${money(n)}.` : `Nobody wanted ${TILES[i].name}.`, { show: i })]; }
  if (o.step === 'buy' && !o.auction && x.step !== 'buy' && !x.auction) return [hold(x.own[p?.pos] && !o.own[p.pos] ? 1200 : 900, tell(x, news.at(-1)?.t), { show: p?.pos })];
  if (Object.keys(x.own).some(i => o.own[i] && o.own[i][0] !== x.own[i][0])) return [[{ ...x, now: tell(x, news.find(l => / traded /.test(l.t))?.t) }, 1500]];
  return x.players.find(q => q.turn)?.id !== old?.id || (x.auction && !o.auction) || x.step !== o.step ? [] : null;
}

// Det som inte sköts av brädet, pjäserna och pengarna här ovanför (se games/shared/fx.js).
function moves(o) {
  const was = id => o.players.find(p => p.id === id);
  if (v.phase === 'over') {
    if (o.phase === 'over') return;
    rise(document.querySelectorAll('#over .toy i'), { y: -90, step: 60, ms: 420 }); rise(document.querySelectorAll('#over li'), { delay: 400, step: 110 }); return confetti(['#ff3b3f', '#ffd21f', '#25b550', '#35c3f3', '#ff8a1f', '#b04be0'], { delay: 200 });
  }
  if (o.phase !== 'play') return rise($('folks').children, { step: 70 });
  for (const p of seats()) { if (p.out && !was(p.id)?.out) shake(line(p.id)); if (p.turn && !was(p.id)?.turn) pop(line(p.id), { size: 1.05 }); }
  if (v.throw && !o.throw) cast(); else if (v.rolls !== o.rolls && v.dice) for (const e of $('dice').firstElementChild.children) pop(e);
  if (v.auction && !o.auction) sign('🔨', box($('mid')), { size: 110, spin: 70 });
  if (v.auction?.by && v.auction.bid !== o.auction?.bid) { pop(line(v.auction.by), { size: 1.05 }); say(money(v.auction.bid), box(line(v.auction.by)?.querySelector('.av')), 'bid'); }
  v.offers.forEach((x, i) => { if (!o.offers.some(y => y.id === x.id)) rise([$('offers').children[i]], { y: 50 }); });
}

const menuAct = a => () => { act(a); $('d-menu').close(); }, simple = ['roll', 'bail', 'pass', 'buy', 'decline', 'end', 'nobid'];
boot({
  id: 'monopoly', titleHtml: toy(TITLE), lead: 'Roll, buy everything and make your friends pay rent for the sandbox.',
  hero: '<div class="sky"><div class="bow"></div><div class="hill"></div><b class="p1">🚌</b><b class="p2">🛝</b><b class="p3">🧃</b><b class="p4">👑</b><b class="p5">💸</b></div>',
  credit: 'The board is drawn for this page. This game is not affiliated with Monopoly or Hasbro.',
  styles: [
    ['Classic', 'The normal rules. Anything nobody buys goes to auction.'],
    ['House rules', 'Fines pile up in a pot at Free Play. Double salary if you land on Drop-off. No auctions.'],
    ['Quick', '3 properties each from the start, 30 seconds to think, 30 minutes in total.'],
    ['Rich kids', '$3,000 each, 2 properties, a pot and double salary. Ends after an hour.'],
  ],
  settings: [
    ['cash', 'Money at the start', '', [1000, 1500, 2000, 3000].map(n => [n, money(n)])],
    ['deal', 'Properties at the start', 'Dealt at random.', [[0, 'None'], [2, '2 each'], [3, '3 each'], [4, '4 each']]],
    ['auction', 'Auctions', 'What you do not buy goes to the highest bidder.'],
    ['pot', 'Money pot', 'Taxes and fines pile up at Free Play.'],
    ['dbl', 'Double salary', 'For landing exactly on Drop-off.'],
    ['limit', 'Game length', 'When time is up, the richest player wins.', [[0, 'No limit'], [30, '30 min'], [60, '1 hour'], [90, '90 min']]],
    ['timer', 'Time to think', 'When it runs out, the game decides for you.', [[0, 'No limit'], [30, '30 sec'], [60, '60 sec'], [120, '2 min']]],
  ],
  botText: 'They buy, build, bid and trade.',
  game, over, steps, moves,
  update() { if (v.phase !== 'play') { for (const x of [shown, purse]) for (const k in x) delete x[k]; $('tokens').textContent = ''; for (const d of ['d-tile', 'd-trade', 'd-who']) if ($(d).open) $(d).close(); } },
  reset() { clearTimeout(walking); walking = null; for (const x of [shown, purse]) for (const k in x) delete x[k]; $('tokens').textContent = ''; },
  turn: () => v.mine || !!v.debt,
  hostMenu: () => v.phase === 'play' ? '<button data-act="hurry">Stop waiting, let the game decide</button>' : '',
  actions: {
    ...Object.fromEntries(simple.map(a => [a, () => act({ do: a })])),
    bid: d => act({ do: 'bid', n: +d.n }), own: d => act({ do: d.do, i: +d.i }), yes: d => act({ do: 'yes', id: d.id }), no: d => act({ do: 'no', id: d.id }), hurry: menuAct({ do: 'hurry' }),
    broke: () => { if (confirm('Give up? You are out of the game and everything you own goes to the one you owe.')) act({ do: 'broke' }); },
    raise: () => {
      const behavior = calm() ? 'auto' : 'smooth', box = $('props'); if (!BIG.matches) return box.scrollIntoView({ behavior, block: 'start' });
      const sell = [...box.querySelectorAll('li:has([data-do])')]; sell[0]?.scrollIntoView({ behavior, block: 'nearest' }); sell.forEach((e, i) => pop(e, { delay: i * 50, size: 1.08 }));
      box.classList.add('hint'); clearTimeout(box._hint); box._hint = setTimeout(() => box.classList.remove('hint'), 2500); // syns också utan rörelse
    },
    tile: d => { tile(+d.i); if ($('d-who').open) $('d-who').close(); if (!$('d-tile').open) $('d-tile').showModal(); },
    who: d => { const p = who(d.id); patch('who-b', `<h2>${face(p)}${esc(p.name)}</h2><p>${p.out ? 'Out of the game.' : `${money(p.cash)} in cash, ${money(p.worth)} in total.`}${p.passes ? ` Has a ${WORDS.pass}.` : ''}</p><ul>${list(p)}</ul>${!p.out && p.id !== v.me && !v.watch && !me().out ? `<button class="go" data-act="trade" data-id="${esc(p.id)}">Trade with ${esc(p.name)}</button>` : ''}`); $('d-who').showModal(); },
    trade: d => { $('trade-e').textContent = ''; trade(d.id); if ($('d-who').open) $('d-who').close(); $('d-trade').showModal(); }, with: d => trade(d.id), send,
    shut: () => { for (const d of ['d-tile', 'd-trade', 'd-who']) if ($(d).open) $(d).close(); },
  },
});
