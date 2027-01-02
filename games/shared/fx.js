// Animationerna som alla spel delar. Allt här är bara utseende. Hur länge varje steg i ett drag visas bestämmer spelets
// steps() (se room.js), så att alla väntar lika länge. Den som har valt "mindre rörelse" i sin dator får väntan men ingen rörelse.
// Ett spel har två funktioner som room.js anropar: measure() precis innan ett nytt läge ritas, och moves(gammalt, mått)
// precis efter. moves() jämför det gamla läget med det nya och väljer vad som ska röra sig.
const still = matchMedia('(prefers-reduced-motion:reduce)');
export const calm = () => still.matches || document.hidden;
const SOFT = 'cubic-bezier(.2,.8,.3,1)';

// Rutan som ett element täcker, eller null om det inte syns.
export const box = e => { const r = e?.getBoundingClientRect(); return r?.width ? r : null; };
// Rutorna för alla element som har data-id, eller för något inuti dem.
export const rects = (sel, inner) => new Map([...document.querySelectorAll(sel)].map(e => [e.dataset.id, box(inner ? e.querySelector(inner) : e)]).filter(x => x[1]));
const mid = r => [r.left + r.width / 2, r.top + r.height / 2];
const run = (e, frames, o) => (e && !calm() ? e.animate(frames, { easing: SOFT, fill: 'backwards', ...o }) : null);

// ---------- på själva elementet ----------
// Elementet glider från rutan a till sin egen plats. keep: behåll storleken.
export function from(e, a, { ms = 340, delay = 0, turn = 0, keep = false } = {}) {
  const b = box(e); if (!a || !b) return;
  const [x1, y1] = mid(a), [x2, y2] = mid(b), x = x1 - x2, y = y1 - y2, s = keep ? 1 : a.width / b.width;
  if (Math.abs(x) + Math.abs(y) > 1 || Math.abs(s - 1) > .02) run(e, [{ translate: `${x}px ${y}px`, scale: s, rotate: turn + 'deg' }, {}], { duration: ms, delay });
}
// Kastar elementet från rutan a till sin plats: det lyfts i en båge och lägger sig med en liten duns.
export function toss(e, a, { ms = 520, turn = 0 } = {}) {
  const b = box(e); if (!a || !b) return;
  const [x1, y1] = mid(a), [x2, y2] = mid(b), s = a.width / b.width;
  run(e, [{ translate: `${x1 - x2}px ${y1 - y2}px`, rotate: turn + 'deg' }, { translate: '0px 0px', rotate: '0deg', offset: .82 }, {}], { duration: ms, easing: 'ease' });
  run(e, { scale: [s, Math.max(s, 1) * 1.16, 1, .96, 1], offset: [0, .42, .82, .9, 1] }, { duration: ms, easing: 'linear' });
}
export const pop = (e, { delay = 0, size = 1.3, ms = 380 } = {}) => run(e, { scale: [1, size, 1] }, { duration: ms, delay, easing: 'ease-out' });
export const shake = (e, { delay = 0 } = {}) => run(e, { translate: ['0px', '-6px', '6px', '-5px', '4px', '0px'] }, { duration: 380, delay, easing: 'linear' });
// Smäller fast, som en stämpel.
export const slam = (e, { delay = 0 } = {}) => run(e, [{ scale: 3, rotate: '-25deg', opacity: 0 }, { scale: .85, rotate: '4deg', opacity: 1, offset: .7 }, {}], { duration: 360, delay, easing: 'ease-in' });
// Flera element kommer fram ett i taget. Negativt y: uppifrån.
export const rise = (list, { delay = 0, step = 45, y = 18, ms = 320 } = {}) => [...list].forEach((e, i) => run(e, [{ opacity: 0, translate: `0px ${y}px` }, {}], { duration: ms, delay: delay + i * step }));
// Räknar upp eller ner en siffra som redan står rätt.
export function count(e, a, b, text = String) {
  if (!e || calm()) return; const start = performance.now();
  (function tick(now) {
    if (!e.isConnected) return; const k = Math.min(1, Math.max(0, (now - start) / 600));
    e.textContent = text(Math.round(a + (b - a) * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(tick);
  })(start);
}
// Krymper bort det som ligger i elementet och tar sedan bort det.
export function vanish(e) {
  if (calm()) return e.remove(); if (e._bye) return; e._bye = true;
  const a = (e.firstElementChild || e).animate({ scale: [1, 1.5, 0], rotate: ['0deg', '-20deg', '200deg'] }, { duration: 600, easing: 'ease-in', fill: 'forwards' }); a.onfinish = a.oncancel = () => e.remove();
}

// ---------- kopior i ett eget lager ovanpå sidan ----------
let layer;
export function stage() {
  if (!layer) { layer = document.createElement('div'); layer.id = 'fx'; layer.setAttribute('aria-hidden', 'true'); document.body.append(layer); }
  return layer;
}
function add(html, cls, frames, o, style = {}) {
  if (calm() || stage().childElementCount > 150) return null;
  const d = document.createElement('div'); d.className = cls; d.innerHTML = html; Object.assign(d.style, style); layer.append(d);
  const a = d.animate(typeof frames === 'function' ? frames(d) : frames, { fill: 'both', ...o }); a.onfinish = a.oncancel = () => d.remove(); return d;
}
const at = (x, y) => `calc(${x}px - 50%) calc(${y}px - 50%)`; // mitten av kopian hamnar på punkten
// Flyger från rutan a till rutan b, ligger kvar en stund (hold) och tonar bort.
export function fly(html, a, b, { ms = 400, delay = 0, hold = 0, turn = 0 } = {}) {
  if (!a || !b) return; const w = Math.max(a.width, b.width), all = ms + hold + 120, there = { translate: at(...mid(b)), scale: b.width / w, rotate: '0deg', opacity: 1 };
  add(html, 'fly', [{ translate: at(...mid(a)), scale: a.width / w, rotate: turn + 'deg', opacity: 1, easing: SOFT }, { ...there, offset: ms / all }, { ...there, offset: (ms + hold) / all }, { ...there, opacity: 0 }], { duration: all, delay }, { width: w + 'px' });
}
// Vänder ett kort på plats. back är kortets baksida.
export function flip(e, back, { delay = 0 } = {}) {
  const r = box(e), p = 'perspective(900px) '; if (!r) return;
  add(back, 'fly full', { transform: [p + 'rotateY(0deg)', p + 'rotateY(90deg)'] }, { duration: 170, delay, easing: 'ease-in' }, { width: r.width + 'px', height: r.height + 'px', translate: `${r.left}px ${r.top}px` });
  run(e, { transform: [p + 'rotateY(-90deg)', p + 'rotateY(0deg)'] }, { duration: 280, delay: delay + 170 });
}
// Ett märke som slår ner mitt i rutan och försvinner.
export function sign(html, r, { size = 60, spin = 0, delay = 0 } = {}) {
  if (!r) return; const translate = at(...mid(r));
  add(html, 'sign', [{ translate, scale: 2.4, rotate: -spin + 'deg', opacity: 0, easing: SOFT }, { translate, scale: 1, rotate: '0deg', opacity: 1, offset: .35 }, { translate, scale: 1, rotate: '0deg', opacity: 1, offset: .8 }, { translate, scale: .7, rotate: '0deg', opacity: 0 }], { duration: 950, delay }, { width: size + 'px', fontSize: size * .8 + 'px' });
}
// En liten lapp som stiger upp och stannar en bit (up) över rutans mitt. Håller sig innanför skärmen.
export function say(text, r, cls = '', { delay = 0, up = 30 } = {}) {
  if (!r) return; const [x, y] = mid(r);
  add('', 'say ' + cls, d => {
    d.textContent = text; const w = d.offsetWidth / 2 + 8, cx = Math.min(innerWidth - w, Math.max(w, x)), to = Math.max(d.offsetHeight / 2 + 4, y - up);
    return [{ translate: at(cx, to + 34), scale: .5, opacity: 0, easing: SOFT }, { translate: at(cx, to + 6), scale: 1, opacity: 1, offset: .18 }, { translate: at(cx, to), scale: 1, opacity: 1, offset: .8 }, { translate: at(cx, to - 8), scale: 1, opacity: 0 }];
  }, { duration: 1500, delay });
}
export function confetti(colors, { delay = 0 } = {}) {
  const W = innerWidth, H = innerHeight, r = (a, b) => a + Math.random() * (b - a);
  for (let i = 0, n = Math.min(110, 40 + W / 18); i < n; i++) {
    const left = i % 2, go = r(.08, .62) * W, x = left ? go : W - go, end = x + r(-60, 60), y = r(.04, .5) * H, big = r(7, 13), p = (x, y) => `${x}px ${y}px`;
    add('', 'bit', [{ translate: p(left ? -20 : W + 20, H * .8), rotate: '0deg', easing: 'cubic-bezier(.1,.7,.4,1)' }, { translate: p(x, y), rotate: r(-500, 500) + 'deg', offset: .35, easing: 'cubic-bezier(.5,0,.8,.7)' }, { translate: p(end, H + 30), rotate: r(-1100, 1100) + 'deg' }],
      { duration: r(1700, 3000), delay: delay + r(0, 220) }, { width: big + 'px', height: big * r(.45, 1) + 'px', background: colors[i % colors.length], borderRadius: i % 5 ? '1px' : '50%' });
  }
}
