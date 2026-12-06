// The pod language: circles and capsules joined by soft necks (metaballs), drawn as SVG.
// Every pod has a thin outline that sits a little away from it, like the Figma frames.
export const C = { pod: '#1E1E20', sel: '#2B2B2E', line: '#3A3A3C', text: '#E8EAED', sub: '#8E9196', dim: '#55595F', or: '#FFFFFF',
  lv: { strong: '#FF4D5E', medium: '#FF9F43', faint: '#FFD54F' } };

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ang = (a, b) => Math.atan2(a[1] - b[1], a[0] - b[0]);
const vec = (c, a, r) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
export function metaball(r1, r2, c1, c2, hs = 2.4, v = 0.5) {
  const d = dist(c1, c2);
  if (r1 <= 0.5 || r2 <= 0.5 || d > r1 + r2 * 2.5 || d <= Math.abs(r1 - r2)) return '';
  let u1 = 0, u2 = 0;
  if (d < r1 + r2) { u1 = Math.acos((r1 * r1 + d * d - r2 * r2) / (2 * r1 * d)); u2 = Math.acos((r2 * r2 + d * d - r1 * r1) / (2 * r2 * d)); }
  const ab = ang(c2, c1), ms = Math.acos((r1 - r2) / d);
  const a1 = ab + u1 + (ms - u1) * v, a2 = ab - u1 - (ms - u1) * v, a3 = ab + Math.PI - u2 - (Math.PI - u2 - ms) * v, a4 = ab - Math.PI + u2 + (Math.PI - u2 - ms) * v;
  const p1 = vec(c1, a1, r1), p2 = vec(c1, a2, r1), p3 = vec(c2, a3, r2), p4 = vec(c2, a4, r2);
  const d2 = Math.min(v * hs, dist(p1, p3) / (r1 + r2)) * Math.min(1, (d * 2) / (r1 + r2));
  const h1 = vec(p1, a1 - Math.PI / 2, r1 * d2), h2 = vec(p2, a2 + Math.PI / 2, r1 * d2), h3 = vec(p3, a3 + Math.PI / 2, r2 * d2), h4 = vec(p4, a4 - Math.PI / 2, r2 * d2);
  const f = p => p[0].toFixed(1) + ' ' + p[1].toFixed(1);
  return `M${f(p1)} C${f(h1)} ${f(h3)} ${f(p3)} A${r2.toFixed(1)} ${r2.toFixed(1)} 0 ${d > r1 ? 1 : 0} 0 ${f(p4)} C${f(h4)} ${f(h2)} ${f(p2)} Z`;
}
function shapes(g, pad) {
  const cs = g.circles.map(c => ({ ...c, r: c.r + pad }));
  let s = cs.filter(c => !c.hidden && c.r > 0.5).map(c => `<circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${c.r.toFixed(1)}"/>`).join('');
  for (const [i, j] of g.links || []) { const a = cs[i], b = cs[j]; if (!a || !b) continue; const d = metaball(a.r, b.r, [a.x, a.y], [b.x, b.y], 2.4, g.v ?? 0.5); if (d) s += `<path d="${d}"/>`; }
  for (const r of g.rects || []) if (r.h > 0.5 && r.w > 0.5) s += `<rect x="${(r.x - pad).toFixed(1)}" y="${(r.y - pad).toFixed(1)}" width="${(r.w + 2 * pad).toFixed(1)}" height="${(r.h + 2 * pad).toFixed(1)}" rx="${Math.min(r.rx + pad, (r.h + 2 * pad) / 2).toFixed(1)}"/>`;
  return s;
}
let uid = 0;
// returns SVG markup: outline ring (transparent gap), then the pods themselves
export function pods(g, { fill = C.pod, line = C.line, pad = 9, outline = true } = {}) {
  const id = 'pm' + (++uid);
  const ring = outline ? `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="-2000" y="-2000" width="6000" height="6000"><g fill="#fff">${shapes(g, pad + 1.5)}</g><g fill="#000">${shapes(g, pad)}</g></mask></defs><rect x="-2000" y="-2000" width="6000" height="6000" fill="${line}" mask="url(#${id})"/>` : '';
  return ring + `<g fill="${fill}">${shapes(g, 0)}</g>`;
}

// the mark: six dots in a ring (the logo). Drawn on a 52 grid, like the Figma tiles.
const LOGO = [[26, 8.23], [41.38, 17.12], [41.38, 34.88], [26, 43.77], [10.62, 34.88], [10.62, 17.12]];
const LOGO_DOTS = (r = 4.98) => LOGO.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${r}" style="--d:${(i / 6).toFixed(2)}"/>`).join('');
export function asterisk(size = 16, color = C.or, extra = '') {
  return `<svg class="ast" width="${size}" height="${size}" viewBox="0 0 52 52" fill="${color}" aria-hidden="true" ${extra}>${LOGO_DOTS()}</svg>`;
}
// "checking": the same six dots, breathing one after another
export function asteriskDots(size = 16, color = C.or) {
  return `<svg class="ast-dots" width="${size}" height="${size}" viewBox="0 0 52 52" fill="${color}" aria-hidden="true">${LOGO_DOTS(4.2)}</svg>`;
}

// one mark per question, in the same dots-and-blobs language. Confidence is shown by blur: a strong cue is sharp,
// a medium one is softened, a faint one is blurred and dimmer.
const GLYPH = {
  claim: '<path d="M36.4 14.08C36.4 19.72 30.77 21.88 30.77 26C30.77 30.12 36.4 32.28 36.4 37.92A10.4 10.4 0 0 1 15.6 37.92C15.6 32.28 21.23 30.12 21.23 26C21.23 21.88 15.6 19.72 15.6 14.08A10.4 10.4 0 0 1 36.4 14.08Z"/>',
  media: '<circle cx="26" cy="26" r="16.25" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M26 9.75A16.25 16.25 0 0 1 26 42.25Z"/>',
  tone: '<circle cx="19.5" cy="26" r="13.43"/><ellipse cx="41.6" cy="26" rx="4.33" ry="7.8"/>',
  source: '<circle cx="15.17" cy="21.67" r="9.1" fill-opacity="0.61"/><circle cx="32.5" cy="28.17" r="13"/>',
  spread: '<circle cx="11.92" cy="40.08" r="4.77"/><circle cx="27.08" cy="24.92" r="9.1"/><circle cx="41.17" cy="10.4" r="4.12"/>'
};
GLYPH.account = GLYPH.source;
export const BLUR = { strong: [0, 1], medium: [0, 1], faint: [0, 1] }; // marks stay sharp and full; confidence is in the words and highlights
export function glyph(cat, size = 14, level = 'strong', color = C.or) {
  const [b, o] = BLUR[level] || [0, 1], k = size / 14; // blur scales with the mark, set at 14px
  return `<svg class="glyph" width="${size}" height="${size}" viewBox="0 0 52 52" fill="currentColor" style="color:${color};${b ? `filter:blur(${(b * k).toFixed(2)}px);` : ''}opacity:${o};overflow:visible" aria-hidden="true">${GLYPH[cat] || ''}</svg>`;
}

// the pace of the whole interface: slower, softer motion, nothing springs
export const SLOW = 1;
export const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const spring = ease; // kept for old imports; no overshoot anywhere
export const lerp = (a, b, t) => a + (b - a) * t;
export function tween(ms, fn, curve = ease) {
  ms *= SLOW;
  return new Promise(res => {
    if (document.body.classList.contains('reduce-motion')) { fn(1); return res(); }
    const t0 = performance.now();
    const step = now => { const t = Math.min(1, (now - t0) / ms); fn(curve(t), t); if (t < 1) requestAnimationFrame(step); else res(); };
    requestAnimationFrame(step);
  });
}
const ARROW = { ne: 'M9 15L15 9M10.2 9H15V13.8', right: 'M7.6 12H16.4M12.8 8.4L16.4 12L12.8 15.6', left: 'M16.4 12H7.6M11.2 8.4L7.6 12L11.2 15.6' };
const bare = (d, s, w) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ringed = (d, s) => { const S = Math.max(18, Math.round(s * 1.7)); return `<svg class="arc" width="${S}" height="${S}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.2" fill="none" stroke="currentColor" stroke-width="${(1.2 * 24 / S).toFixed(2)}" opacity=".55"/><path d="${d}" stroke="currentColor" stroke-width="${(1.7 * 24 / S).toFixed(2)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`; };
export const icon = {
  ne: s => ringed(ARROW.ne, s), right: s => ringed(ARROW.right, s), left: s => ringed(ARROW.left, s),
  neBare: s => bare('M6.4 17.6L17.6 6.4M8.4 6.4H17.6V15.6', s, 2.6), leftBare: s => bare('M20 12H4M10 6L4 12L10 18', s, 2.6), rightBare: s => bare('M4 12H20M14 6L20 12L14 18', s, 2.6),
  down: s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  x: s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`,
  plus: s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  minus: s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`,
  search: s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.8" fill="none"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  home: s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/></svg>`
};
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
