// Ritar korten. Varje färg har en egen form, så att de går att skilja åt även för färgblinda.
export const COLORS = ['r', 'b', 'g', 'y'];
export const NAMES = { r: 'Red', b: 'Blue', g: 'Green', y: 'Yellow' };
const FILL = { r: '#e0262d', b: '#1763d9', g: '#12853f', y: '#ffc21a', w: '#1f1b2b' };
const TEXT = { r: '#c9161d', b: '#1356c0', g: '#0e6f34', y: '#a06400', w: '#1f1b2b' };
// Formerna är ritade i en ruta på 100x100 med mitten i 0,0.
const SHAPE = {
  r: '<path d="M0-48 48 0 0 48-48 0z" stroke-width="8"',
  b: '<circle r="44" stroke-width="4"',
  g: '<path d="M-37-37H37V37H-37z" stroke-width="12"',
  y: '<path d="M0-50 14-33 35-35 33-14 50 0 33 14 35 35 14 33 0 50-14 33-35 35-33 14-50 0-33-14-35-35-14-33z" stroke-width="6"',
};
export const shape = (c, fill = FILL[c]) => `${SHAPE[c]} fill="${fill}" stroke="${fill}" stroke-linejoin="round"/>`;
const at = (x, y, s, t) => `<g transform="translate(${x} ${y}) scale(${s})">${t}</g>`;
const four = s => at(-21, -21, s, shape('r')) + at(21, -21, s, shape('b')) + at(-21, 21, s, shape('y')) + at(21, 21, s, shape('g'));
const ICON = {
  skip: c => `<circle r="23" fill="none" stroke="${c}" stroke-width="9"/><path d="M-15 15 15-15" stroke="${c}" stroke-width="9"/>`,
  rev: c => `<path d="M-20 4V-4Q-20-15-9-15H8M20-4V4Q20 15 9 15H-8" fill="none" stroke="${c}" stroke-width="8"/><path d="M6-27 23-15 6-3zM-6 27-23 15-6 3z" fill="${c}"/>`,
};
const text = (t, size, fill, x = 0, y = 0) => `<text x="${x}" y="${y + size * .36}" font-size="${size}" fill="${fill}" text-anchor="middle">${t}</text>`;
const mark = (k, size, c) => ICON[k.k] ? at(0, 0, size / 56, ICON[k.k](c)) : text(k.k, size, c);

export function svg(k) {
  const wild = k.c === 'w', f = FILL[k.c];
  const mid = k.k === 'wild' ? at(50, 75, .95, four(.38)) : k.k === '+4' ? at(50, 75, .95, four(.38)) + `<circle cx="50" cy="75" r="21" fill="#fff"/>` + text('+4', 27, FILL.w, 50, 75)
    : at(50, 75, 1, at(0, 0, .78, shape(k.c, '#fff')) + mark(k, k.k === '+2' ? 42 : 50, TEXT[k.c]));
  const small = k.k === 'wild' ? '' : at(17, 22, 1, mark(k, 20, k.c === 'y' ? '#3d2700' : '#fff')) + at(83, 128, 1, `<g transform="rotate(180)">${mark(k, 20, k.c === 'y' ? '#3d2700' : '#fff')}</g>`);
  return `<svg viewBox="0 0 100 150" aria-hidden="true"><rect width="100" height="150" rx="13" fill="#fff"/><rect x="5" y="5" width="90" height="140" rx="9" fill="${f}"/>${mid}${wild && k.k === 'wild' ? '' : small}</svg>`;
}
export const back = '<svg viewBox="0 0 100 150" aria-hidden="true"><rect width="100" height="150" rx="13" fill="#fff"/><rect x="5" y="5" width="90" height="140" rx="9" fill="#1f1b2b"/>' +
  ['r', 'b', 'g', 'y'].map((c, i) => `<path d="M5 ${96 - i * 15}v-15L95 ${36 - i * 15 + 0}v15z" transform="translate(0 ${i * 0 + 17})" fill="${FILL[c]}"/>`).join('') + '</svg>';
export const colorIcon = c => `<svg viewBox="-54 -54 108 108" aria-hidden="true">${shape(c, '#fff')}${at(0, 0, .8, shape(c))}</svg>`;
export const label = k => (k.c === 'w' ? '' : NAMES[k.c] + ' ') + ({ skip: 'skip', rev: 'reverse', wild: 'Wild', '+4': 'Wild +4' }[k.k] || k.k);
