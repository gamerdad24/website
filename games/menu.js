import { GAMES, gameInfo } from './shared/games.js';
import { whichGame, cleanCode } from './shared/net.js';

const $ = id => document.getElementById(id);
$('list').innerHTML = GAMES.map(g => {
  const inner = `${g.art}<b>${g.title}</b><span>${g.like}</span><span>${g.ready ? g.players : 'Coming soon'}</span>`;
  return g.ready ? `<a href="${g.path}">${inner}</a>` : `<div class="soon">${inner}</div>`;
}).join('');
async function go(code) {
  const btn = $('go').querySelector('button'), say = t => { $('error').textContent = t; };
  if (code.length !== 6) return say('The code is six letters.');
  btn.disabled = true; say('Looking for the room …');
  try { const g = gameInfo(await whichGame(code)); if (g) { location.href = g.path + '#' + code; return; } say(`There is no room called ${code}.`); } catch (e) { say(e.message); }
  btn.disabled = false;
}
$('go').onsubmit = e => { e.preventDefault(); go(cleanCode($('code').value.split('#').pop())); };
if (cleanCode(location.hash).length === 6) { $('code').value = cleanCode(location.hash); go($('code').value); }
if (matchMedia('(prefers-reduced-motion:reduce)').matches) $('bg').pause();
