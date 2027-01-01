// Alla spel i menyn på /games. Nytt spel: lägg till en rad här (och en rad i games-server/src/games/index.js).
// ready: false visar spelet som "Coming soon".
const card = (x, y, r, f, inner = '') => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-27" y="-38" width="54" height="76" rx="7" fill="${f}"/>${inner}</g>`;
const lines = c => `<path d="M-18-26h30M-18-16h36M-18-6h22" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`;
const pip = (d, c, t) => `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/><text y="10" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="27" fill="${c}">${t}</text>`;
const tile = (i, c) => `<path d="M${i * 24} 0h24v38h-24z" fill="#f4f1e4"/><path d="M${i * 24} 27h24v11h-24z" fill="${c}"/><path d="M${i * 24} 0v38" stroke="#1b1b1b" stroke-width="1.5"/>`;

export const GAMES = [
  {
    id: 'cah', path: '/cah/', title: 'Bad Judgement', like: 'Like Cards Against Humanity', players: '3 to 16 players', ready: true,
    art: `<svg viewBox="0 0 200 130" aria-hidden="true">${card(66, 70, -14, '#fff', lines('#111'))}${card(134, 70, 13, '#fff', lines('#111'))}<g stroke="#fff" stroke-width="2">${card(100, 64, -2, '#000')}</g>${card(100, 64, -2, '#000', lines('#fff'))}</svg>`,
  },
  {
    id: 'uno', path: '/uno/', title: 'Last Card', like: 'Like Uno', players: '2 to 10 players', ready: true,
    art: `<svg viewBox="0 0 200 130" aria-hidden="true">${card(50, 76, -24, '#e0262d', pip('M0-22 22 0 0 22-22 0z', '#c9161d', '7'))}${card(83, 66, -8, '#1763d9', pip('M-20 0a20 20 0 0 1 40 0 20 20 0 0 1-40 0z', '#1356c0', '2'))}${card(117, 66, 8, '#12853f', pip('M-17-17h34v34h-34z', '#0e6f34', '4'))}${card(150, 76, 24, '#ffc21a', pip('M0-22 6-15 15-15 15-6 22 0 15 6 15 15 6 15 0 22-6 15-15 15-15 6-22 0-15-6-15-15-6-15z', '#a06400', '9'))}</svg>`,
  },
  {
    id: 'monopoly', path: '/monopoly/', title: 'Kindergarten Tycoon', like: 'Like Monopoly', players: '2 to 8 players', ready: false,
    art: `<svg viewBox="0 0 200 130" aria-hidden="true"><g transform="translate(36 78)"><path d="M-4-4h136v50h-136z" fill="#1b1b1b"/>${['#8e44ad', '#29a9e0', '#e5322d', '#f6c21c', '#2fa84f'].map((c, i) => tile(i, c)).join('')}<path d="M120 0h8v38h-8z" fill="#f4f1e4"/></g><path d="M62 70V47L80 32 98 47V70z" fill="#2fa84f"/><path d="M80 32 98 47V70H80z" fill="#21803a"/><path d="M76 70V57h9v13z" fill="#123f1f"/><path d="M116 70V40L140 22 164 40V70z" fill="#e5322d"/><path d="M140 22 164 40V70H140z" fill="#ab1f1b"/><path d="M135 70V54h11v16zM121 46h8v8h-8zM151 46h8v8h-8z" fill="#4a0d0b"/></svg>`,
  },
];
export const gameInfo = id => GAMES.find(g => g.id === id);
