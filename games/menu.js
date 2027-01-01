import { GAMES, gameInfo } from './shared/games.js';
import { whichGame, cleanCode } from './shared/net.js';

const $ = id => document.getElementById(id);
const ABOUT = {
  cah: 'Fill in the blank with the worst card in your hand. A new judge picks the winner every round. Not for kids.',
  uno: 'Match the color or the number and get rid of your cards first. Five play styles, from classic to chaos.',
  monopoly: 'Buy the sandbox, charge rent for the only toilet and be the last one who is not broke.',
};
$('list').innerHTML = GAMES.map(g => `<article class="${g.id}${g.ready ? '' : ' soon'}"><div class="art">${g.art}</div><h2>${g.title}</h2><p class="facts">${g.like}. <span>${g.ready ? g.players : 'Coming soon'}.</span></p><p class="about">${ABOUT[g.id] || ''}</p>${g.ready ? `<a class="play" href="${g.path}" aria-label="Play ${g.title}">Play</a>` : ''}</article>`).join('');
async function go(code) {
  const btn = $('go').querySelector('button'), say = t => { $('error').textContent = t; };
  if (code.length !== 6) return say('The code is six letters.');
  btn.disabled = true; say('Looking for the room …');
  try { const g = gameInfo(await whichGame(code)); if (g) { location.href = g.path + '#' + code; return; } say(`There is no room called ${code}.`); } catch (e) { say(e.message); }
  btn.disabled = false;
}
$('go').onsubmit = e => { e.preventDefault(); go(cleanCode($('code').value.split('#').pop())); };
if (cleanCode(location.hash).length === 6) { $('code').value = cleanCode(location.hash); go($('code').value); }
