// Signal · live. What the browser extension asks about a real post on X or Instagram, answered on this computer.
//
//   local models, every post as it scrolls into view (no network beyond fetching the picture, no key):
//     · the trained image model: does the picture resemble images Community Notes described as AI-made?
//     · nearest noted posts: does the post say or show what posts that got a Community Note said or showed?
//     · posts you've seen: the same picture from other accounts, or several accounts saying the same thing
//   Claude, only when asked (a click, or the extension's "check posts with a cue" setting), with web search:
//     · the same check as the study (lib/claude.mjs): claim, media, tone, account cues, and a one-line gist
//
// Nothing is a verdict. Results are kept in memory; Claude's checks are cached in data/live/ so a post is
// only ever checked once.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, cleanText, b64f32 } from './util.mjs';
import { aiScore, aiLevel, aiModel } from './ai-model.mjs';
import { featureOf } from './space.js';
import { CATEGORIES, CUES, TOTAL, LEVELS, levelOf } from './taxonomy.mjs';
import { checkPost, key as claudeKey } from './claude.mjs';
import { transformers } from './models.mjs';
import { addDoc } from './hear.mjs';

const D = p => path.join(ROOT, 'data', p);
const CHECKS = D('live/claude'); fs.mkdirSync(CHECKS, { recursive: true });
const rank = l => LEVELS.indexOf(l);
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const unit = a => { let n = 0; for (const x of a) n += x * x; n = Math.sqrt(n) || 1; return a.map(x => x / n); };
const fmtDay = ts => ts ? new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
const safe = k => k.replace(/[^a-z0-9_.-]/gi, '_');

// ---------------------------------------------------------------- models (loaded once, on first use)
let MP = null, state = 'idle', why = '';
export const modelState = () => ({ state, why });
async function models() {
  if (MP) return MP;
  state = 'loading';
  MP = (async () => {
    const T = await transformers();
    const text = await T.pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' });
    const proc = await T.AutoProcessor.from_pretrained('Xenova/clip-vit-base-patch32');
    const vision = await T.CLIPVisionModelWithProjection.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8' });
    state = 'ready'; console.log('Live: MiniLM, CLIP and the trained image model are ready.');
    return { T, text, proc, vision, S: proc.image_processor.crop_size?.height || 224 };
  })().catch(e => {
    state = 'missing'; why = /Cannot find (package|module)/.test(e.message) ? 'Run npm install once to add the local models.' : e.message;
    console.log('Live: local models unavailable · ' + why); MP = null; return null;
  });
  return MP;
}
export const warmModels = () => models();

// ---------------------------------------------------------------- the noted-posts library (859 posts with Community Notes)
let LIB = null;
function library() {
  if (LIB) return LIB;
  const lib = JSON.parse(fs.readFileSync(D('library.json'), 'utf8'));
  const info = JSON.parse(fs.readFileSync(D('library-local.json'), 'utf8'));
  const local = JSON.parse(fs.readFileSync(D('local.json'), 'utf8'));
  let map = { regions: [] }; try { map = JSON.parse(fs.readFileSync(D('map.json'), 'utf8')); } catch {}
  const items = lib.items.map(x => {
    const tv = x.tv ? Array.from(b64f32(x.tv)) : null, iv = x.iv ? Array.from(b64f32(x.iv)) : null;
    return { id: x.id, label: x.label, ts: +x.ts || null, when: x.when, f: featureOf({ tv, iv }), iv, pt: local.points[x.id] || null };
  }).filter(x => x.f);
  LIB = { items, info, regions: new Map((map.regions || []).map(r => [r.id, r])) };
  return LIB;
}
const libRef = id => { const L = library(), x = L.items.find(i => i.id === id), i = L.info[id] || {};
  return { id, name: i.handle ? i.handle.replace(/^@/, '') : 'Noted post', handle: i.handle || '', date: x?.when || '', text: i.text || '', note: i.note || '',
    img: fs.existsSync(D(`thumbs/${id}.jpg`)) ? 'data:image/jpeg;base64,' + fs.readFileSync(D(`thumbs/${id}.jpg`)).toString('base64') : null, url: `https://x.com/i/status/${id}`, noted: true }; };

// ---------------------------------------------------------------- posts seen in this browser session
export const SEEN = new Map(); // key → { post, tv, iv, f, ai, near, atlas, claude, result, at }
export const seenFlagged = () => [...SEEN.values()].filter(e => e.result?.flag).sort((a, b) => a.at - b.at).map(e => e.key);
const seenRef = e => ({ id: e.key, name: e.post.author || e.post.handle || 'Post', handle: e.post.handle || '', date: fmtDay(e.post.ts), text: e.post.text || '', img: e.post.images?.[0] || null, url: e.post.url || null });

async function fetchImage(url) {
  if (process.env.SIGNAL_TEST_IMAGES) url = url.replace(/^https:\/\/[^/]+\/media\//, process.env.SIGNAL_TEST_IMAGES); // tests only: serve fixture pictures locally
  const r = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 (Macintosh) Signal research prototype' } });
  if (!r.ok) throw new Error(`picture: HTTP ${r.status}`);
  return { buf: Buffer.from(await r.arrayBuffer()), type: (r.headers.get('content-type') || 'image/jpeg').split(';')[0] };
}

// the same features the image model was trained on: the standard view plus the mean of five native-resolution crops
async function imageFeatures(M, buf, type) {
  const im = (await M.T.RawImage.fromBlob(new Blob([buf], { type }))).rgb();
  const emb = async x => unit(Array.from((await M.vision(await M.proc(x))).image_embeds.data));
  const v0 = await emb(im); let vn = v0;
  const W = im.width, H = im.height, S = M.S;
  if (Math.min(W, H) >= S) {
    const pts = [[0, 0], [W - S, 0], [0, H - S], [W - S, H - S], [(W - S) >> 1, (H - S) >> 1]], acc = new Array(v0.length).fill(0);
    for (const [x, y] of pts) { const v = await emb(await im.crop([x, y, x + S - 1, y + S - 1])); for (let i = 0; i < v.length; i++) acc[i] += v[i] / pts.length; }
    vn = acc;
  }
  return { v0, vn };
}

// ---------------------------------------------------------------- analyse one post (queued: one at a time)
let queue = Promise.resolve();
export function analyze(post) { const p = queue.then(() => analyze1(post)); queue = p.catch(() => {}); return p; }

async function analyze1(post) {
  const k = `${post.platform}:${post.id}`;
  post = { ...post, text: cleanText(post.text || '').slice(0, 4000), images: (post.images || []).slice(0, 4) };
  let e = SEEN.get(k);
  if (e && e.post.text === post.text && e.result) { e.at = Date.now(); return (e.result = assemble(e)); } // cheap: picks up posts seen since
  e = { key: k, post, at: Date.now(), claude: readCheck(k) };
  const M = await models();
  if (M) {
    try { e.tv = post.text.split(/\s+/).length >= 3 ? Array.from((await M.text(post.text.slice(0, 1000), { pooling: 'mean', normalize: true })).data) : null; } catch {}
    if (post.images[0]) {
      try { const { buf, type } = await fetchImage(post.images[0]); const { v0, vn } = await imageFeatures(M, buf, type); e.iv = v0; e.ai = +aiScore([...v0, ...vn]).toFixed(3); }
      catch (err) { e.imgErr = err.message; }
    }
    e.f = featureOf({ tv: e.tv, iv: e.iv });
    if (e.f) {
      const L = library();
      const near = L.items.map(x => [x, dot(e.f, x.f)]).sort((a, b) => b[1] - a[1]).slice(0, 12);
      e.near = near.slice(0, 6).map(([x, s]) => ({ id: x.id, s: +s.toFixed(3), label: x.label, when: x.when }));
      // where it would sit on the Atlas: among its nearest noted posts, in the ring most of them belong to
      const P = near.slice(0, 8).filter(([x]) => x.pt);
      if (P.length) {
        const wsum = P.reduce((a, [, s]) => a + s, 0) || 1, votes = {};
        for (const [x] of near) if (x.pt?.r) votes[x.pt.r] = (votes[x.pt.r] || 0) + 1;
        const r = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
        e.atlas = { x: +(P.reduce((a, [x, s]) => a + x.pt.p[0] * s, 0) / wsum).toFixed(3), y: +(P.reduce((a, [x, s]) => a + x.pt.p[1] * s, 0) / wsum).toFixed(3), region: r };
      }
    }
  }
  SEEN.set(k, e);
  e.result = assemble(e);
  if (e.result.flag) addDoc({ id: k, text: [post.text, e.claude?.topic, e.result.gist].filter(Boolean).join('. ') });
  return e.result;
}

// ---------------------------------------------------------------- Claude, when asked
const checkFile = k => path.join(CHECKS, safe(k) + '.json');
function readCheck(k) { try { return JSON.parse(fs.readFileSync(checkFile(k), 'utf8')); } catch { return null; } }
export const claudeReady = () => !!claudeKey();
const busy = new Map();
export async function check(k) {
  const e = SEEN.get(k); if (!e) throw new Error('Signal hasn’t seen this post yet. Scroll back to it.');
  if (e.claude) return e.result;
  if (!claudeKey()) throw new Error('No Claude key. Add ANTHROPIC_API_KEY to the .env file in the Signal folder, then restart.');
  if (!busy.has(k)) busy.set(k, (async () => {
    const content = [];
    for (const u of e.post.images.slice(0, 2)) { try { const { buf, type } = await fetchImage(u); if (buf.length < 4.5e6 && /^image\/(jpeg|png|webp|gif)$/.test(type)) content.push({ type: 'image', source: { type: 'base64', media_type: type, data: buf.toString('base64') } }); } catch {} }
    const hints = [];
    if (e.ai != null && aiLevel(e.ai)) hints.push(`a small image model says the picture resembles images people noted as AI-made (score ${e.ai})`);
    const nn = e.near?.[0]; if (nn && nn.s >= 0.7) hints.push(`it is similar to a post that got a Community Note in ${nn.when || 'the past'}`);
    content.push({ type: 'text', text: `POST TEXT:\n${e.post.text || '(no text)'}\n\n${content.length ? 'ATTACHED IMAGE: shown above.' : 'NO IMAGE.'}\nPLATFORM: ${e.post.platform === 'instagram' ? 'Instagram' : 'X'}\nPOSTED: ${e.post.ts ? new Date(e.post.ts).toISOString().slice(0, 10) : 'unknown'}\nACCOUNT: ${e.post.author || ''} ${e.post.handle || ''}${e.post.verified ? ' (verified badge)' : ''}\nACCOUNT AGE WHEN POSTED: unknown${hints.length ? `\n\nSIGNAL'S LOCAL MODELS (hints, check them yourself): ${hints.join('; ')}.` : ''}` });
    const j = await checkPost(content);
    e.claude = { version: 'live-v1', at: new Date().toISOString(), post: { platform: e.post.platform, id: e.post.id, url: e.post.url }, ...j };
    fs.writeFileSync(checkFile(k), JSON.stringify(e.claude, null, 1));
    e.result = assemble(e);
    if (e.result.flag) addDoc({ id: k, text: [e.post.text, j.topic, e.result.gist].filter(Boolean).join('. ') });
    return e.result;
  })().finally(() => busy.delete(k)));
  return busy.get(k);
}

// ---------------------------------------------------------------- cues, in the same shape as the simulated feed
function assemble(e) {
  const cues = [], refs = {};
  const add = c => { const def = CUES[c.id]; if (!def) return; const prev = cues.find(x => x.id === c.id); if (prev) { if (rank(c.level) > rank(prev.level)) Object.assign(prev, c); return; } cues.push({ cat: def.cat, title: def.title, ...c }); };
  for (const c of e.claude?.cues || []) {
    const phrase = c.phrase && e.post.text.includes(c.phrase) ? c.phrase : null, src = (c.sources || []).find(s => s?.url);
    add({ id: c.id, level: levelOf(c.certainty), title: (c.title || '').trim() || CUES[c.id]?.title, evidence: (c.evidence || '').trim(), url: src?.url || null, outlet: src?.outlet || null, phrase, by: 'claude' });
  }
  // the trained model: never "strong" (it is a resemblance, not a detector)
  const lvl = e.ai != null ? aiLevel(e.ai) : null;
  if (lvl) add({ id: 'resembles_ai', level: lvl, title: CUES.resembles_ai.title, evidence: `Image model · ${Math.round(e.ai * 100)}% match`, by: 'model', score: e.ai });
  // like posts that got a Community Note: shows those posts and their notes, so it can be checked
  const close = (e.near || []).filter(n => n.s >= 0.7);
  if (close.length) { const ids = close.slice(0, 4).map(n => n.id); for (const id of ids) refs[id] = libRef(id);
    add({ id: 'similar_to_flagged', level: close[0].s >= 0.8 ? 'medium' : 'faint', title: CUES.similar_to_flagged.title, evidence: `${ids.length} noted post${ids.length > 1 ? 's' : ''}`, by: 'model', posts: ids }); }
  // posts you've seen: the same picture from other accounts; several accounts saying the same thing
  const others = [...SEEN.values()].filter(o => o.key !== e.key && o.post.handle !== e.post.handle);
  const twins = e.iv ? others.filter(o => o.iv && dot(o.iv, e.iv) >= 0.95) : [];
  if (twins.length) { for (const o of twins) refs[o.key] = seenRef(o);
    add({ id: 'synchronised_posting', level: twins.length >= 3 ? 'medium' : 'faint', title: 'Same picture, other accounts', evidence: `${twins.length} other account${twins.length > 1 ? 's' : ''}`, by: 'model', posts: twins.map(o => o.key) }); }
  const alike = e.f ? others.filter(o => o.f && !twins.includes(o) && dot(o.f, e.f) >= 0.8) : [];
  if (alike.length >= 2) { for (const o of alike) refs[o.key] = seenRef(o);
    add({ id: 'high_coverage_event', level: alike.length >= 4 ? 'medium' : 'faint', title: 'Several accounts saying the same', evidence: `${alike.length} posts you’ve seen`, by: 'model', posts: alike.map(o => o.key) }); }
  // account age, from what X's page already loaded (Instagram doesn't show it)
  const age = e.post.account_age_days; if (age != null && age < 90) add({ id: 'new_account', level: age < 30 ? 'strong' : 'medium', title: CUES.new_account.title, evidence: `${age} days old when posted`, by: 'data' });
  cues.sort((a, b) => rank(b.level) - rank(a.level));
  const strong = cues.filter(c => c.level !== 'faint').length, flag = strong >= 1 || cues.length >= 2;
  const cats = CATEGORIES.map(c => ({ ...c, total: TOTAL[c.id], cues: cues.filter(x => x.cat === c.id) }));
  let gist = (e.claude?.gist || '').trim();
  if (!gist && cues.length) { const top = cats.filter(c => c.cues.length).slice(0, 2).map(c => c.name.toLowerCase()); gist = `Something about the ${top.join(' and the ')}.`; }
  // the wider narrative its nearest noted posts belong to, for the Spread card and the Atlas
  let narrative = null;
  if (e.atlas?.region) { const r = library().regions.get(e.atlas.region);
    if (r) { const mem = library().items.filter(x => x.pt?.r === r.id && x.ts).sort((a, b) => a.ts - b.ts);
      const t0 = mem[0]?.ts, t1 = mem.at(-1)?.ts, perDay = new Array(14).fill(0);
      for (const x of mem) perDay[Math.min(13, Math.floor((x.ts - t0) / Math.max(1, t1 - t0) * 14))]++;
      const near = (e.near || []).map(n => n.id).filter(id => mem.some(x => x.id === id)).slice(0, 6); for (const id of near) refs[id] = libRef(id);
      narrative = { id: r.id, region: true, name: r.label, tagline: r.line, size: r.size, first: r.first, last: r.last, perDay, near }; } }
  return { key: e.key, flag, gist, checked: !!e.claude, cats, refs, narrative, atlas: e.atlas || null,
    model: { ai: e.ai ?? null, imgErr: e.imgErr || null, local: state }, near: (e.near || []).map(n => n.id) };
}

// for the Atlas page: a live post as a point among the noted posts
export function atlasPoint(k) {
  const e = SEEN.get(k); if (!e?.atlas) return null;
  return { id: k, x: e.atlas.x, y: e.atlas.y, region: e.atlas.region, img: e.post.images?.[0] || null, name: e.post.author || e.post.handle || 'This post', handle: e.post.handle || '', text: e.post.text || '', url: e.post.url || null };
}
export const modelInfo = () => { const m = aiModel(); return { name: m.name, auc: m.evaluation.auc, thresholds: m.thresholds }; };
