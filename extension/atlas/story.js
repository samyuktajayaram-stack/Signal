// Signal's Atlas, served by the helper (http://localhost:5190/atlas). Every post that got an X Community Note in
// Signal's library, placed by what it says and shows, with narratives as rings of dots; a post from the extension
// is placed among them. (The same code as the study build's story.js.) Both in the v20 language: dark ground, the dot matrix, Geist, quiet cards.
import { S, log, byId } from './state.js';
import { pods, asterisk, icon, esc, C, tween, lerp } from './pods.js';
import { postEl } from './post.js';
import { dots, logoMark, play4 } from './dots.js';

const ov = document.getElementById('sg-overlay');
const pts = () => S.data.points; // [id, x, y, story, region, feed, thumb]
const NE = s => `<svg class="arc" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M9.2 14.8L14.8 9.2M10.3 9.2H14.8V13.7" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const RIGHT = s => `<svg class="arc" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8 12h8M13 8.8 16.2 12 13 15.2" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BACK = s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// ---------------------------------------------------------------- the old pod-style mini map (kept for the Reels page)
const CLIP = '<defs><clipPath id="sgc" clipPathUnits="objectBoundingBox"><circle cx=".5" cy=".5" r=".5"/></clipPath></defs>';
const photo = (x, y, r, src, op = 1) => src ? `<image href="${src}" x="${(x - r).toFixed(1)}" y="${(y - r).toFixed(1)}" width="${2 * r}" height="${2 * r}" preserveAspectRatio="xMidYMid slice" clip-path="url(#sgc)" opacity="${op}"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(1.6, r * 0.3)}" fill="#fff" fill-opacity="${op}"/>`;
export function miniMap(st, postId, w, h, labels = false) {
  const P = pts(); const [cx, cy] = st.centre || [0, 0];
  const mem = P.filter(p => p[3] === st.id);
  const m = Math.max(0.05, ...mem.map(p => Math.hypot(p[1] - cx, p[2] - cy)));
  const R = Math.max(m * (labels ? 3.2 : 2.6), 0.22), s = (Math.min(w, h * 1.6) / 2) / R;
  const X = x => w / 2 + (x - cx) * s, Y = y => h / 2 + (y - cy) * s;
  let bg = ''; for (const p of P) { if (p[3] === st.id) continue; const x = X(p[1]), y = Y(p[2]); if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue; bg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.2"/>`; }
  const r = labels ? 10 : 7;
  let Cc = mem.map(p => [X(p[1]) - w / 2, Y(p[2]) - h / 2]); let dmin = 1e9;
  for (let i = 0; i < Cc.length; i++) for (let j = i + 1; j < Cc.length; j++) dmin = Math.min(dmin, Math.hypot(Cc[i][0] - Cc[j][0], Cc[i][1] - Cc[j][1]));
  const f = Cc.length > 1 ? Math.max(1, (2.5 * r) / Math.max(1, dmin)) : 1; Cc = Cc.map(([x, y]) => [w / 2 + x * f, h / 2 + y * f]);
  const circles = Cc.map(([x, y]) => ({ x, y, r })); const links = [];
  for (let i = 0; i < circles.length; i++) for (let j = i + 1; j < circles.length; j++) if (Math.hypot(circles[i].x - circles[j].x, circles[i].y - circles[j].y) < r * 3.4) links.push([i, j]);
  let ph = '', meMark = '';
  mem.forEach((p, i) => { const [x, y] = Cc[i]; if (p[0] === postId) meMark = `<circle cx="${x}" cy="${y}" r="${r + 3}" fill="none" stroke="#E8EAED" stroke-width="1.6"/>${photo(x, y, r, p[6])}<g transform="translate(${x + r - 3} ${y - r - 5})"><circle cx="5" cy="5" r="6.5" fill="#1E1E20"/><g transform="translate(-0.5 -0.5)">${asterisk(11)}</g></g>`; else ph += photo(x, y, r, p[6], 0.95); });
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${CLIP}<g fill="#fff" fill-opacity=".22">${bg}</g>${pods({ circles, links }, { fill: '#2B2B2E', line: '#6A6E75', pad: 4 })}${ph}${meMark}</svg>`;
}

// ---------------------------------------------------------------- a small Atlas: dots, a ring of dots round the narrative
export function miniAtlas(memberIds, postId, w, h) {
  const P = pts(), set = new Set(memberIds), mem = P.filter(p => set.has(p[0])); if (!mem.length) return '';
  const cx = mem.reduce((a, p) => a + p[1], 0) / mem.length, cy = mem.reduce((a, p) => a + p[2], 0) / mem.length;
  const m = Math.max(0.04, ...mem.map(p => Math.hypot(p[1] - cx, p[2] - cy))), s = (Math.min(w, h) * 0.3) / m;
  const X = x => w / 2 + (x - cx) * s, Y = y => h / 2 + (y - cy) * s;
  let o = '';
  for (const p of P) { if (set.has(p[0])) continue; const x = X(p[1]), y = Y(p[2]); if (x < 2 || y < 2 || x > w - 2 || y > h - 2) continue; o += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.6" fill="#4A4A4A"/>`; }
  const R = m * s + 14, k = Math.max(20, Math.round(R * 2 * Math.PI / 8));
  for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2; o += `<circle cx="${(w / 2 + Math.cos(a) * R).toFixed(1)}" cy="${(h / 2 + Math.sin(a) * R).toFixed(1)}" r="1.3" fill="#EDEDED"/>`; }
  for (const p of mem) { const x = X(p[1]), y = Y(p[2]), me = p[0] === postId; o += me ? `<circle cx="${x}" cy="${y}" r="7" fill="none" stroke="#fff" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="3.5" fill="#fff"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="#C9C9C9"/>`; }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${o}</svg>`;
}
const dotChart = (perDay, rows = 5) => { const max = Math.max(...perDay, 1); return perDay.map(n => { const k = n ? Math.max(1, Math.round(n / max * rows)) : 0; let col = ''; for (let r = rows - 1; r >= 0; r--) col += `<i class="${r < k ? 'on' : ''}"></i>`; return `<span>${col}</span>`; }).join(''); };

let hideT = 0;
function show(html) { clearTimeout(hideT); ov.innerHTML = html; ov.hidden = false; requestAnimationFrame(() => ov.classList.add('in')); }
function hide() { if (ov._resize) { removeEventListener('resize', ov._resize); ov._resize = null; } ov.classList.remove('in'); clearTimeout(hideT); hideT = setTimeout(() => { ov.hidden = true; ov.innerHTML = ''; }, 250); removeEventListener('keydown', ov._keys); }

// ---------------------------------------------------------------- the narrative scroll
export function openStory(st, startId) {
  const t0 = performance.now();
  const items = st.members.map(m => (m.feed ? byId(m.id) : m)).filter(Boolean);
  let idx = Math.max(0, items.findIndex(x => x.id === startId));
  show(`<div class="ss v20"><button class="ov-back"><i>${BACK(18)}</i><span>Back to the Atlas</span></button>
    <div class="ss-prog" aria-hidden="true">${items.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div>
    <div class="ss-col">${items.map((p, i) => `<div class="ss-item" data-i="${i}"><div class="ss-card"></div></div>`).join('')}</div>
    <aside class="ss-side"><div class="ss-k">${st.region ? 'Narrative' : 'Emerging narrative'}</div><h2>“${esc(st.name)}”</h2>${st.tagline ? `<p class="tag">${esc(st.tagline)}</p>` : ''}<small>${st.size} posts · ${esc(st.first)} to ${esc(st.last)}</small>
      <button class="ss-atlas" aria-label="View Atlas"><span class="mm"></span></button>
      <div class="pc-box"><div class="pc-bk">Posts per day</div><div class="pc-chart">${dotChart(st.perDay)}</div><div class="pc-ax"><span>${esc(st.first)}</span><span>${esc(st.last)}</span></div></div>
      <div class="ss-pos"></div>
      <button class="ss-map">View Atlas ${NE(20)}</button></aside>
    <div class="ss-hint">Scroll for the next post</div></div>`);
  ov.querySelector('.ov-back').onclick = () => { log('story_close', { layer: 'story', value: st.id, ms: Math.round(performance.now() - t0) }); hide(); };
  const toMap = () => { log('map_open', { layer: 'map', value: st.id, post: items[idx]?.id || startId, from: 'story' }); hide(); setTimeout(() => openMap(st.region ? null : st, items[idx]?.id || startId, st.region ? { kind: 'region', id: st.id } : null), 300); };
  ov.querySelector('.ss-map').onclick = toMap; ov.querySelector('.ss-atlas').onclick = toMap;
  const col = ov.querySelector('.ss-col');
  items.forEach((p, i) => {
    const card = ov.querySelectorAll('.ss-card')[i];
    const el = postEl({ ...p, metrics: null }, { compact: true }); card.appendChild(el);
    if (p.signal?.flag) el.querySelector('.slot').innerHTML = `<span class="sg-mark in solid" style="pointer-events:none">${logoMark(28, 4)}</span>`;
  });
  const ids = st.members.map(m => m.id);
  let draw = () => {
    ov.querySelectorAll('.ss-prog i').forEach((d, i) => { d.className = i === idx ? 'cur' : i < idx ? 'past' : ''; });
    ov.querySelector('.ss-atlas .mm').innerHTML = miniAtlas(ids, items[idx].id, 340, 150);
    ov.querySelector('.ss-pos').innerHTML = `${dots('narrative', 14, '#FFFFFF', { frame: 3 })}<span>Post ${idx + 1} of ${items.length}${items[idx].date ? ' · ' + esc(items[idx].date) : ''}${items[idx].signal ? ' · from your browsing' : ''}</span>`;
    play4(ov.querySelector('.ss-pos'));
    ov.querySelectorAll('.ss-item').forEach((x, i) => x.classList.toggle('cur', i === idx));
  };
  // the post card, the side card and the column of dots share one top line, centred as a group on the screen
  const side = ov.querySelector('.ss-side'), prog = ov.querySelector('.ss-prog');
  const layout = () => {
    const vh = col.clientHeight, sh = side.offsetHeight;
    ov.querySelectorAll('.ss-item').forEach(it => { const h = it.querySelector('.ss-card').offsetHeight; it.style.paddingTop = Math.max(40, (vh - Math.max(h, sh)) / 2) + 'px'; });
    const it = ov.querySelectorAll('.ss-item')[idx], h = it.querySelector('.ss-card').offsetHeight, top = Math.max(40, (vh - Math.max(h, sh)) / 2);
    side.style.top = top + 'px'; prog.style.top = (top + h / 2) + 'px';
  };
  const _draw = draw; draw = () => { _draw(); layout(); };
  draw();
  ov._resize = () => { layout(); col.scrollTop = ov.querySelectorAll('.ss-item')[idx].offsetTop; }; addEventListener('resize', ov._resize);
  ov.querySelectorAll('.ss-card img').forEach(im => im.complete || im.addEventListener('load', layout, { once: true }));
  const target = ov.querySelectorAll('.ss-item')[idx]; col.scrollTop = target.offsetTop;
  let tm; col.addEventListener('scroll', () => { clearTimeout(tm); tm = setTimeout(() => {
    let best = 0, bd = 1e9;
    ov.querySelectorAll('.ss-item').forEach((x, i) => { const d = Math.abs(x.offsetTop - col.scrollTop); if (d < bd) { bd = d; best = i; } });
    if (best !== idx) { idx = best; draw(); log('story_view', { layer: 'story', value: st.id, post: items[idx].id }); }
  }, 80); });
  ov.querySelectorAll('.ss-prog i').forEach((d, i) => d.onclick = () => { const it = ov.querySelectorAll('.ss-item')[i]; col.scrollTo({ top: it.offsetTop, behavior: 'smooth' }); });
  ov._keys = e => { if (e.key === 'Escape') ov.querySelector('.ov-back').click(); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = Math.max(0, Math.min(items.length - 1, idx + (e.key === 'ArrowDown' ? 1 : -1))); const it = ov.querySelectorAll('.ss-item')[n]; col.scrollTo({ top: it.offsetTop, behavior: 'smooth' }); } };
  addEventListener('keydown', ov._keys);
}

// ---------------------------------------------------------------- the Atlas
// Every noted post is a dot, placed by what it says and shows (CLIP + MiniLM), so posts alike sit together.
// Narratives are rings of dots: the emerging ones (spreading fast) and the wider ones the posts fall into. Choosing a
// ring dims the rest, its posts show as pictures, and a small card says it in a sentence.
let MAP = null;
export const mapData = async () => MAP || (MAP = window.SIGNAL_MAP || await fetch('map.json').then(r => r.json()).catch(() => ({ regions: [], text: {}, when: {} })));
const IMG = new Map();
const img = src => { if (!src) return null; let im = IMG.get(src); if (!im) { im = new Image(); im.decoding = 'async'; im.src = src; IMG.set(src, im); im.onload = () => window.__spDirty?.(); } return im.complete && im.naturalWidth ? im : null; };
const LOGO25 = [...Array(25)].map((_, i) => [i % 5, Math.floor(i / 5)]);

// a wider narrative, shaped like an emerging one so the scroll can show it
export function regionStory(r, M) {
  const P = pts().filter(p => p[4] === r.id);
  const t = P.map(p => Date.parse(M.when[p[0]] || '')).filter(x => !isNaN(x)); const t0 = Math.min(...t), t1 = Math.max(...t);
  const perDay = new Array(14).fill(0); for (const x of t) perDay[Math.min(13, Math.floor((x - t0) / Math.max(1, t1 - t0) * 14))]++;
  const members = P.sort((a, b) => (Date.parse(M.when[a[0]] || 0) || 0) - (Date.parse(M.when[b[0]] || 0) || 0)).map(p => byId(p[0]) ? { id: p[0], feed: true } : { id: p[0], feed: false, name: 'Noted post', handle: '', date: M.when[p[0]] || '', text: M.text[p[0]] || '', images: p[6] ? [p[6].replace(/^\//, '')] : [] });
  return { id: r.id, region: true, name: r.label, tagline: r.line, size: P.length, first: r.first, last: r.last, perDay, members, feed: members.filter(m => m.feed).map(m => m.id) };
}

export async function openMap(st, postId, start = null) {
  const t0 = performance.now(); const M = await mapData();
  const P = pts(), byP = new Map(P.map(p => [p[0], p])), N = S.data.stories;
  const R = (M.regions || []).filter(r => r.label);
  // every ring on the Atlas: emerging narratives first, then the wider ones
  const groups = [...N.map(n => ({ kind: 'story', id: n.id, name: n.name, size: n.size, line: n.tagline, ids: P.filter(p => p[3] === n.id).map(p => p[0]) })),
    ...R.map(r => ({ kind: 'region', id: r.id, name: r.label, size: r.size, line: r.line, ids: P.filter(p => p[4] === r.id).map(p => p[0]), r }))].filter(g => g.ids.length);
  const phone = innerWidth < 700;
  let focus = null, q = '', hoverId = null, hoverLab = null, picked = null;
  show(`<div class="sp v20">
    <canvas class="sp-cv" aria-label="Atlas: narratives in posts that got Community Notes. Each ring is a narrative. Drag to move, scroll to zoom, click a ring's name or a post."></canvas>
    <header class="sp-top"><button class="sp-back" aria-label="Back">${BACK(18)}</button><div class="sp-t"><span class="k">Atlas</span><b>Narratives in posts that got Community Notes</b><small>Each ring is a narrative: posts that say or show the same thing.</small></div>
      <button class="sp-help" aria-label="How the Atlas works">?</button><label class="sp-search">${icon.search(15)}<input type="search" placeholder="Search the Atlas" aria-label="Search the Atlas"></label></header>
    <div class="sp-guide" hidden></div>
    <div class="sp-zoom"><button data-z="1.4" aria-label="Zoom in">${icon.plus(16)}</button><button data-z="0.7" aria-label="Zoom out">${icon.minus(16)}</button><button data-home aria-label="See everything">${icon.home(16)}</button></div>
    <div class="sp-tip" hidden></div>
    <div class="sp-card" hidden></div></div>`);
  const root = ov.querySelector('.sp'), cv = root.querySelector('.sp-cv'), g = cv.getContext('2d'), tip = root.querySelector('.sp-tip'), card = root.querySelector('.sp-card');
  root.classList.toggle('phone', phone);
  const close = () => { log('map_close', { layer: 'map', ms: Math.round(performance.now() - t0) }); window.__spDirty = null; removeEventListener('resize', fit); hide(); };
  root.querySelector('.sp-back').onclick = close;

  const xs = P.map(p => p[1]), ys = P.map(p => p[2]);
  const B = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  let W = 0, H = 0, dpr = 1, base = 1; const cam = { x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, z: 1 };
  const TOP = phone ? 130 : 104;
  const SX = x => W / 2 + (x - cam.x) * base * cam.z, SY = y => TOP + (H - TOP) / 2 + (y - cam.y) * base * cam.z;
  const fit = () => { dpr = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
    base = Math.min((W - 120) / (B.x1 - B.x0), (H - TOP - 120) / (B.y1 - B.y0)); dirty(); };
  let raf = 0; const dirty = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); }; window.__spDirty = dirty;
  const fly = (to, ms = 800) => { const a = { ...cam }; tween(ms, t => { cam.x = lerp(a.x, to.x, t); cam.y = lerp(a.y, to.y, t); cam.z = Math.exp(lerp(Math.log(a.z), Math.log(to.z), t)); dirty(); }); };
  const zoomTo = ids => { const m = ids.map(id => byP.get(id)).filter(Boolean); if (!m.length) return;
    const x0 = Math.min(...m.map(p => p[1])), x1 = Math.max(...m.map(p => p[1])), y0 = Math.min(...m.map(p => p[2])), y1 = Math.max(...m.map(p => p[2]));
    const z = Math.max(1, Math.min(4.5, Math.min((W - 300) / ((x1 - x0 || 0.05) * base), (H - TOP - 320) / ((y1 - y0 || 0.05) * base))));
    fly({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z }); };
  const gOf = f => f && groups.find(x => x.kind === f.kind && x.id === f.id);
  const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const FONT = '400 10.5px "Geist Mono", ui-monospace, Menlo, monospace';
  let labels = [], tiles = [];

  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const fg = gOf(focus), lit = fg ? new Set(fg.ids) : null;
    const found = q ? new Set(P.filter(p => (M.text[p[0]] || '').toLowerCase().includes(q)).map(p => p[0])) : null;
    const T = Math.max(14, Math.min(56, 16 * Math.pow(cam.z, 0.75)));
    tiles = [];
    // posts: dots; the chosen narrative's posts as pictures
    for (const p of P) {
      const x = SX(p[1]), y = SY(p[2]); if (x < -T || y < -T || x > W + T || y > H + T) continue;
      const on = (!lit || lit.has(p[0])) && (!found || found.has(p[0])), me = p[0] === postId, hov = p[0] === hoverId;
      const pic = (lit && lit.has(p[0])) || hov || me || p[0] === picked;
      if (pic) {
        const s = me ? T * 1.3 : T, im = img(p[6]);
        g.globalAlpha = 1;
        if (im) { g.save(); rr(x - s / 2, y - s / 2, s, s, Math.min(8, s * 0.2)); g.clip(); const k = Math.max(s / im.naturalWidth, s / im.naturalHeight); g.drawImage(im, x - im.naturalWidth * k / 2, y - im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k); g.restore(); }
        else { g.fillStyle = '#262626'; rr(x - s / 2, y - s / 2, s, s, 6); g.fill(); }
        if (hov || p[0] === picked) { g.strokeStyle = '#fff'; g.lineWidth = p[0] === picked ? 2 : 1.5; rr(x - s / 2 - 3, y - s / 2 - 3, s + 6, s + 6, 9); g.stroke(); }
        tiles.push({ id: p[0], x, y, s, on: true });
      } else {
        g.globalAlpha = on ? (lit ? 0.35 : 1) : 0.15; g.fillStyle = found && found.has(p[0]) ? '#EDEDED' : '#5A5A5A';
        g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill();
        tiles.push({ id: p[0], x, y, s: 8, on });
      }
    }
    g.globalAlpha = 1;
    // this post: a white ring and the dotted-square logo
    const me = byP.get(postId);
    if (me) { const x = SX(me[1]), y = SY(me[2]), s = T * 1.3; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, s * 0.72 + 5, 0, 7); g.stroke();
      const bx = x + s * 0.72 + 6, by = y - s * 0.72 - 6; g.fillStyle = '#1F1F1F'; rr(bx - 10, by - 10, 20, 20, 6); g.fill(); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#fff'; for (const [c, r] of LOGO25) { g.beginPath(); g.arc(bx - 6 + c * 3, by - 6 + r * 3, 0.95, 0, 7); g.fill(); } }
    // rings of dots
    labels = [];
    for (const n of groups) {
      const m = n.ids.map(id => byP.get(id)).filter(Boolean); const cx = m.reduce((a, p) => a + SX(p[1]), 0) / m.length, cy = m.reduce((a, p) => a + SY(p[2]), 0) / m.length;
      const d = m.map(p => Math.hypot(SX(p[1]) - cx, SY(p[2]) - cy)).sort((a, b) => a - b);
      const rad = Math.max(22, (n.kind === 'story' ? d[d.length - 1] : d[Math.floor(d.length * 0.7)] || 0) + (n.kind === 'story' ? T * 0.8 + 8 : 10));
      const chosen = fg === n, quiet = fg && !chosen, hov = hoverLab === n.id;
      const a0 = n.kind === 'story' ? 0.9 : 0.4;
      g.globalAlpha = chosen ? 1 : quiet ? (hov ? 0.5 : 0.12) : hov ? 1 : a0; g.fillStyle = '#EDEDED';
      const k = Math.max(16, Math.round(rad * 2 * Math.PI / (n.kind === 'story' ? 8 : 11))); for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2; g.beginPath(); g.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, chosen ? 1.7 : n.kind === 'story' ? 1.4 : 1.1, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      n._lab = { x: cx, y: cy + rad + 16, chosen, quiet };
    }
    // names, the chosen ring first, then the rest wherever they fit
    const placed = [];
    const pill = (n, strong) => {
      const L = n._lab; if (!L) return; const txt = n.name.toUpperCase(), cnt = String(n.size);
      g.font = FONT; if ('letterSpacing' in g) g.letterSpacing = '0.8px'; const tw = g.measureText(txt).width; if ('letterSpacing' in g) g.letterSpacing = '0px'; const cw = g.measureText(cnt).width;
      const w = tw + cw + 32, h = 24, b = { x: Math.max(12, Math.min(W - w - 12, L.x - w / 2)), y: Math.max(TOP + 8, Math.min(H - 36, L.y - h / 2)), w, h };
      if (!strong && placed.some(o => b.x < o.x + o.w + 8 && b.x + b.w + 8 > o.x && b.y < o.y + o.h + 6 && b.y + b.h + 6 > o.y)) return;
      placed.push(b); labels.push({ ...b, id: n.id, kind: n.kind });
      g.globalAlpha = L.quiet && hoverLab !== n.id ? 0.3 : n.kind === 'region' && !L.chosen && hoverLab !== n.id ? 0.7 : 1;
      g.fillStyle = L.chosen ? '#EDEDED' : '#161616'; rr(b.x, b.y, w, h, 12); g.fill(); if (!L.chosen) { g.strokeStyle = hoverLab === n.id ? '#5A5A5A' : '#2E2E2E'; g.lineWidth = 1; g.stroke(); }
      const y = b.y + h / 2 + 0.5; g.textBaseline = 'middle';
      g.fillStyle = L.chosen ? '#0B0B0B' : '#D8D8D8'; g.font = FONT; if ('letterSpacing' in g) g.letterSpacing = '0.8px'; g.fillText(txt, b.x + 12, y); if ('letterSpacing' in g) g.letterSpacing = '0px';
      g.fillStyle = L.chosen ? '#5C5C5C' : '#6E6E6E'; g.fillText(cnt, b.x + 20 + tw, y);
      g.globalAlpha = 1;
    };
    const ch = groups.find(n => n._lab?.chosen); if (ch) pill(ch, true);
    for (const n of groups.filter(n => n.kind === 'story' && n !== ch)) pill(n, false);
    for (const n of groups.filter(n => n.kind === 'region' && n !== ch).sort((a, b) => b.size - a.size)) pill(n, false);
  }

  // ---- the small card: a narrative in a sentence and a few of its pictures (or one post)
  const thumbs = ids => `<div class="sp-th">${ids.slice(0, 5).map(id => { const p = byP.get(id); return `<button data-post="${id}" style="${p?.[6] ? `background-image:url(${p[6]})` : ''}" aria-label="${esc((M.text[id] || 'Post').slice(0, 60))}"></button>`; }).join('')}${ids.length > 5 ? `<span class="more">+${ids.length - 5}</span>` : ''}</div>`;
  function choose(f) {
    focus = f; hoverLab = null; tip.hidden = true; picked = null;
    if (!f) { card.hidden = true; dirty(); return; }
    if (f.kind === 'story' || f.kind === 'region') {
      const n = gOf(f), m = [...n.ids].sort((a, b) => (b === postId) - (a === postId) || !!byP.get(b)?.[6] - !!byP.get(a)?.[6]);
      card.innerHTML = `<span class="k">${f.kind === 'story' ? 'Emerging narrative' : 'Narrative'} · ${n.size} posts</span><b>“${esc(n.name)}”</b>${n.line ? `<p>${esc(n.line)}</p>` : ''}<div class="sp-sel" hidden></div>${thumbs(m)}<button class="go">Swipe through them ${RIGHT(20)}</button>`;
      card.querySelector('.go').onclick = () => { const s = f.kind === 'story' ? N.find(x => x.id === f.id) : regionStory(n.r, M); hide(); setTimeout(() => openStory(s, s.feed?.[0] || s.members[0].id), 220); };
      log('map_story', { layer: 'map', value: f.id, kind: f.kind });
    } else {
      const p = byP.get(f.id);
      card.innerHTML = `<span class="k">${p?.[5] ? 'From your browsing' : 'A noted post'}${M.when[f.id] ? ' · ' + esc(M.when[f.id]) : ''}</span><div class="one">${p?.[6] ? `<span class="ph" style="background-image:url(${p[6]})"></span>` : ''}<p>${esc((M.text[f.id] || '(picture only)').slice(0, 140))}</p></div>`;
      log('map_post', { layer: 'map', value: f.id });
    }
    card.querySelectorAll('[data-post]').forEach(b => b.onclick = () => pick(b.dataset.post));
    card.hidden = false;
    card.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.32,.72,0,1)' });
    dirty();
  }
  // a post inside the ring that's already open: the card stays put, only its line and the outline change
  function pick(id) {
    picked = id; const el = card.querySelector('.sp-sel'); dirty();
    card.querySelectorAll('.sp-th [data-post]').forEach(b => b.classList.toggle('on', b.dataset.post === id));
    if (!el) return;
    el.innerHTML = `<small>${byP.get(id)?.[5] ? 'From your browsing' : 'A noted post'}${M.when[id] ? ' · ' + esc(M.when[id]) : ''}</small><span>${esc((M.text[id] || '(picture only)').slice(0, 140))}</span>`;
    if (el.hidden) { el.hidden = false; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); }
    log('map_pick', { layer: 'map', value: id });
  }
  const home = () => fly({ x: (B.x0 + B.x1) / 2, y: (B.y0 + B.y1) / 2, z: 1 });
  const same = f => f && focus && f.kind === focus.kind && f.id === focus.id;
  const groupOfPost = id => { const p = byP.get(id); if (!p) return null; if (p[3]) return { kind: 'story', id: p[3] }; if (p[4] && groups.some(x => x.kind === 'region' && x.id === p[4])) return { kind: 'region', id: p[4] }; return null; };

  const at = (mx, my) => { const lb = labels.find(b => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h); if (lb) return { lab: lb };
    for (let i = tiles.length - 1; i >= 0; i--) { const t = tiles[i]; if (Math.abs(mx - t.x) <= t.s / 2 + 3 && Math.abs(my - t.y) <= t.s / 2 + 3) return { tile: t }; } return null; };
  const zoomAt = (mx, my, f) => { const z = Math.max(0.7, Math.min(9, cam.z * f)); const wx = cam.x + (mx - W / 2) / (base * cam.z), wy = cam.y + (my - SY(cam.y)) / (base * cam.z);
    cam.z = z; cam.x = wx - (mx - W / 2) / (base * z); cam.y = wy - (my - SY(cam.y)) / (base * z); dirty(); };
  const ptrs = new Map(); let drag = null, pinch = null;
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cam.z }; drag = null; } else drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, moved: 0 }; });
  cv.addEventListener('pointermove', e => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (pinch.z * d / pinch.d) / cam.z); return; }
    if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved = Math.max(drag.moved, Math.hypot(dx, dy)); if (drag.moved > 4) { cam.x = drag.cx - dx / (base * cam.z); cam.y = drag.cy - dy / (base * cam.z); tip.hidden = true; dirty(); cv.style.cursor = 'grabbing'; return; } }
    const hit = at(e.clientX, e.clientY); const nid = hit?.tile?.on ? hit.tile.id : null, nl = hit?.lab?.id || null;
    if (nid !== hoverId || nl !== hoverLab) { hoverId = nid; hoverLab = nl; dirty(); }
    cv.style.cursor = hit ? 'pointer' : 'grab';
    if (nid && e.pointerType === 'mouse') { const p = byP.get(nid); tip.innerHTML = `${p[6] ? `<span class="th" style="background-image:url(${p[6]})"></span>` : ''}<span class="tx">${esc((M.text[nid] || '(picture only)').slice(0, 110))}<small>${p[5] ? 'From your browsing' : 'Noted post'}${M.when[nid] ? ' · ' + esc(M.when[nid]) : ''}</small></span>`;
      tip.hidden = false; tip.style.left = Math.min(e.clientX + 16, W - 300) + 'px'; tip.style.top = Math.min(e.clientY + 16, H - tip.offsetHeight - 12) + 'px'; } else tip.hidden = true;
  });
  const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; cv.style.cursor = 'grab';
    if (drag && drag.moved <= 4) { const hit = at(e.clientX, e.clientY);
      if (hit?.lab) { const f = { kind: hit.lab.kind, id: hit.lab.id }; if (!same(f)) { choose(f); zoomTo(gOf(f).ids); } }
      else if (hit?.tile) { const f = groupOfPost(hit.tile.id); if (same(f)) pick(hit.tile.id); else if (f) { choose(f); zoomTo(gOf(f).ids); pick(hit.tile.id); } else choose({ kind: 'post', id: hit.tile.id }); }
      else if (focus) { choose(null); home(); } } // clicking empty space steps back out to the whole Atlas
    drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { tip.hidden = true; if (hoverId || hoverLab) { hoverId = hoverLab = null; dirty(); } });
  cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0022)); }, { passive: false });
  root.querySelectorAll('[data-z]').forEach(b => b.onclick = () => zoomAt(W / 2, SY(cam.y), +b.dataset.z));
  root.querySelector('[data-home]').onclick = () => { choose(null); home(); };
  let qt; root.querySelector('.sp-search input').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); dirty(); clearTimeout(qt); qt = setTimeout(() => q && log('map_search', { layer: 'map', value: q.length }), 700); });
  ov._keys = e => { if (e.key === 'Escape' && document.activeElement?.type !== 'search') close(); };
  addEventListener('keydown', ov._keys); addEventListener('resize', fit);

  fit();
  const f0 = start || (st ? { kind: 'story', id: st.id } : groupOfPost(postId));
  const arrive = () => { if (f0 && gOf(f0)) { choose(f0); setTimeout(() => zoomTo(gOf(f0).ids), 300); } };

  // ---- a short guide, the first time (and from the ? button): four steps, the camera moves with each one
  const guide = root.querySelector('.sp-guide');
  const me = byP.get(postId), g0 = groupOfPost(postId);
  const STEPS = [
    me && { t: 'This is the post you were reading', b: 'Every dot is a post Signal noted. Posts that say or show similar things sit close together.', go: () => { choose(null); fly({ x: me[1], y: me[2], z: 3.2 }); } },
    g0 && { t: g0.kind === 'story' ? 'It’s part of an emerging narrative' : 'It’s part of a narrative', b: 'A ring holds posts telling the same story. Its posts show as pictures; the rest step back.', go: () => { choose(g0); zoomTo(gOf(g0).ids); } },
    { t: 'Every ring is a narrative', b: 'Brighter rings are emerging fast. Fainter ones are the wider topics posts fall into.', go: () => { choose(null); home(); } },
    { t: 'Look inside any ring', b: 'Click a ring’s name or a post to open it. Click empty space to step back out to everything.', go: () => {} }
  ].filter(Boolean);
  let step = -1;
  const showStep = i => {
    step = i; const s0 = STEPS[i]; s0.go();
    guide.innerHTML = `<div class="gd-dots">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : k < i ? 'past' : ''}"></i>`).join('')}</div><b>${esc(s0.t)}</b><p>${esc(s0.b)}</p>
      <div class="gd-b"><button class="gd-skip">${i === STEPS.length - 1 ? 'Back to the start' : 'Skip'}</button><button class="gd-next">${i === STEPS.length - 1 ? 'Done' : 'Next'}</button></div>`;
    guide.hidden = false;
    guide.querySelector('.gd-next').onclick = () => (i < STEPS.length - 1 ? showStep(i + 1) : endGuide('done'));
    guide.querySelector('.gd-skip').onclick = () => endGuide(i === STEPS.length - 1 ? 'done' : 'skip');
    log('map_guide', { layer: 'map', value: i });
  };
  const endGuide = how => { guide.hidden = true; step = -1; try { localStorage.setItem('sg-atlas-guide', '1'); } catch {} log('map_guide_end', { layer: 'map', value: how }); arrive(); };
  root.querySelector('.sp-help').onclick = () => showStep(0);
  let seen = false; try { seen = !!localStorage.getItem('sg-atlas-guide'); } catch {}
  if (seen) arrive(); else setTimeout(() => showStep(0), 350);
}
