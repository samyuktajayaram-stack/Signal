// Signal · the embedding space. Places every post (your feed, plus the noted-posts library) in 3D by what it
// says and what its image looks like, the way the TensorFlow Embedding Projector does:
//   1. one vector per post: sentence embedding (MiniLM, 384) joined with image embedding (CLIP, 512)
//   2. PCA down to 50 numbers (fast, keeps most of the structure)
//   3. exact nearest neighbours there, re-ranked by cosine similarity in the original space
//   4. UMAP to 3D, seeded so the same posts land in the same places
// Runs in small slices so the extension stays responsive while it works.
import { UMAP } from '../vendor/umap.min.js';

const yieldNow = () => new Promise(r => setTimeout(r, 0));
const norm = v => { let n = 0; for (let i = 0; i < v.length; i++) n += v[i] * v[i]; n = Math.sqrt(n) || 1; for (let i = 0; i < v.length; i++) v[i] /= n; return v; };
function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// one vector per post. Text and image halves are each unit length, so a post with both counts both equally;
// a post with only one half still sits near posts that match on that half.
export function featureOf(p, dims = { t: 384, i: 512 }) {
  const tv = p.tv && p.tv.length ? p.tv : null;
  const ivs = Array.isArray(p.iv) ? (typeof p.iv[0] === 'number' ? [p.iv] : p.iv.filter(Boolean)) : [];
  if (!tv && !ivs.length) return null;
  const v = new Float32Array(dims.t + dims.i);
  if (tv) for (let k = 0; k < dims.t && k < tv.length; k++) v[k] = tv[k];
  if (ivs.length) { const m = new Float32Array(dims.i); for (const x of ivs) for (let k = 0; k < dims.i; k++) m[k] += x[k] || 0; norm(m); for (let k = 0; k < dims.i; k++) v[dims.t + k] = m[k]; }
  return norm(v);
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

// PCA by subspace iteration (no big matrices: n×d data, k components)
async function pca(X, k) {
  const n = X.length, d = X[0].length; k = Math.min(k, d, n - 1);
  const mean = new Float32Array(d); for (const x of X) for (let j = 0; j < d; j++) mean[j] += x[j] / n;
  const C = X.map(x => { const y = new Float32Array(d); for (let j = 0; j < d; j++) y[j] = x[j] - mean[j]; return y; });
  const rnd = mulberry(7);
  let Q = Array.from({ length: k }, () => Float32Array.from({ length: d }, () => rnd() - 0.5));
  const orth = Q => { for (let a = 0; a < Q.length; a++) { for (let b = 0; b < a; b++) { const s = dot(Q[a], Q[b]); for (let j = 0; j < d; j++) Q[a][j] -= s * Q[b][j]; } norm(Q[a]); } return Q; };
  orth(Q);
  for (let it = 0; it < 5; it++) {
    const Z = C.map(x => Float32Array.from(Q, q => dot(x, q)));             // n×k
    const N = Array.from({ length: k }, () => new Float32Array(d));          // Cᵀ Z
    for (let i = 0; i < n; i++) { const x = C[i], z = Z[i]; for (let a = 0; a < k; a++) { const w = z[a]; if (w) { const r = N[a]; for (let j = 0; j < d; j++) r[j] += w * x[j]; } } }
    Q = orth(N); await yieldNow();
  }
  return C.map(x => Float32Array.from(Q, q => dot(x, q)));
}

// nearest neighbours: candidates from the reduced space, final order from cosine in the full space
async function neighbours(Y, F, kUmap, kShow) {
  const n = Y.length, Yn = Y.map(y => norm(Float32Array.from(y)));
  const cand = Math.min(n - 1, Math.max(kUmap, kShow) * 3);
  const idx = [], dist = [], show = [];
  for (let i = 0; i < n; i++) {
    const s = new Float32Array(n); for (let j = 0; j < n; j++) s[j] = j === i ? -9 : dot(Yn[i], Yn[j]);
    const top = Array.from(s.keys()).sort((a, b) => s[b] - s[a]).slice(0, cand).map(j => [j, dot(F[i], F[j])]).sort((a, b) => b[1] - a[1]);
    idx.push([i, ...top.slice(0, kUmap - 1).map(t => t[0])]); dist.push([0, ...top.slice(0, kUmap - 1).map(t => Math.max(0, 1 - t[1]))]);
    show.push(top.slice(0, kShow));
    if (i % 150 === 149) await yieldNow();
  }
  return { idx, dist, show };
}

function scale(E) {
  const d = E[0].length, c = new Array(d).fill(0);
  for (const e of E) for (let j = 0; j < d; j++) c[j] += e[j] / E.length;
  let r = 0; for (const e of E) { let s = 0; for (let j = 0; j < d; j++) s += (e[j] - c[j]) ** 2; r = Math.max(r, Math.sqrt(s)); }
  // a robust radius (95th percentile) so a few far points don't shrink everything
  const rs = E.map(e => Math.sqrt(e.reduce((s, x, j) => s + (x - c[j]) ** 2, 0))).sort((a, b) => a - b);
  const R = rs[Math.floor(rs.length * 0.95)] || r || 1;
  return E.map(e => { const o = e.map((x, j) => +((x - c[j]) / R).toFixed(4)); while (o.length < 3) o.push(0); return o; });
}

// items: [{ id, tv, iv }] → { pos: {id: [x,y,z]}, near: {id: [[id, similarity], ...]} }
// Posts with only text, or only an image, would otherwise form islands of their own (half their vector is empty).
// Each missing half is filled with the average of that half among the posts closest on the half it does have.
function halves(p, dims = { t: 384, i: 512 }) {
  const t = p.tv && p.tv.length ? norm(Float32Array.from(p.tv)) : null;
  const ivs = Array.isArray(p.iv) ? (typeof p.iv[0] === 'number' ? [p.iv] : p.iv.filter(Boolean)) : [];
  let i = null; if (ivs.length) { i = new Float32Array(dims.i); for (const x of ivs) for (let k = 0; k < dims.i; k++) i[k] += x[k] || 0; norm(i); }
  return { t, i };
}
async function impute(H, k = 8) {
  const both = H.filter(h => h.t && h.i);
  if (both.length < k) return;
  for (let n = 0; n < H.length; n++) {
    const h = H[n]; if (h.t && h.i) continue;
    const have = h.t ? 't' : 'i', need = h.t ? 'i' : 't';
    const top = both.map(b => [b, dot(h[have], b[have])]).sort((a, b) => b[1] - a[1]).slice(0, k);
    const m = new Float32Array(top[0][0][need].length); for (const [b, sim] of top) { const w = Math.max(0.01, sim); for (let j = 0; j < m.length; j++) m[j] += b[need][j] * w; }
    h[need] = norm(m); h.imputed = need;
    if (n % 200 === 199) await yieldNow();
  }
}

export async function buildSpace(items, { onProgress = () => {}, kShow = 10 } = {}) {
  const H = []; for (const p of items) { const h = halves(p); if (h.t || h.i) H.push({ id: p.id, ...h }); }
  await impute(H);
  const rows = H.map(h => { const v = new Float32Array(896); if (h.t) v.set(h.t, 0); if (h.i) v.set(h.i, 384); return { id: h.id, f: norm(v) }; });
  const n = rows.length;
  if (n < 4) return { pos: {}, near: {}, n };
  const F = rows.map(r => r.f);
  onProgress({ stage: 'reduce', n });
  const Y = n > 60 ? await pca(F, 50) : F;
  onProgress({ stage: 'neighbours', n });
  const kUmap = Math.min(15, n - 1);
  const nb = await neighbours(Y, F, kUmap, kShow);
  let E;
  if (n > kUmap + 2 && n >= 20) {
    const umap = new UMAP({ nComponents: 3, nNeighbors: kUmap, minDist: 0.12, spread: 1.0, random: mulberry(42) });
    umap.setPrecomputedKNN(nb.idx, nb.dist);
    const epochs = umap.initializeFit(Y.map(y => Array.from(y)));
    const total = Math.min(epochs, 350);
    for (let e = 0; e < total; e++) { umap.step(); if (e % 20 === 19) { onProgress({ stage: 'layout', epoch: e + 1, of: total, n }); await yieldNow(); } }
    E = umap.getEmbedding();
  } else {
    E = (await pca(F, 3)).map(y => Array.from(y));
  }
  const S = scale(E);
  const pos = {}, near = {};
  rows.forEach((r, i) => { pos[r.id] = S[i]; near[r.id] = nb.show[i].map(([j, s]) => [rows[j].id, +s.toFixed(3)]); });
  return { pos, near, n };
}

// add a few new posts to an existing space without moving the others: each sits where its closest posts are
export function placeNew(space, items, known) {
  const F = new Map(); for (const p of known) { const f = featureOf(p); if (f && space.pos[p.id]) F.set(p.id, f); }
  for (const p of items) {
    const f = featureOf(p); if (!f || space.pos[p.id]) continue;
    const top = [...F].map(([id, g]) => [id, dot(f, g)]).sort((a, b) => b[1] - a[1]).slice(0, 10);
    if (!top.length) continue;
    const w = top.slice(0, 5); const P = [0, 0, 0]; let tw = 0;
    for (const [id, s] of w) { const q = space.pos[id]; const k = Math.max(0.01, s); for (let j = 0; j < 3; j++) P[j] += q[j] * k; tw += k; }
    space.pos[p.id] = P.map((x, j) => +(x / tw + (Math.random() - 0.5) * 0.03).toFixed(4));
    space.near[p.id] = top.map(([id, s]) => [id, +s.toFixed(3)]);
    F.set(p.id, f);
  }
  return space;
}

// ---------------------------------------------------------------- regions
// Groups the 3D layout into regions you can see at a glance (k-means on the positions, k picked by silhouette),
// and names each one from its most distinctive words. Claude can rename them later (see background.js).
const STOP = new Set('the a an and or but if of to in on at for from by with about as is are was were be been being this that these those it its it\'s they them their there here what which who whom whose when where why how all any both each few more most other some such no nor not only own same so than too very can will just don should now i me my we our you your he him his she her do does did doing have has had having would could rt via amp https http co t.co new one two get got like also says said say people today make made going go know see time year years day still back even way much many us im dont cant thats'.split(' '));
// region names stay neutral: no verdict words, and none of the boilerplate Community Notes use
const FOREIGN = new Set('que est une les des pas por para con los las del una por pour dans sur avec ces qui sont este esta como mas pero muy sus ser hay der die und das ist nicht mit sie den ein eine nao uma com dos das mais isso'.split(' '));
const JUDGE = new Set(['fake', 'false', 'real', 'true', 'hoax', 'lie', 'lies', 'misleading', 'misinformation', 'disinformation', 'generated', 'altered', 'edited', 'digitally', 'manipulated', 'doctored', 'image', 'images', 'photo', 'photos', 'picture', 'pictures', 'video', 'videos', 'footage', 'artificial', 'intelligence', 'created', 'creation', 'shows', 'showing', 'depicts', 'original', 'context', 'note', 'notes', 'actually', 'claim', 'claims', 'claimed', 'post', 'posts', 'posted', 'tweet', 'tweets', 'account', 'source', 'sources', 'according', 'evidence', 'taken', 'old', 'not', "isn't", "wasn't", "aren't", "there's"]);
const words = t => (t || '').replace(/&(quot|amp|lt|gt|apos|#\d+);/g, ' ').toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[@#]\w+/g, ' ').match(/[a-z][a-z'’-]{2,}/g)?.filter(w => !STOP.has(w) && !FOREIGN.has(w) && !JUDGE.has(w.replace('’', "'"))) || [];
export function regionsOf(pos, texts, { kMin = 4, kMax = 12 } = {}) {
  const ids = Object.keys(pos).filter(id => pos[id]); const n = ids.length;
  if (n < 12) return { regions: [], of: {} };
  const P = ids.map(id => pos[id]);
  const rnd = mulberry(5);
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  function kmeans(k) {
    const C = [P[Math.floor(rnd() * n)].slice()];
    while (C.length < k) { const D = P.map(p => Math.min(...C.map(c => d2(p, c)))); let r = rnd() * D.reduce((a, b) => a + b, 0), i = 0; for (; i < n - 1 && (r -= D[i]) > 0; i++); C.push(P[i].slice()); }
    let A = new Array(n).fill(0);
    for (let it = 0; it < 40; it++) {
      let moved = 0;
      for (let i = 0; i < n; i++) { let b = 0, bd = Infinity; for (let j = 0; j < k; j++) { const d = d2(P[i], C[j]); if (d < bd) { bd = d; b = j; } } if (A[i] !== b) { A[i] = b; moved++; } }
      const S = Array.from({ length: k }, () => [0, 0, 0, 0]);
      for (let i = 0; i < n; i++) { const s = S[A[i]]; s[0] += P[i][0]; s[1] += P[i][1]; s[2] += P[i][2]; s[3]++; }
      for (let j = 0; j < k; j++) if (S[j][3]) C[j] = [S[j][0] / S[j][3], S[j][1] / S[j][3], S[j][2] / S[j][3]];
      if (!moved) break;
    }
    return { A, C };
  }
  // silhouette on a sample
  const sample = ids.map((_, i) => i).filter(() => rnd() < Math.min(1, 500 / n));
  function sil({ A }, k) {
    let s = 0;
    for (const i of sample) {
      const m = new Array(k).fill(0), c = new Array(k).fill(0);
      for (const j of sample) if (j !== i) { m[A[j]] += Math.sqrt(d2(P[i], P[j])); c[A[j]]++; }
      const a = c[A[i]] ? m[A[i]] / c[A[i]] : 0; let b = Infinity; for (let j = 0; j < k; j++) if (j !== A[i] && c[j]) b = Math.min(b, m[j] / c[j]);
      s += b === Infinity ? 0 : (b - a) / Math.max(a, b);
    }
    return s / sample.length;
  }
  let best = null;
  for (let k = kMin; k <= Math.min(kMax, Math.floor(n / 6)); k++) { const r = kmeans(k); const s = sil(r, k) - 0.004 * k; if (!best || s > best.s) best = { ...r, k, s }; }
  // words: distinctive per region (c-TF-IDF)
  const df = new Map(), tf = Array.from({ length: best.k }, () => new Map());
  ids.forEach((id, i) => { const w = new Set(words(texts[id])); for (const x of w) { df.set(x, (df.get(x) || 0) + 1); tf[best.A[i]].set(x, (tf[best.A[i]].get(x) || 0) + 1); } });
  const regions = [], of = {};
  for (let j = 0; j < best.k; j++) {
    const mem = ids.filter((_, i) => best.A[i] === j); if (!mem.length) continue;
    // members far from the centre (outliers) stay unassigned so regions stay compact
    const dist = mem.map(id => Math.sqrt(d2(pos[id], best.C[j]))); const med = [...dist].sort((a, b) => a - b)[Math.floor(dist.length / 2)] || 0;
    const keep = mem.filter((_, i) => dist[i] <= Math.max(0.12, med * 2.4));
    const top = [...tf[j]].filter(([w, c]) => c >= 2).map(([w, c]) => [w, (c / mem.length) * Math.log(n / (df.get(w) || 1))]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w[0].toUpperCase() + w.slice(1));
    const radius = Math.sqrt(keep.reduce((s, id) => s + d2(pos[id], best.C[j]), 0) / Math.max(1, keep.length));
    regions.push({ id: 'r' + j, centroid: best.C[j].map(x => +x.toFixed(4)), radius: +radius.toFixed(4), members: keep, keywords: top, label: top.join(' · ') || 'Mixed posts' });
    for (const id of keep) of[id] = 'r' + j;
  }
  regions.sort((a, b) => b.members.length - a.members.length).forEach((r, i) => { r.color = i; });
  return { regions, of };
}
