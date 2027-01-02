// Det som alla spel delar: startsida, lobby, avatarer, åskådare, datorspelare, reaktioner och meny.
// Ett spel anropar boot({...}) med sina egna delar. Se games/README.md.
// All text från spelare går genom esc() innan den visas.
import { Link, createRoom, cleanCode } from './net.js';
import { FIGURES, COLORS, avatar } from './avatars.js';
import { GAMES, gameInfo } from './games.js';
import { calm, rise, pop } from './fx.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const area = (a, k, v) => { try { if (v === undefined) return a.getItem('games.' + k); if (v === null) a.removeItem('games.' + k); else a.setItem('games.' + k, v); } catch { /* privat läge */ } return null; };
export const store = (k, v) => area(localStorage, k, v);
const session = (k, v) => area(sessionStorage, k, v);
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const names = a => a.length < 2 ? a.join('') : a.length > 3 ? `${a.length} players` : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
export { avatar };

// Byter bara ut innehållet om det har ändrats, och behåller fokus och rullning.
export function patch(id, html) {
  const el = $(id); if (!el || el._h === html) return; el._h = html;
  const k = el.contains(document.activeElement) ? document.activeElement.dataset.k : null, x = el.scrollLeft;
  el.innerHTML = html; el.scrollLeft = x;
  if (k) [...el.querySelectorAll('[data-k]')].find(e => e.dataset.k === k)?.focus({ preventScroll: true });
}
let toastT;
export function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200); }
export async function copy(text, ok) { try { await navigator.clipboard.writeText(text); toast(ok); } catch { prompt('Copy this:', text); } }

export let v = null;           // det senaste läget från servern
let G, link = null, code = '', av, lastNote = 0, deadline = 0;
export const act = a => link?.send({ t: 'act', a });
const SMILE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8.7" cy="10" r="1.4" fill="currentColor"/><circle cx="15.3" cy="10" r="1.4" fill="currentColor"/><path d="M7.5 14q4.5 5 9 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
export const reactButton = `<button class="rx" data-act="rx" aria-label="Send a reaction">${SMILE}</button>`;
const REACTIONS = ['😂', '💀', '🔥', '😭', '👏', '🤡', '🤢', '❤️'];

// ---------- skelettet ----------
function build() {
  $('home').innerHTML = `<section class="intro"><p class="back"><a href="/games/">All games</a></p><h1>${G.titleHtml || G.title}</h1><p class="lead">${G.lead}</p>
    <form id="enter" autocomplete="off">
      <label for="name">Your name</label>
      <div class="who"><button type="button" id="av" data-act="av" aria-label="Choose your avatar"></button><input id="name" maxlength="20" placeholder="Same as on Discord" required></div>
      <div id="invited" hidden><button class="go" id="join-link" value="join">Join</button><button id="watch-link" value="watch">Just watch</button><button type="button" class="plain" id="not-invited">Use another code or make your own room</button></div>
      <div id="choices"><button class="go" id="create" value="create">Create a room</button>
        <div class="or"><label for="code">Or join with a code</label><div class="pair"><input id="code" maxlength="60" placeholder="ABCDEF" autocapitalize="characters" spellcheck="false"><button id="join" value="code">Join</button></div></div></div>
      <p id="error" role="alert"></p>
    </form>${G.credit ? `<p class="credit">${G.credit}</p>` : ''}</section><div class="hero" aria-hidden="true">${G.hero}</div>`;
  $('lobby').innerHTML = `<section class="invite"><h1>Invite your friends</h1><p class="lead">Paste the link in Discord. Anyone who has it can join until you lock the room.</p>
    <div class="code" id="code-big"></div><button class="go" data-act="copy">Copy the link</button><div id="people"></div></section>
    <section class="rules"><div id="switch"></div>${G.styles ? '<h2>Play style</h2><div id="styles"></div>' : ''}${G.lobbyHtml || ''}<h2>Rules</h2><div id="settings"></div><div id="start"></div><p class="links"><button class="plain" data-act="leave">Leave the room</button></p></section>`;
  document.body.insertAdjacentHTML('beforeend', `<dialog id="d-menu" aria-label="Menu"><div id="menu"></div></dialog>
    <dialog id="d-av" aria-labelledby="av-h"><h2 id="av-h">Your avatar</h2><div id="av-f"></div><div id="av-c"></div><div class="row"><button class="go" data-act="av-ok">Done</button></div></dialog>
    <div id="rx-pop" hidden>${REACTIONS.map((r, i) => `<button data-act="react" data-i="${i}" aria-label="React with ${r}">${r}</button>`).join('')}</div>
    <div id="floats" aria-hidden="true"></div><div id="toast" role="status" aria-live="polite"></div>`);
}

// ---------- avatar ----------
function drawAv() {
  $('av').innerHTML = avatar(av);
  patch('av-f', FIGURES.map((f, i) => `<button data-act="av-f" data-i="${i}" data-k="f${i}" aria-label="${f[0]}" aria-pressed="${i === av.f}">${avatar({ f: i, c: av.c })}</button>`).join(''));
  patch('av-c', COLORS.map((c, i) => `<button data-act="av-c" data-i="${i}" data-k="c${i}" aria-label="Color ${i + 1}" aria-pressed="${i === av.c}"><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="${c}"/></svg></button>`).join(''));
}
function setAv(a) { av = a; store('av', JSON.stringify(av)); drawAv(); }

// ---------- in och ut ur rum ----------
const screen = s => { if (document.body.dataset.screen !== s) { document.body.dataset.screen = s; scrollTo(0, 0); } };
function fail(t, info) { $('error').textContent = t || ''; $('error').classList.toggle('info', !!info); }
function busy(b, t) { for (const x of $('enter').querySelectorAll('button')) x.disabled = b; if (b) fail(t, true); }
// Ett slumpat id per rum, så att man får tillbaka sin plats om man laddar om eller stänger sidan.
function token(c) {
  let all = {}; try { all = JSON.parse(store('seats')) || {}; } catch { /* börja om */ }
  for (const k in all) if (Date.now() - all[k].at > 864e5) delete all[k];
  const id = all[c]?.id || Array.from(crypto.getRandomValues(new Uint8Array(24)), x => (x % 36).toString(36)).join('');
  all[c] = { id, at: Date.now() }; store('seats', JSON.stringify(all)); return id;
}
async function create() {
  busy(true, 'Creating the room …');
  try { join(await createRoom(G.id)); } catch (e) { busy(false); fail(e.message); }
}
function join(c, watch) {
  if (c.length !== 6) return fail('The code is six letters.');
  busy(true, 'Connecting …'); code = c;
  link = new Link({
    code: c, hello: () => ({ name: $('name').value, av, watch: !!watch, token: token(c) }), onBye: home, onReact: float,
    onStatus: ok => { const e = $('net'); e.hidden = ok || !v; e.textContent = 'Lost contact with the game server. Trying again …'; },
    onView: x => {
      session('room', code);
      if (x.game !== G.id) { link.close(); location.replace(gameInfo(x.game).path + '#' + code); return; }
      if (!v) history.replaceState(null, '', '#' + code);
      receive(x);
    },
  });
}
function home(t) {
  clearTimeout(timer); timer = 0; line = []; link = v = last = null; lastNote = 0; deadline = 0; G.reset?.();
  session('room', null); document.title = G.title; $('net').hidden = true; $('rx-pop').hidden = true;
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  busy(false); fail(t); screen('home'); arrive();
}
function leave() {
  if (!confirm(v.host && v.players.some(p => !p.bot && p.on && !p.host) ? 'Leave the room? Someone else becomes the host.' : 'Leave the room?')) return;
  link.leave(); history.replaceState(null, '', location.pathname); home('');
}
function arrive() {
  const c = cleanCode(location.hash), inv = c.length === 6;
  $('invited').hidden = !inv; $('choices').hidden = inv; $('join-link').textContent = `Join room ${c}`;
}

// ---------- lagom takt ----------
// Servern skickar ett helt drag på en gång: kortet som lades, följden och vems tur det är. Här visas det i steg, så att alla
// hinner se vad som händer innan nästa får börja. Spelets steps(gammalt, nytt) svarar med en lista med [läge att visa, tid i ms],
// eller null om inget har hänt som behöver tid. Sist kommer alltid det riktiga läget. Tiden är densamma för alla, också för den
// som har valt mindre rörelse. En flik som ingen ser väntar inte.
const BEAT = 400;     // så länge får det riktiga läget synas innan nästa händelse börjar
const BEHIND = 3;     // ligger fler händelser än så och väntar hoppar vi fram
let line = [], last = null, timer = 0;
function receive(x) {
  x.due = typeof x.left === 'number' ? Date.now() + x.left : 0;
  const steps = v && x.phase !== 'lobby' && !document.hidden ? G.steps?.(last, x) : null, quiet = !steps && timer && line.length; last = x;
  if (!v || x.phase === 'lobby' || document.hidden || (quiet && G.now?.(v, x))) return skip(); // now: det man själv gjorde ska synas direkt
  if (quiet) { for (const f of line) f.x = fresh(x, f.x); line.at(-1).x = x; return show(fresh(x, v)); } // mitt i en händelse: bara det som inte hör till draget får synas redan nu
  if (!steps) return show(x);
  line.push(...steps.map(([s, ms]) => ({ x: s, ms })), { x, ms: BEAT, end: true });
  if (!timer) next();
}
function next() {
  timer = 0; while (line.filter(f => f.end).length > BEHIND) line.shift();
  const f = line.shift(); if (!f) return;
  timer = setTimeout(next, f.ms); show(f.x);
}
// Visar det senaste läget på en gång.
export function skip() { clearTimeout(timer); timer = 0; line = []; if (last) show(last); }
export const waiting = () => !!timer;
function fresh(x, v) { // läget v, men med det som gäller direkt från x
  const keys = ['on', 'host', 'name', 'av', ...(G.live || [])];
  return { ...v, note: x.note, host: x.host, lock: x.lock, players: v.players.map(p => { const q = x.players.find(q => q.id === p.id); return q ? { ...p, ...Object.fromEntries(keys.map(k => [k, q[k]])) } : p; }) };
}

// ---------- visa läget ----------
function show(x) {
  const changed = !v || v.phase !== x.phase || v.round !== x.round, old = calm() ? null : v, at = old && G.measure?.();
  v = x; busy(false); fail('');
  deadline = v.due;
  if (v.note && v.note.n > lastNote) { toast(v.note.t); lastNote = v.note.n; }
  G.update?.(changed);
  if (v.phase === 'lobby') { lobby(); G.lobby?.(); screen('lobby'); }
  else if (v.phase === 'over') { G.over(); screen('over'); }
  else { G.game(); screen('game'); }
  if ($('d-menu').open) menu();
  clock(); document.title = (!v.watch && v.phase !== 'lobby' && G.turn?.() ? '● Your turn – ' : '') + G.title;
  // Sist, när allt redan står rätt: det som har ändrats får röra sig (se fx.js).
  if (old && v.phase !== 'lobby') G.moves?.(old, at); else if (old?.phase === 'lobby') crowd(old);
}
// Nya spelare glider in i lobbyn, och en ny avatar studsar till.
function crowd(old) {
  for (const li of document.querySelectorAll('#people li')) {
    const a = old.players.find(p => p.id === li.dataset.id), b = v.players.find(p => p.id === li.dataset.id);
    if (!a) rise([li]); else if (a.av.f !== b.av.f || a.av.c !== b.av.c) pop(li.querySelector('.av'));
  }
}
const kickBtn = p => v.host && !p.host && !p.bot ? `<button class="plain" data-act="kick" data-id="${esc(p.id)}" data-k="kick${esc(p.id)}">Remove</button>` : '';
const row = p => `<li class="${p.on ? '' : 'off'}" data-id="${esc(p.id)}">${avatar(p.av)}<b>${esc(p.name)}</b><span>${[p.id === v.me && 'you', p.host && 'host', p.bot && 'computer', !p.on && 'away'].filter(Boolean).join(', ')}</span>${kickBtn(p)}</li>`;
const seatBtn = () => v.watch ? (v.next ? '<button data-act="watch" data-k="seat">You join the next game. Keep watching instead</button>' : '<button data-act="sit" data-k="seat">Take a seat</button>') : '<button data-act="watch" data-k="seat">Watch instead</button>';
function lobby() {
  const seats = v.players.filter(p => !p.watch), watch = v.players.filter(p => p.watch), ready = GAMES.filter(g => g.ready);
  $('code-big').textContent = code;
  patch('people', `<div class="head"><h2>${plural(seats.length, 'player')}</h2>${reactButton}</div><ul>${seats.map(row).join('')}</ul>${watch.length ? `<h3>Watching</h3><ul>${watch.map(row).join('')}</ul>` : ''}<div class="row">${seatBtn()}<button data-act="av" data-k="av">Change avatar</button></div>`);
  patch('switch', ready.length > 1 ? `<h2>Game</h2><div class="games">${ready.map(g => `<button data-act="game" data-id="${g.id}" data-k="g${g.id}" aria-pressed="${g.id === v.game}"${v.host ? '' : ' disabled'}>${g.art}<b>${g.title}</b></button>`).join('')}</div>` : '');
  // Spelstilar: spelet skickar v.style, numret på den stil som reglerna stämmer med (-1 = egen blandning).
  if (G.styles) patch('styles', G.styles.map(([t, d], i) => `<button data-act="style" data-i="${i}" data-k="st${i}" aria-pressed="${v.style === i}"${v.host ? '' : ' disabled'}><b>${t}</b><span>${d}</span></button>`).join('') + (v.style < 0 ? '<p><b>Custom rules.</b> The details below have been changed.</p>' : ''));
  const bots = [[0, 'None'], ...Array.from({ length: v.maxBots }, (_, i) => [i + 1, String(i + 1)])];
  const sets = [...(G.settings || []), ...(v.maxBots ? [['bots', 'Computer players', G.botText || '', bots]] : []), ['lock', 'Lock the room', 'Nobody new can join.']];
  patch('settings', sets.map(([k, t, d, o]) => {
    const val = k === 'lock' ? v.lock : k === 'bots' ? v.bots : v.set[k], label = `${t}${d ? `<small>${d}</small>` : ''}`;
    if (!v.host) return `<div class="set"><b>${label}</b><b class="val">${o ? o.find(x => x[0] === val)?.[1] : val ? 'On' : 'Off'}</b></div>`;
    return `<div class="set"><label for="s-${k}">${label}</label>${o ? `<select id="s-${k}" data-set="${k}" data-k="${k}">${o.map(([n, l]) => `<option value="${n}"${n === val ? ' selected' : ''}>${l}</option>`).join('')}</select>` : `<input type="checkbox" id="s-${k}" data-set="${k}" data-k="${k}"${val ? ' checked' : ''}>`}</div>`;
  }).join(''));
  patch('start', v.host ? `${v.err ? `<p>${esc(v.err)}</p>` : ''}<button class="go" data-act="start" data-k="start"${v.err ? ' disabled' : ''}>Start the game</button>` : '<p><b>Waiting for the host to start the game.</b></p>');
}
function menu() {
  const lobbyText = v.phase === 'over' ? 'Back to the lobby' : 'End the game and go to the lobby', others = v.players.filter(p => !p.host && !p.bot), watch = v.players.filter(p => p.watch);
  patch('menu', `<h2>Room ${esc(code)}</h2><button data-act="copy">Copy the invite link</button><button data-act="av">Change avatar</button>${G.menu?.() || ''}${seatBtn()}
    ${watch.length ? `<p>Watching: ${esc(names(watch.map(p => p.name)))}</p>` : ''}
    ${v.host ? `<h2>For the host</h2>${G.hostMenu?.() || ''}<button data-act="lock">${v.lock ? 'Unlock the room' : 'Lock the room'}</button><button data-act="lobby">${lobbyText}</button>
      <ul>${others.map(p => `<li>${avatar(p.av)}<b>${esc(p.name)}</b>${kickBtn(p)}</li>`).join('')}</ul>` : ''}
    <button class="plain" data-act="leave">Leave the room</button><button data-act="close">Close the menu</button>`);
}
// Alla element med klassen "clock" räknar ner till deadline.
function clock() {
  const s = deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : null;
  for (const e of document.querySelectorAll('.clock')) { e.textContent = s === null ? '' : s; e.classList.toggle('hot', s !== null && s <= 10); }
}

// ---------- reaktioner ----------
let lastRx = 0;
function float(m) {
  const p = v?.players.find(p => p.id === m.id), r = REACTIONS[m.i]; if (!p || !r || $('floats').childElementCount > 24) return;
  const d = document.createElement('div'); d.innerHTML = `<b>${r}</b><span>${avatar(p.av)}${esc(p.name)}</span>`;
  d.style.left = 6 + Math.random() * 74 + '%'; $('floats').append(d); setTimeout(() => d.remove(), 2600);
}

// ---------- klick ----------
const close = () => $('d-menu').close();
const DO = {
  copy: () => copy(location.origin + location.pathname.replace(/\/$/, '') + '#' + code, 'Link copied. Paste it in Discord.'),
  leave, close, menu: () => { menu(); $('d-menu').showModal(); },
  kick: d => { const p = v.players.find(p => p.id === d.id); if (p && confirm(`Remove ${p.name} from the room?`)) act({ do: 'kick', id: p.id }); },
  start: () => act({ do: 'start' }), lock: () => act({ do: 'set', k: 'lock', v: !v.lock }), game: d => act({ do: 'game', id: d.id }), style: d => act({ do: 'set', k: 'style', v: +d.i }),
  watch: () => { if (v.phase === 'lobby' || v.watch || confirm('Give up your seat and watch instead?')) { act({ do: 'watch' }); close(); } },
  sit: () => { act({ do: 'sit' }); close(); },
  lobby: () => { if (v.phase === 'over' || confirm('End the game? All points are lost.')) { act({ do: 'lobby' }); close(); } },
  av: () => { close(); drawAv(); $('d-av').showModal(); }, 'av-f': d => setAv({ ...av, f: +d.i }), 'av-c': d => setAv({ ...av, c: +d.i }),
  'av-ok': () => { $('d-av').close(); if (v) act({ do: 'av', av }); },
  rx: () => { $('rx-pop').hidden = !$('rx-pop').hidden; },
  react: d => { const now = Date.now(); if (now - lastRx < 250) return; lastRx = now; link?.send({ t: 'react', i: +d.i }); },
};

export function boot(game) {
  G = { ...gameInfo(game.id), ...game }; build(); Object.assign(DO, G.actions);
  try { av = JSON.parse(store('av')); } catch { /* ny */ }
  if (!Number.isInteger(av?.f) || !Number.isInteger(av?.c)) av = { f: Math.floor(Math.random() * FIGURES.length), c: Math.floor(Math.random() * COLORS.length) };
  setAv(av); $('name').value = store('name') || '';
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (b && !b.disabled) DO[b.dataset.act]?.(b.dataset);
    if (!e.target.closest('#rx-pop,.rx')) $('rx-pop').hidden = true;
  });
  document.addEventListener('change', e => { const k = e.target.dataset?.set; if (k) act({ do: 'set', k, n: e.target.dataset.n, v: e.target.type === 'checkbox' ? e.target.checked : +e.target.value }); });
  $('not-invited').onclick = () => { history.replaceState(null, '', location.pathname); arrive(); };
  $('code').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('enter').requestSubmit($('join')); } };
  $('enter').onsubmit = e => {
    e.preventDefault(); if (link) return; fail(''); store('name', $('name').value.trim());
    const how = e.submitter?.value || ($('invited').hidden ? 'create' : 'join');
    if (how === 'create') create(); else join(cleanCode(how === 'code' ? $('code').value.split('#').pop() : location.hash), how === 'watch');
  };
  addEventListener('hashchange', () => { if (!link) arrive(); });
  addEventListener('online', () => link?.nudge());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) link?.nudge(); else if (timer) skip(); });
  setInterval(clock, 500); arrive();
  // Laddade man om sidan, eller bytte värden spel, går man tillbaka in automatiskt.
  const c = cleanCode(location.hash); if (c.length === 6 && session('room') === c && $('name').value) join(c);
}
