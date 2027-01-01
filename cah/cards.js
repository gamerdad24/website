// Tolkar värdens egna kort och fyller i svaren. Används både av sidan och servern.
export const MAX_TEXT = 140;
export const MAX_OWN = 300;

export function parseLine(raw) {
  let t = String(raw).replace(/[\s\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
  if (!t || t[0] === '#') return null;
  let c = null;
  const m = t.match(/^(svart|vit|black|white)\s*:\s*(.+)$/i);
  if (m) { c = /^(svart|black)$/i.test(m[1]) ? 'b' : 'w'; t = m[2]; }
  t = t.replace(/_{2,}/g, '___').replace(/(^|[^\wåäöÅÄÖ])_(?![\wåäöÅÄÖ])/g, '$1___');
  if (!c) c = t.includes('___') || /\?["”»]?$/.test(t) ? 'b' : 'w';
  if (t.length > MAX_TEXT) t = t.slice(0, MAX_TEXT - 1).trimEnd() + '…';
  return { c, t };
}

export function parseList(text, max = 5000) {
  const out = [], seen = new Set();
  for (const line of String(text).split(/\r?\n/)) {
    const k = parseLine(line);
    if (!k || seen.has(k.t.toLowerCase())) continue;
    seen.add(k.t.toLowerCase());
    out.push(k);
    if (out.length >= max) break;
  }
  return out;
}

export const pickOf = t => Math.min(3, Math.max(1, t.split('___').length - 1));

export const cap = t => t.charAt(0).toUpperCase() + t.slice(1);

// Delar upp ett ifyllt svart kort i bitar: {t, svar:true/false}
export function fill(black, answers) {
  const parts = black.split('___'), out = [];
  if (parts.length === 1) return [{ t: black + ' ' }, ...answers.map(a => ({ t: cap(a), svar: true }))];
  let before = '';
  parts.forEach((_, i) => {
    const p = parts[i];
    if (p) out.push({ t: p });
    before += p;
    if (i === parts.length - 1) return;
    if (i >= answers.length) { out.push({ t: '___' }); before += '___'; return; }
    let a = answers[i];
    // "A goat." mitt i en mening ska bli "a goat".
    if (/^(?:An?|The|My|Our|Your|Some|Another|One|Two|Three|Those|This|All|Not|How|When|What|[A-Z][a-z]+ing)\b/.test(a)) a = a[0].toLowerCase() + a.slice(1);
    if (/[!?]$/.test(a)) parts[i + 1] = parts[i + 1].replace(/^\./, '');
    else if (parts[i + 1].trim()) a = a.replace(/\.$/, '');
    if (/(^|[.!?]\s+|["”(]\s*)$/.test(before)) a = cap(a);
    out.push({ t: a, svar: true });
    before += a;
  });
  return out;
}
export const fillText = (b, a) => fill(b, a).map(x => x.t).join('');
