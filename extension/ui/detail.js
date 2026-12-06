// Signal on X and Instagram · the v20 pod, the same as the study's (public/detail.js in the study build), on real posts.
// One layer at a time, each grown out of the last:
//   1. click the dotted-square logo on a post: it widens into a pill that says what stood out, in one sentence;
//   2. "See the five questions": the pill grows down into the list of questions, each mark arriving with its motion;
//   3. click a question: its line says the question, then the card reshapes into that question's cue cards, beside
//      the post, and the words and picture they're about light up in the post in the colour of confidence.
// Pointing at the logo or a question plays its motion four times, slowly, the dots fading from frame to frame.
// No verdicts anywhere: the card says what was found and where, and the person decides.
import { S, log, storyOf, LEVEL_WORD, byId, postInfo, storyHas } from './state.js';
import { hooks } from './hooks.js';
import { esc } from './pods.js';
import { textHTML } from './post.js';
import { openStory, openMap } from './story.js';
import { dots, play, play4, stop, loop, LEVEL } from './dots.js';

const ORDER = ['claim', 'media', 'tone', 'source', 'spread'];
const RANK = ['faint', 'medium', 'strong'];
const PILL = 56, MENU_W = 340, CARD_W = 380, PAD = 13;
const topLevel = l => (l || []).reduce((a, c) => (RANK.indexOf(c.level) > RANK.indexOf(a) ? c.level : a), (l && l[0]?.level) || null);
const catOf = (p, id) => p.signal.cats.find(c => c.id === id);
const reduce = () => document.body.classList.contains('reduce-motion');
const EASE = 'cubic-bezier(.32,.72,0,1)'; // slow out, like the system menus in the videos
const NE = s => `<svg class="arc" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M9.2 14.8L14.8 9.2M10.3 9.2H14.8V13.7" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const DOWN = s => `<svg class="arc" width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M8.6 10.6 12 14l3.4-3.4" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BACK = s => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6 8.5 12l6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// confidence colour only on the word itself; everything else stays white and grey
const lvWord = l => `<i class="lw ${l}">${LEVEL_WORD[l]}</i>`;

let cur = null; // { p, el, mark, pod, clip, view, state:'gist'|'list'|'card', cat, t0, focusT0 }

// ---------------------------------------------------------------- the logo on a post
export function attachMark(p, el, mark) {
  mark.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && mark.classList.contains('solid')) play4(mark); });
  mark.addEventListener('click', e => { e.stopPropagation(); if (cur?.p.id === p.id) return closeDetail(); play4(mark); openPod(p, el, { how: 'click' }); });
}

// ---------------------------------------------------------------- layer 1 · the sentence
export async function openPod(p, el, { how = 'click', cat = null, list = false } = {}) {
  if (cur && cur.p.id !== p.id) await closeDetail(true);
  if (cur) { if (cat) await openCard(cat, 'click'); else if (list && cur.state === 'gist') await showList(); return; }
  const mark = el.querySelector('.sg-mark'); if (!mark) return;
  const phone = innerWidth < 600;
  const pod = document.createElement('div'); pod.className = 'sg-pod' + (phone ? ' sheet' : ''); pod.setAttribute('role', 'dialog'); pod.setAttribute('aria-label', 'Signal');
  pod.innerHTML = `<div class="pd-clip"></div>`;
  document.body.appendChild(pod);
  cur = { p, el, mark, pod, clip: pod.querySelector('.pd-clip'), state: 'gist', cat: null, t0: performance.now(), morphing: true }; S.current = S.last = p.id; if (!p.signal.checked && hooks.autoCheck(p)) askClaude(); // Claude looks at it as you open it, like the study's pre-checked posts
  place();
  S.opened.add(p.id); mark.classList.add('seen');
  log('gist_open', { post: p.id, layer: 'gist', value: how });
  const v = menuView(); cur.clip.appendChild(v); cur.view = v; wireMenu(v);
  const head = v.querySelector('.pd-head').offsetHeight + 4, H = v.offsetHeight;
  play4(v.querySelector('.pd-logo'));
  if (phone || reduce()) { setSize(MENU_W, H); if (!phone) pod.style.left = fitLeft() + 'px'; v.classList.add('wide', 'open'); pod.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE }); }
  else {
    // the logo widens sideways into a pill with the headline, then the pill grows down to show the sentence
    mark.style.visibility = 'hidden';
    setSize(PILL, PILL);
    v.classList.add('wide');
    await size(MENU_W, Math.max(PILL, head), 420, fitLeft()); // near the right edge (Instagram) it widens leftwards
    if (!cur || cur.pod !== pod) return;
    v.classList.add('open');
    await size(MENU_W, H, 380);
  }
  if (!cur || cur.pod !== pod) return;
  cur.morphing = false;
  if (cat) openCard(cat, 'click'); else if (list) showList();
}
function place() {
  if (!cur || cur.pod.classList.contains('sheet')) return;
  const r = cur.mark.getBoundingClientRect();
  cur.x0 = r.left + scrollX - PAD; cur.y0 = r.top + scrollY - PAD;
  cur.pod.style.left = cur.x0 + 'px'; cur.pod.style.top = cur.y0 + 'px';
}
const fitLeft = () => Math.min(cur.x0, scrollX + document.documentElement.clientWidth - MENU_W - 16);
function setSize(w, h) { cur.clip.style.width = w + 'px'; cur.clip.style.height = h + 'px'; }
async function size(w, h, ms, left) {
  const c = cur.clip, w0 = c.offsetWidth, h0 = c.offsetHeight, pod = cur.pod, l0 = parseFloat(pod.style.left) || 0;
  c.style.width = w + 'px'; c.style.height = h + 'px';
  if (left != null) pod.style.left = left + 'px';
  if (reduce()) return;
  const a = c.animate([{ width: w0 + 'px', height: h0 + 'px' }, { width: w + 'px', height: h + 'px' }], { duration: ms, easing: EASE });
  if (left != null && left !== l0) pod.animate([{ left: l0 + 'px' }, { left: left + 'px' }], { duration: ms, easing: EASE });
  await a.finished.catch(() => {});
}

// ---------------------------------------------------------------- the sentence and (once asked for) the questions
function rowsOf(p) {
  const r = ORDER.map(id => { const c = catOf(p, id); return { id, name: c.name, q: c.q, n: c.cues.length, top: topLevel(c.cues) }; });
  return r;
}
function menuView() {
  const p = cur.p, rs = rowsOf(p), stood = rs.filter(r => r.n).length;
  const v = document.createElement('div'); v.className = 'pd-view menu';
  v.innerHTML = `<div class="pd-head"><button class="pd-logo" aria-label="Signal">${dots('logo', 17, '#FFFFFF', { frame: 4 })}</button><div class="pd-ht"><b>${stood} of 5 stood out</b></div></div>
    <div class="pd-gist"><p>${esc(p.signal.gist || (stood ? 'Signal noticed something worth a look.' : 'Nothing stood out to the models on this computer.'))}</p><button class="pd-go"><span>See the five questions</span>${DOWN(20)}</button></div>
    <div class="pd-rows">${rs.map(r => `<button class="pd-row ${r.n ? '' : 'none'}" data-cat="${r.id}" aria-label="${esc(r.name)}: ${esc(r.q)}">
      <span class="pd-ic">${dots(r.id, 21, '#FFFFFF', { frame: 3, rest: r.n ? '#3A3A3A' : '#2E2E2E' })}</span>
      <span class="pd-lb"><b>${esc(r.name)}</b><small>${r.n ? `${lvWord(r.top)} · ${r.n} cue${r.n > 1 ? 's' : ''}` : 'Nothing noticed'}</small><em>${esc(r.q)}</em></span>
    </button>`).join('')}</div>`;
  return v;
}
async function askClaude() {
  if (!cur || cur.p._asking) return; const p = cur.p;
  p._asking = true; p._askErr = null;
  log('claude_ask', { post: p.id });
  let ok = true;
  try { await hooks.check(p); } catch (e) { ok = false; p._askErr = e.message; console.info('Signal: Claude check failed · ' + e.message); }
  p._asking = false; if (cur?.p === p && (ok || cur.state === 'card')) refreshOpen();
}
// the post's cues changed (Claude finished, or a twin turned up): rebuild what's open in place
export async function refreshOpen() {
  if (!cur || !cur.view) return;
  if (cur.busy || cur.morphing) { clearTimeout(refreshOpen.t); refreshOpen.t = setTimeout(refreshOpen, 300); return; } // let the open finish first
  if (cur.state === 'card') { const v = cardView(catOf(cur.p, cur.cat)); v.style.width = CARD_W + 'px'; cur.view.replaceWith(v); cur.view = v; wireCard(v, cur.cat); await refit(); return; }
  const v = menuView(); v.classList.add('wide', 'open'); if (cur.state === 'list') v.classList.add('list', 'quiet');
  cur.view.replaceWith(v); cur.view = v; wireMenu(v);
  const H = v.scrollHeight; await size(MENU_W, cur.state === 'list' ? fit(H) : H, 300);
}
function wireMenu(v) {
  const lg = v.querySelector('.pd-logo'); lg.onpointerenter = () => play4(lg); lg.onclick = e => { e.stopPropagation(); play4(lg); };
  v.querySelector('.pd-go').onclick = e => { e.stopPropagation(); showList(); };
  v.querySelector('.pd-gist p').onclick = e => { e.stopPropagation(); showList(); };
  v.querySelectorAll('.pd-row').forEach(b => {
    b.onpointerenter = e => { if (e.pointerType === 'mouse' && !b.classList.contains('none')) play4(b.querySelector('.pd-ic')); };
    b.onclick = e => { e.stopPropagation(); openCard(b.dataset.cat, 'click', b); };
  });
}
// ---------------------------------------------------------------- layer 2 · the questions
async function showList(quick = false) {
  if (!cur || cur.busy || cur.state !== 'gist') return; cur.busy = true;
  try {
    const v = cur.view;
    if (!cur.focusT0) { cur.focusT0 = performance.now(); log('detail_open', { post: cur.p.id, layer: 'detail' }); }
    v.classList.add('list');
    const H = v.offsetHeight;
    if (!quick) v.querySelectorAll('.pd-row').forEach((r, i) => { r.style.setProperty('--d', (60 + i * 70) + 'ms'); if (!r.classList.contains('none')) setTimeout(() => play(r.querySelector('.pd-ic')), 60 + i * 70); });
    await size(MENU_W, fit(H), quick ? 0 : 420);
    cur.state = 'list';
  } finally { if (cur) cur.busy = false; }
}
function fit(H) { if (cur.pod.classList.contains('sheet')) return Math.min(H, innerHeight * 0.82); const room = innerHeight - (cur.y0 - scrollY) - 16; if (H > room) { cur.view.classList.add('scroll'); cur.view.style.height = Math.max(240, room) + 'px'; return Math.max(240, room); } return H; }

// ---------------------------------------------------------------- layer 3 · a question's cue cards
async function openCard(cat, how, row) {
  if (!cur || cur.busy) return;
  if (cur.state === 'gist' && !row) await showList(true);
  cur.busy = true;
  const p = cur.p;
  try {
    if (row) { // the mark keeps moving and its line becomes the question, like "Starting…" on the recording menu
      cur.view.classList.add('picking'); row.classList.add('pick');
      play4(row.querySelector('.pd-ic'));
      await new Promise(r => setTimeout(r, reduce() ? 0 : 520));
    }
    if (!cur.focusT0) { cur.focusT0 = performance.now(); log('detail_open', { post: p.id, layer: 'detail' }); }
    const c = catOf(p, cat);
    log('category_open', { post: p.id, layer: 'detail', category: cat, value: c.cues.length, how });
    focusPost(true);
    const v = cardView(c);
    await swap(v, CARD_W);
    cur.state = 'card'; cur.cat = cat; cur.mark.style.visibility = '';
    setMarks(null); // nothing in the post is marked until a cue is clicked
    wireCard(v, cat);
    play4(v.querySelector('.pc-ic'));
  } finally { if (cur) cur.busy = false; }
}
async function backToList() {
  if (!cur || cur.busy) return; cur.busy = true;
  try {
    log('category_close', { post: cur.p.id, layer: 'detail', category: cur.cat }); setMarks(null); focusPost(false);
    const v = menuView(); v.classList.add('wide', 'open', 'list', 'quiet'); await swap(v, MENU_W, true);
    cur.state = 'list'; cur.cat = null; cur.mark.style.visibility = 'hidden'; wireMenu(v);
  } finally { if (cur) cur.busy = false; }
}
// one view softens away while the pod reshapes to the next one's size (and, for a card, moves beside the post)
async function swap(v, W, toAnchor = false) {
  const old = cur.view, clip = cur.clip, phone = cur.pod.classList.contains('sheet');
  v.style.width = W + 'px'; v.style.opacity = 0; clip.appendChild(v);
  let H = v.scrollHeight; const room = phone ? innerHeight * 0.82 : (document.documentElement.classList.contains('sg-focus') ? innerHeight - 96 : innerHeight - (cur.y0 - scrollY) - 16);
  if (H > room) { H = Math.max(260, room); v.style.height = H + 'px'; v.classList.add('scroll'); }
  cur.view = v;
  const fadeOld = reduce() ? null : old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-out', fill: 'forwards' });
  let left = null;
  if (!phone) { const max = scrollX + document.documentElement.clientWidth - W - 16, tl = hooks.column(cur.el)?.getBoundingClientRect();
    left = toAnchor || !tl ? Math.min(cur.x0, max) : Math.min(Math.max(cur.x0, tl.right + scrollX + 16), max); }
  await Promise.all([size(W, H, 440, left), fadeOld?.finished]);
  old.remove();
  if (reduce()) v.style.opacity = 1; else await v.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE, fill: 'forwards' }).finished;
  v.style.opacity = 1;
}
function nextOf(cat) { const rs = rowsOf(cur.p).filter(r => r.n); const i = rs.findIndex(r => r.id === cat); return rs[(i + 1) % rs.length]; }
function cueHTML(q, i) {
  // the line under the title says where it applies; the chip says where it comes from. A cue built from other posts
  // shows those posts, so the claim can be checked, not just trusted.
  const sub = q.phrase ? 'Highlighted in the post' : q.url && /search/i.test(q.evidence || '') ? 'Searched ' + q.evidence.replace(/\s*searches?$/i, '').replace(/,\s*/g, ' and ') : q.posts || q.url ? '' : (q.evidence || '');
  let chip = '';
  if (q.posts?.length) chip = `<button class="src more" aria-expanded="false">${esc(q.evidence)}${DOWN(20)}</button>`;
  else if (q.url) { const t = q.phrase || !q.outlet ? (q.evidence || q.outlet || 'Source').replace(/,\s*/g, ' · ') : q.outlet; chip = `<a class="src" href="${esc(q.url)}" target="_blank" rel="noopener">${esc(t)}${NE(20)}</a>`; }
  const posts = q.posts?.length ? `<div class="pc-posts" hidden>${q.posts.map(id => { const x = postInfo(id); return `<button class="pc-post" data-post="${id}">${x.img ? `<span class="th" style="background-image:url(${esc(x.img)})"></span>` : '<span class="th"></span>'}<span class="tx"><b>${esc(x.name)}</b><small>${esc([x.handle, x.date].filter(Boolean).join(' · '))}</small><span>${esc(x.text || '(picture only)')}</span></span></button>`; }).join('')}</div>` : '';
  return `<div class="pc-cue" data-i="${i}" role="button" tabindex="0"><div class="cw ${q.level}">${LEVEL_WORD[q.level]}</div><b>${esc(q.title)}</b>${sub ? `<span class="sub">${esc(sub)}</span>` : ''}${chip}${posts}</div>`;
}
function narrativeHTML(st) {
  const max = Math.max(...st.perDay, 1), ROWS = 5;
  const chart = st.perDay.map(n => { const k = n ? Math.max(1, Math.round(n / max * ROWS)) : 0; let col = ''; for (let r = ROWS - 1; r >= 0; r--) col += `<i class="${r < k ? 'on' : ''}"></i>`; return `<span>${col}</span>`; }).join('');
  const ids = [...(st.members || (st.near || []).map(id => ({ id }))).map(m => m.id).filter(id => id !== cur.p.id), ...(cur.p.signal.near || [])].filter((id, i, a) => a.indexOf(id) === i);
  const th = ids.map(postInfo).filter(x => x.img);
  return `<div class="pc-nar"><div class="pc-k">${st.region ? 'Close to a wider narrative' : 'Part of an emerging narrative'}</div><b class="nm">“${esc(st.name)}”</b><div class="pc-meta">${st.size} posts · ${esc(st.first)} to ${esc(st.last)}</div>
    <div class="pc-box"><div class="pc-bk">${st.region ? 'Noted posts over time' : 'Posts per day'}</div><div class="pc-chart">${chart}</div><div class="pc-ax"><span>${esc(st.first)}</span><span>${esc(st.last)}</span></div></div>
    <div class="pc-box th"><button class="pc-bk go">See similar narratives and posts</button><div class="pc-th">${th.slice(0, 5).map(x => `<button data-post="${x.id}" style="background-image:url(${esc(x.img)})" aria-label="${esc(x.name)}"></button>`).join('')}${th.length > 5 ? `<span>+${th.length - 5}</span>` : ''}</div></div>
    <button class="pc-map">View Atlas ${NE(20)}</button></div>`;
}
function cardView(c) {
  const top = topLevel(c.cues), nx = nextOf(c.id), st = storyOf(cur.p);
  const v = document.createElement('div'); v.className = 'pd-view card';
  let h = `<div class="pc-top"><button class="pc-back" aria-label="Back to the questions">${BACK(16)}</button><span class="pc-ic">${dots(c.id, 22, '#FFFFFF', { frame: 3, rest: c.cues.length ? '#3A3A3A' : '#2E2E2E' })}</span><b>${esc(c.name)}</b></div>
    <h3>${esc(c.q)}</h3><div class="pc-lv">${c.cues.length ? `${lvWord(top)} · ${c.cues.length} cue${c.cues.length > 1 ? 's' : ''}` : 'Nothing stood out here'}</div>
    <div class="pc-cues">${c.cues.map(cueHTML).join('')}</div>`;
  if (c.id === 'spread' && st) h += narrativeHTML(st);
  if (!cur.p.signal.checked) h += `<p class="pc-pend">${cur.p._asking ? 'Claude is checking this post now. This card updates when it’s done.' : 'Claude hasn’t checked this post yet, so this shows only what the local models found.'}</p>`;
  if (nx && nx.id !== c.id) h += `<button class="pc-next" data-cat="${nx.id}"><span class="pd-ic">${dots(nx.id, 20, '#FFFFFF', { frame: 3 })}</span><span>Next: ${esc(nx.name)}</span>${NE(20)}</button>`;
  v.innerHTML = h; return v;
}
function wireCard(v, cat) {
  const p = cur.p, c = catOf(p, cat), st = storyOf(p);
  v.querySelector('.pc-back').onclick = e => { e.stopPropagation(); backToList(); };
  const ic = v.querySelector('.pc-ic'); ic.onpointerenter = () => play4(ic);
  v.querySelector('.pc-next')?.addEventListener('click', e => { e.stopPropagation(); openCard(e.currentTarget.dataset.cat, 'next'); });
  v.querySelector('.pc-next')?.addEventListener('pointerenter', e => play4(e.currentTarget.querySelector('.pd-ic')));
  // every cue card works the same way: click selects it; if it's about words, they're marked in the post; if it's
  // built from other posts, they open underneath so you can see them
  v.querySelectorAll('.pc-cue').forEach(el => {
    el.onclick = e => { if (e.target.closest('a,.pc-post')) return; tapCue(cat, +el.dataset.i, el); };
    el.onkeydown = e => { if (e.key === 'Enter' && e.target === el) el.click(); };
    el.querySelectorAll('.pc-post').forEach(b => b.onclick = e => { e.stopPropagation(); openPost(b.dataset.post, 'cue'); });
  });
  v.querySelectorAll('a.src').forEach(a => a.onclick = () => log('source_open', { post: p.id, category: cat, value: a.href }));
  v.querySelectorAll('.pc-th [data-post]').forEach(b => b.onclick = e => { e.stopPropagation(); openPost(b.dataset.post, 'similar'); });
  v.querySelector('.pc-bk.go')?.addEventListener('click', e => { e.stopPropagation(); openPost(p.id, 'similar'); });
  v.querySelector('.pc-map')?.addEventListener('click', () => { log('map_open', { post: p.id, layer: 'map', value: st.id, from: 'detail' }); const id = p.id; closeDetail(true); openMap(st, id); });
}
// a post Signal points to: in its narrative's scroll if it has one, otherwise on the Atlas
function openPost(id, from) {
  const p = cur.p, s = storyHas(id);
  log('story_open', { post: p.id, layer: 'story', value: s?.id || null, from, target: id });
  closeDetail(true);
  if (s) openStory(s, id); else openMap(storyOf(p), id);
}
async function refit() { // the card grows or shrinks to fit what opened inside it
  if (!cur) return; const v = cur.view, phone = cur.pod.classList.contains('sheet');
  v.style.height = ''; v.classList.remove('scroll');
  let H = v.scrollHeight; const room = phone ? innerHeight * 0.82 : innerHeight - 96;
  if (H > room) { H = room; v.style.height = H + 'px'; v.classList.add('scroll'); }
  await size(cur.clip.offsetWidth, H, 360);
}

// ---------------------------------------------------------------- the post: dim the rest, light up what a cue is about
function focusPost(on) {
  if (!cur) return;
  document.documentElement.classList.toggle('sg-focus', on); cur.el.toggleAttribute('data-sg-focus', on);
  if (on) { const r = cur.el.getBoundingClientRect(); if (r.top < 60 || r.top > innerHeight * 0.45) scrollBy({ top: r.top - 80, behavior: reduce() ? 'auto' : 'smooth' }); }
}
function setMarks(cues, focus = null) {
  if (!cur) return;
  const q = (cues || []).find(x => x.phrase);
  hooks.highlight(q ? { el: hooks.textEl(cur.el), phrase: q.phrase, level: q.level } : null);
}
function tapCue(cat, i, el) {
  const c = catOf(cur.p, cat), q = c.cues[i], was = el.classList.contains('on');
  let resize = false;
  cur.view.querySelectorAll('.pc-cue.on').forEach(x => { x.classList.remove('on'); const l = x.querySelector('.pc-posts'); if (l && !l.hidden) { l.hidden = true; resize = true; x.querySelector('.src.more')?.setAttribute('aria-expanded', 'false'); } });
  if (!was) { el.classList.add('on'); const l = el.querySelector('.pc-posts'); if (l) { l.hidden = false; resize = true; el.querySelector('.src.more')?.setAttribute('aria-expanded', 'true'); } }
  setMarks(was ? null : [q], q); // only the clicked cue's words
  if (resize) refit();
  log('cue_tap', { post: cur.p.id, layer: 'detail', category: cat, cue: q.id, level: q.level, value: was ? 'off' : 'on' });
}

// ---------------------------------------------------------------- close: fold back into the logo
export async function closeDetail(quiet = false) {
  if (!cur) return;
  const c = cur; cur = null; S.current = null;
  if (c.focusT0) log('detail_close', { post: c.p.id, layer: 'detail', ms: Math.round(performance.now() - c.focusT0) });
  else if (!quiet) log('gist_close', { post: c.p.id, layer: 'gist' });
    document.documentElement.classList.remove('sg-focus'); c.el.removeAttribute('data-sg-focus'); hooks.highlight(null);
  const clip = c.clip, pod = c.pod;
  if (!quiet && !reduce() && !pod.classList.contains('sheet') && c.state !== 'card') {
    c.view.classList.remove('open', 'list');
    const w = clip.offsetWidth, h = clip.offsetHeight;
    await clip.animate([{ width: w + 'px', height: h + 'px' }, { width: w + 'px', height: PILL + 'px', offset: 0.5 }, { width: PILL + 'px', height: PILL + 'px' }], { duration: 480, easing: EASE, fill: 'forwards' }).finished.catch(() => {});
  } else if (!quiet && !reduce()) await pod.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(4px) scale(.98)' }], { duration: 240, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => {});
  pod.remove(); c.mark.style.visibility = '';
}
// entry points used by listening, the pause and reels
export function openDetail(p, el, cat = null) { return openPod(p, el, { how: 'click', cat }); }
export const openPost_ = () => cur?.p || null;

document.addEventListener('pointerdown', e => {
  if (!cur) return;
  if (cur.pod.contains(e.target) || cur.mark.contains(e.target) || e.target.closest('.sg-pause,.sg-x')) return;
  if (cur.state === 'card' && cur.el.contains(e.target)) return; // reading the highlighted post keeps the card open
  closeDetail();
}, true);
addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { if (cur.state === 'card') backToList(); else closeDetail(); } });
addEventListener('resize', () => { if (cur && cur.state !== 'card') place(); });
