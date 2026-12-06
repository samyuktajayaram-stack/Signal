// v20 · the dot matrix. Every graphic in Signal is a 5×5 grid of dots. Lit dots take the confidence colour; the rest
// of the grid stays faintly visible. Each mark has its own short motion (four frames). The logo fills row by row
// while Signal checks and rests full; each question plays its motion when you point at it or open it; listening
// moves like a voice.
const G = cells => { const a = new Array(25).fill(0); for (const [r, c, v] of cells) a[r * 5 + c] = Math.max(a[r * 5 + c], v ?? 1); return a; };
const ALL = G([...Array(25)].map((_, i) => [Math.floor(i / 5), i % 5, 1]));
const PER = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) if (r === 0 || r === 4 || c === 0 || c === 4) PER.push([r, c]);
const RING = [[1, 1], [1, 2], [1, 3], [2, 1], [2, 3], [3, 1], [3, 2], [3, 3]];
const rows = n => [...Array(n)].flatMap((_, r) => [0, 1, 2, 3, 4].map(c => [r, c]));

// a voice: columns of dots rising and falling around the middle row
const bars = hs => G(hs.flatMap((h, c) => { const out = []; const half = (h - 1) / 2; for (let r = 0; r < 5; r++) { const d = Math.abs(r - 2); if (d <= half) out.push([r, c, d === 0 ? 1 : 0.85]); } return out; }));

export const F = {
  // the logo fills along the diagonal, from the top-left corner to the bottom-right one
  logo: [0, 2, 4, 6, 8].map(k => G([...Array(25)].map((_, i) => [Math.floor(i / 5), i % 5]).filter(([r, c]) => r + c <= k).map(([r, c]) => [r, c, r + c === k && k < 8 ? 0.6 : 1]))),
  claim: [G([[4, 0], [4, 1], [4, 2], [4, 3], [4, 4]]), G([[4, 0, .5], [4, 1, .5], [4, 2, .5], [4, 3, .5], [4, 4, .5], [3, 2], [2, 2, .5]]), G([[4, 0, .5], [4, 1, .5], [4, 2, .5], [4, 3, .5], [4, 4, .5], [3, 2, .5], [2, 2], [1, 2]]), G([[4, 0], [4, 1], [4, 2], [4, 3], [4, 4], [3, 2], [2, 2], [1, 2], [0, 1], [0, 2], [0, 3]])],
  media: [1, 2, 3].map(k => G([...PER.map(([r, c]) => [r, c, .3]), [1, k], [2, k], [3, k]])).concat([G([...PER.map(([r, c]) => [r, c, .85]), [2, 2]])]),
  tone: [G([[2, 2]]), G([...RING.map(([r, c]) => [r, c, 1]), [2, 2, .4]]), G([...PER.map(([r, c]) => [r, c, 1]), ...RING.map(([r, c]) => [r, c, .4])]), G([[2, 2], ...RING.map(([r, c]) => [r, c, .6])])],
  source: [[[0, 0]], [[0, 4], [0, 2, .4]], [[4, 4], [2, 4, .4]], [[0, 4]]].map(o => G([[2, 2], [3, 1, .8], [3, 2, .8], [3, 3, .8], ...o])),
  spread: [G([[4, 0]]), G([[4, 0, .4], [3, 0], [4, 1], [2, 0, .6], [3, 1], [4, 2, .6]]), G([[4, 0, .3], [3, 1, .4], [2, 2], [1, 3, .7], [2, 1, .5], [3, 2, .5]]), G([[4, 0, .6], [3, 1, .8], [2, 2], [1, 3], [0, 4]])],
  narrative: [G([[0, 1], [1, 4], [3, 0], [4, 3], [2, 2, .5]]), G([[0, 2], [2, 4], [4, 2], [2, 0], [2, 2, .6]]), G([[1, 1], [1, 3], [3, 3], [3, 1], [2, 2]]), G([[1, 2], [2, 3], [3, 2], [2, 1], [2, 2]])],
  listen: [bars([1, 3, 5, 3, 1]), bars([3, 5, 1, 5, 3]), bars([1, 5, 3, 3, 5]), bars([3, 1, 5, 1, 3]), bars([5, 3, 3, 5, 1]), bars([1, 1, 3, 1, 1])],
  match: [G([[0, 2], [2, 4], [4, 2], [2, 0], [2, 2]]), G([[0, 3], [3, 4], [4, 1], [1, 0], [2, 2]]), G([[0, 4], [4, 4], [4, 0], [0, 0], [2, 2]]), G([[1, 1], [1, 3], [3, 3], [3, 1], [2, 2]])],
  none: [G([]), G([]), G([]), G([])]
};
F.account = F.source;
// how long each frame shows, and whether the mark rests on its last frame or keeps going
const PACE = { logo: 150, listen: 120, match: 140 }, BASE = 130;

export const LEVEL = { strong: '#FF4D5E', medium: '#FF9F43', faint: '#FFD54F' };
export const REST = '#3A3A3A';

// markup for one mark: 25 dots, each with its own opacity so a frame change can fade between them
export function dots(key, size = 20, color = '#FFFFFF', { frame = 3, rest = REST, cls = '' } = {}) {
  const fr = (F[key] || F.none)[frame] || F.none[0], step = 10, d = 6.8;
  let s = '';
  for (let i = 0; i < 25; i++) {
    const v = fr[i], x = (i % 5) * step + step / 2, y = Math.floor(i / 5) * step + step / 2;
    s += `<circle cx="${x}" cy="${y}" r="${d / 2}" style="fill:${v > 0 ? color : rest};fill-opacity:${v > 0 ? v : 1}"/>`;
  }
  return `<svg class="dm ${cls}" data-k="${key}" data-c="${color}" data-r="${rest}" width="${size}" height="${size}" viewBox="0 0 50 50" aria-hidden="true">${s}</svg>`;
}
function paint(svg, fr) {
  const c = svg.dataset.c, r = svg.dataset.r, cs = svg.children;
  for (let i = 0; i < 25; i++) { const v = fr[i]; cs[i].style.fill = v > 0 ? c : r; cs[i].style.fillOpacity = v > 0 ? v : 1; }
}
const reduce = () => document.body.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const svgOf = el => el?.tagName === 'svg' ? el : el?.querySelector('svg.dm');
export function setFrame(el, i) { const s = svgOf(el); if (s) paint(s, (F[s.dataset.k] || F.none)[i]); }
export function recolor(el, color) { const s = svgOf(el); if (!s) return; s.dataset.c = color; setFrame(s, +(s.dataset.f || 3)); }

// play the motion (`times` cycles, slow enough that the dots fade between frames) and rest on the last frame.
// `ifIdle`: don't restart a motion that is already playing (pointing at it again shouldn't make it stutter).
export function play(el, { ms, times = 1, ifIdle = false } = {}) {
  const s = svgOf(el); if (!s) return Promise.resolve();
  if (ifIdle && s._t) return s._p || Promise.resolve();
  const fr = F[s.dataset.k] || F.none, t = ms || PACE[s.dataset.k] || BASE;
  stop(s);
  if (reduce()) { paint(s, fr[fr.length - 1]); return Promise.resolve(); }
  s._p = new Promise(res => {
    const total = fr.length * times; let i = 0; paint(s, fr[0]); s.dataset.f = 0;
    s._t = setInterval(() => { i++; if (i >= total) { clearInterval(s._t); s._t = 0; paint(s, fr[fr.length - 1]); res(); return; } const k = i % fr.length; paint(s, fr[k]); s.dataset.f = k; }, t);
  });
  return s._p;
}
export const play4 = (el, o = {}) => play(el, { times: 1, ifIdle: true, ...o }); // once, not looped
// keep moving until stopped (checking, listening); `frames` limits which frames loop
export function loop(el, { ms, frames } = {}) {
  const s = svgOf(el); if (!s) return;
  const fr = F[s.dataset.k] || F.none, idx = frames || fr.map((_, i) => i), t = ms || PACE[s.dataset.k] || 140;
  stop(s); if (reduce()) { paint(s, fr[idx[idx.length - 1]]); return; }
  let i = 0; paint(s, fr[idx[0]]);
  s._t = setInterval(() => { i = (i + 1) % idx.length; paint(s, fr[idx[i]]); }, t);
}
export function stop(el, restFrame) { const s = svgOf(el); if (!s) return; if (s._t) { clearInterval(s._t); s._t = 0; } if (restFrame != null) paint(s, (F[s.dataset.k] || F.none)[restFrame]); }

// the logo button that sits on a post: a dark square with a hairline, the full dotted square inside
export function logoMark(size = 30, frame = 0) { return `<span class="sg-logo" style="--s:${size}px">${dots('logo', Math.round(size * 0.56), '#FFFFFF', { frame })}</span>`; }
