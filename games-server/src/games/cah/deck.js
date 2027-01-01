// Läser kortfilerna i server/cards och gör om dem till en lista.
import { pickOf } from '../../../../cah/cards.js';

export const CATS = ['vardag', 'sex', 'kropp', 'kand', 'pol', 'morkt', 'nya'];
export const REGS = ['us', 'uk', 'ca', 'au'];

export function parseDeck(text, file = '') {
  const out = []; let cat = null, c = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('# ') || line === '#') continue;
    const h = line.match(/^== (\S+) (svarta|vita)$/);
    if (h) { [, cat] = h; c = h[2] === 'svarta' ? 'b' : 'w'; if (!CATS.includes(cat)) throw new Error(`${file}: okänd kategori "${cat}"`); continue; }
    if (!cat) throw new Error(`${file}: kort före första rubriken: "${line}"`);
    const m = line.match(/^\((?:(us|uk|ca|au))?\s?(\d+)?\) (.+)$/);
    const k = { c, cat, t: m ? m[3] : line };
    if (m?.[1]) k.reg = m[1];
    if (m?.[2]) k.g = file + c + m[2];
    if (c === 'b') k.pick = pickOf(k.t);
    out.push(k);
  }
  return out;
}
