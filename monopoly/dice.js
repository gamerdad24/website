// Tärningarna: riktiga kuber i 3D. De kastas från den som slår, studsar mot brädet och en av kanterna och rullar klart på sin
// plats. Kastet räknas ut i förväg, ruta för ruta, och spelas sedan upp av webbläsaren. Siffrorna kommer från servern: de är
// bestämda innan kastet börjar, och rörelsen räknas baklänges därifrån. Alla i rummet ser samma kast (samma frö).
import { stage } from '../games/shared/fx.js';

// ---------- räkna med vridningar (3 x 3-tabeller) ----------
const Q = Math.PI / 2, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const spin = ([x, y, z], a) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c; return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]; };
const mul = (...m) => m.reduce((a, b) => a.map(r => [0, 1, 2].map(c => r[0] * b[0][c] + r[1] * b[1][c] + r[2] * b[2][c])));
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(n => n / l); };
// Åt vilket håll varje sida pekar, och vridningen som lägger den överst. Motstående sidor blir sju tillsammans.
const SIDE = { 1: Z, 6: [0, 0, -1], 3: X, 4: [-1, 0, 0], 2: [0, -1, 0], 5: Y };
const UP = { 1: spin(Z, 0), 6: spin(Y, 2 * Q), 3: spin(Y, -Q), 4: spin(Y, Q), 2: spin(X, -Q), 5: spin(X, Q) };
const LIGHT = unit([-.35, -.5, .8]);
const lit = (m, n) => Math.max(0, m.reduce((a, r, i) => a + LIGHT[i] * (r[0] * SIDE[n][0] + r[1] * SIDE[n][1] + r[2] * SIDE[n][2]), 0));
const shade = (m, n) => Math.max(0, .42 * (.79 - lit(m, n))).toFixed(3); // en sida som ligger rakt upp är helt vit
const css = (m, [x, y, z], k = 1) => `matrix3d(${[0, 1, 2].flatMap(c => [...m.map(r => (r[c] * k).toFixed(4)), 0]).join()},${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)},1)`;

// ---------- en tärning ----------
// side(n) ritar en sida. tilt är hur mycket man ser den från sidan, turn hur snett den ligger.
export const die = side => `<div class="d3"><s></s><div class="cube">${Object.keys(SIDE).map(n => `<b class="s${n}"></b><i class="s${n}">${side(n)}<u></u></i>`).join('')}</div></div>`;
export function rest(e, n, tilt, turn) {
  const m = mul(spin(X, tilt), spin(Z, turn), UP[n]), c = e.querySelector('.cube'); c.style.transform = css(m, [0, 0, 0]);
  for (const i of c.querySelectorAll('i')) i.lastElementChild.style.opacity = shade(m, i.className[1]);
}

// ---------- kastet ----------
// Studsarna: hur länge varje båge varar (sekunder), och hur stor del av farten som är kvar.
const HOPS = [.38, .32, .23, .15], FAST = [1, .8, .62, .48], DT = 1 / 60, LATE = [0, .06];
// De sista varven tippar tärningen över en kant i taget: trögt upp till kanten, och sedan faller den.
function tips(count) {
  const out = []; let t = 0;
  for (let k = 0; k < count; k++) { let a = 0, w = k === count - 1 ? 8.9 : 12; while (a < Q) { out.push([t, k * Q + a]); w -= 125 * Math.cos(Q / 2 + a) * .002; a += w * .002; t += .002; } }
  for (let u = 0; u <= 1; u += .02) out.push([t + u * .11, count * Q - .09 * 4 * u * (1 - u)]); // en liten gungning när den lagt sig
  return out;
}
const DEEP = 1000, TIPS = [tips(2), tips(1)], AIR = HOPS.reduce((a, b) => a + b);
export const ROLL = Math.ceil(Math.max(...TIPS.map((t, i) => LATE[i] + AIR + t.at(-1)[0])) * 1000) + 40; // så länge tar ett kast (ms)
const random = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const turns = (rolls, flat) => { const r = random(rolls * 77 + 5); return flat ? [0, 0] : [-.1 - r() * .16, .08 + r() * .18]; };

// slots: där tärningarna ska ligga. from: rutan de kastas från. walls: brädets kanter. done() anropas när båda ligger still.
export function roll(slots, nums, from, walls, { seed, tilt, side }, done) {
  const r = random(seed * 131 + 17), turn = turns(seed, !tilt), mid = a => [a.left + a.width / 2, a.top + a.height / 2], thrown = []; let left = slots.length;
  slots.forEach((slot, i) => {
    const s = slot.width, end = mid(slot), start = from ? mid(from) : [walls.left, end[1]], down = start[1] < end[1];
    const wall = [end[0] + (i ? 1 : -1) * (.04 + r() * .16) * walls.width, down ? walls.bottom - s * .7 : walls.top + s * .7];
    const go = (a, b) => unit([b[0] - a[0], b[1] - a[1]]), c = Math.cos(turn[i]), q = Math.sin(turn[i]), want = go(wall, end), count = i ? 1 : 2;
    const last = [[c, q], [-q, c], [-c, -q], [q, -c]].sort((a, b) => b[0] * want[0] + b[1] * want[1] - a[0] * want[0] - a[1] * want[1])[0]; // det håll längs en av kanterna som passar bäst
    const stop = [end[0] - last[0] * s * count, end[1] - last[1] * s * count], d1 = go(start, wall), d2 = go(wall, stop), l1 = Math.hypot(wall[0] - start[0], wall[1] - start[1]), l2 = Math.hypot(stop[0] - wall[0], stop[1] - wall[1]);
    const v = (l1 + l2) / HOPS.reduce((a, t, n) => a + t * FAST[n], 0), roll = ([x, y], z = 0) => unit([-y, x, z]), a1 = roll(d1, r() - .5), a2 = roll(d2, r() * .6 - .3), a3 = roll(last), base = mul(spin(Z, turn[i]), UP[nums[i]]);
    const k = Math.min(1.25 / s, 9 / l1), k2 = Math.min(1.7 / s, 7.5 / l2), frames = [], dark = [], floor = [], sides = Object.keys(SIDE), shades = sides.map(() => []), time = LATE[i] + AIR + TIPS[i].at(-1)[0], count2 = Math.ceil(time / DT);
    for (let f = 0; f <= count2; f++) {
      const t = Math.max(0, Math.min(time, f * DT) - LATE[i]); let at, high = 0, m;
      if (t < AIR) {
        let n = 0, t0 = 0, far = 0; while (t - t0 >= HOPS[n]) { far += v * FAST[n] * HOPS[n]; t0 += HOPS[n++]; }
        const u = (t - t0) / HOPS[n]; far += v * FAST[n] * (t - t0); high = s * (16.5 * HOPS[n] ** 2 * 4 * u * (1 - u) + (n ? 0 : .5 * (1 - u)));
        at = far < l1 ? [start[0] + d1[0] * far, start[1] + d1[1] * far] : [wall[0] + d2[0] * (far - l1), wall[1] + d2[1] * (far - l1)];
        m = mul(spin(a1, -k * Math.max(0, l1 - far)), spin(a2, -k2 * Math.min(l2, l1 + l2 - far)), spin(a3, -Q * count), base);
      } else {
        const a = (TIPS[i].find(x => x[0] >= t - AIR) || TIPS[i].at(-1))[1], n = Math.min(count - 1, Math.floor(a / Q)), x = (n + .5) * s - s * Math.SQRT1_2 * Math.cos(Q / 2 + a - n * Q);
        at = [stop[0] + last[0] * x, stop[1] + last[1] * x]; m = mul(spin(a3, a - Q * count), base);
      }
      high += s / 2 * (Math.abs(m[2][0]) + Math.abs(m[2][1]) + Math.abs(m[2][2])) - s / 2; // lutar den vilar den på ett hörn, och mitten ligger högre
      const seen = mul(spin(X, tilt), m), x = at[0] - end[0], y = at[1] - end[1], near = Math.cos(tilt) * high, keep = 1 - near / DEEP; // närmare ögat blir den större, men den ska inte glida utåt
      frames.push(css(seen, [x * keep, y * keep - Math.sin(tilt) * high, near], Math.min(1, .4 + t * 5)));
      sides.forEach((n, j) => shades[j].push(shade(seen, n)));
      floor.push(`translate(${(x + high * .25).toFixed(1)}px,${(y + high * .3).toFixed(1)}px) scale(${(1 + high / s * .3).toFixed(3)})`);
      dark.push((Math.min(1, t * 5) / (1 + high / s * .7) * (tilt ? 1 : Math.min(1, (time - f * DT) * 6))).toFixed(3));
    }
    const d = document.createElement('div'), o = { duration: count2 * DT * 1000, fill: 'both' }; d.innerHTML = die(side); const e = d.firstChild, cube = e.querySelector('.cube'); e.classList.add('fly3');
    e.style.setProperty('--s', s + 'px'); e.style.left = slot.left + 'px'; e.style.top = slot.top + 'px'; stage().append(e); thrown.push(e);
    e.querySelector('s').animate({ transform: floor, opacity: dark.map(n => Math.max(0, n)) }, o); cube.querySelectorAll('i').forEach((f, j) => f.lastElementChild.animate({ opacity: shades[sides.indexOf(f.className[1])] }, o));
    const a = cube.animate({ transform: frames }, o); a.onfinish = a.oncancel = () => { if (e._down) return; e._down = true; if (--left) return; done(); for (const x of thrown) x.remove(); };
  });
}
