// Signal on X and Instagram · finds posts as you scroll, asks Signal's helper on this computer about each one that
// stays in view, and puts the dotted-square logo on posts where something stood out. Clicking it opens the v20 pod.
// Signal never changes a post: the logo sits in its own slot, and highlighted words use the browser's highlight layer.
import { S, log } from './state.js';
import { hooks } from './hooks.js';
import { attachMark, openPod, closeDetail, refreshOpen } from './detail.js';
import { dots, logoMark, play, setFrame } from './dots.js';
import { esc } from './pods.js';

let A = null, settings = { on: true, ask: 'open' }, helper = true;
const tracked = new WeakMap();       // article → key
const visible = new Set();           // articles on screen
const send = msg => new Promise(res => { try { chrome.runtime.sendMessage(msg, r => { void chrome.runtime.lastError; res(r || { error: 'Signal’s extension restarted. Reload the page.' }); }); } catch { res({ error: 'Signal’s extension restarted. Reload the page.' }); } });

export async function start(adapter) {
  A = adapter;
  const st = await chrome.storage.local.get(['on', 'ask']); settings = { ...settings, ...st };
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    for (const k of ['on', 'ask']) if (ch[k]) settings[k] = ch[k].newValue;
    if (ch.on) { if (!settings.on) { closeDetail(true); document.querySelectorAll('.sg-mark').forEach(m => m.remove()); } else scan(); }
    if (ch.openKey?.newValue) openWhenFound(ch.openKey.newValue);
  });
  hooks.column = el => A.column?.(el) || el;
  hooks.textEl = el => A.textEl(el);
  hooks.highlight = highlight;
  hooks.autoCheck = () => settings.ask !== 'off';
  hooks.check = async p => { const r = await send({ type: 'signal-check', key: p.id }); if (r.error) throw new Error(r.error); update(p.id, r); };
  new MutationObserver(() => { clearTimeout(scan.t); scan.t = setTimeout(scan, 150); }).observe(A.observeRoot() || document.body, { childList: true, subtree: true });
  scan();
  setInterval(keepMarks, 1200); // sites re-render posts; put the logo back where it went missing
  const { openKey } = await chrome.storage.local.get('openKey'); if (openKey) openWhenFound(openKey);
  addEventListener('feedline:action', onAction);
}

// ---------------------------------------------------------------- posts in view
const io = new IntersectionObserver(entries => {
  for (const en of entries) {
    const el = en.target;
    if (en.isIntersecting) { visible.add(el); clearTimeout(el._sgT); el._sgT = setTimeout(() => look(el), 600); } // nothing during a fast scroll
    else { visible.delete(el); clearTimeout(el._sgT); }
  }
}, { threshold: 0.35 });
function scan() { if (!settings.on) return; for (const el of A.posts(document)) if (!el._sgSeen) { el._sgSeen = true; io.observe(el); } }

async function look(el) {
  if (!settings.on || !el.isConnected) return;
  const post = A.read(el); if (!post?.id) return;
  const key = `${post.platform}:${post.id}`; tracked.set(el, key);
  let p = S.posts.get(key);
  if (!p) {
    p = { id: key, name: post.name || post.handle || '', handle: post.handle || '', text: post.text || '', url: post.url, images: (post.images || []).map(i => i.url || i), date: post.date || '', signal: null, el };
    S.posts.set(key, p);
    const r = await send({ type: 'signal-analyze', post: { platform: post.platform, id: post.id, url: post.url, author: post.name, handle: post.handle, verified: post.verified, text: post.text, images: p.images, ts: post.ts, account_age_days: post.account_age_days } });
    if (r.error) { S.posts.delete(key); if (/helper|fetch|Failed/.test(r.error)) noHelper(); return; }
    helper = true; update(key, r, true);
    if (!r.checked && ((settings.ask === 'cued' && r.flag) || settings.ask === 'all')) hooks.check(p).catch(() => {});
  }
  p.el = el; place(el, p);
}
function update(key, r, first = false) {
  const p = S.posts.get(key); if (!p) return;
  for (const [id, ref] of Object.entries(r.refs || {})) S.refs.set(id, ref);
  const was = p.signal?.flag; p.signal = r;
  if (!first) { if (p.el) place(p.el, p, !was && r.flag); refreshOpen(); }
}

// ---------------------------------------------------------------- the logo on a post
function place(el, p, arrive = true) {
  if (!p.signal || !settings.on) return;
  const flag = p.signal.flag;
  if (!flag) { el.querySelector('.cl-slot .sg-mark')?.remove(); return; }
  const slot = A.iconSlot(el); if (!slot) return;
  let mark = slot.querySelector('.sg-mark');
  if (mark && mark._p === p) return;
  if (!mark) { mark = document.createElement('button'); mark.type = 'button'; slot.appendChild(mark); }
  mark.className = 'sg-mark'; mark._p = p;
  mark.setAttribute('aria-label', 'Signal noticed something. Open it.');
  mark.innerHTML = logoMark(30, !S.shown?.has(p.id) && arrive ? 0 : 4);
  attachMark(p, el, mark);
  requestAnimationFrame(() => mark.classList.add('in'));
  {
    S.shown = S.shown || new Set();
    if (!S.shown.has(p.id) && arrive) { S.shown.add(p.id); log('glance_shown', { post: p.id, layer: 'glance' }); play(mark, { ms: 170 }).then(() => setFrame(mark, 4)); } // fills once, corner to corner
    mark.classList.add('solid');
  }
  if (S.opened.has(p.id)) mark.classList.add('seen');
}
function keepMarks() {
  if (!settings.on) return;
  for (const el of visible) { const key = tracked.get(el), p = key && S.posts.get(key); if (p?.signal && el.isConnected) { p.el = el; place(el, p, false); } }
  scan();
}

// ---------------------------------------------------------------- highlighted words, without touching the page
function highlight(h) {
  if (!globalThis.CSS?.highlights) return;
  for (const l of ['strong', 'medium', 'faint']) CSS.highlights.delete('sg-' + l);
  if (!h?.el || !h.phrase) return;
  const walker = document.createTreeWalker(h.el, NodeFilter.SHOW_TEXT); const nodes = []; let all = '', n;
  while ((n = walker.nextNode())) { nodes.push([n, all.length]); all += n.data; }
  const norm = s => s.replace(/\s+/g, ' ');
  let i = all.indexOf(h.phrase); if (i < 0) i = norm(all).indexOf(norm(h.phrase)); if (i < 0) return;
  const at = pos => { for (let k = nodes.length - 1; k >= 0; k--) if (nodes[k][1] <= pos) return [nodes[k][0], Math.min(pos - nodes[k][1], nodes[k][0].length)]; return null; };
  const a = at(i), b = at(i + h.phrase.length); if (!a || !b) return;
  const r = new Range(); r.setStart(...a); r.setEnd(...b);
  CSS.highlights.set('sg-' + h.level, new Highlight(r));
}

// ---------------------------------------------------------------- opened from listening ("Take another look")
function openWhenFound(key) {
  let tries = 0;
  const t = setInterval(() => {
    const p = S.posts.get(key);
    if (p?.el?.isConnected && p.el.querySelector('.sg-mark')) { clearInterval(t); chrome.storage.local.remove('openKey'); p.el.scrollIntoView({ block: 'center' }); setTimeout(() => openPod(p, p.el, { how: 'listen' }), 500); }
    else if (++tries > 40) clearInterval(t);
  }, 500);
}

// ---------------------------------------------------------------- the pause before reposting a post with cues you haven't opened
const ORDER = ['claim', 'media', 'tone', 'source', 'spread'], RANK = ['faint', 'medium', 'strong'];
function onAction(ev) {
  const { action, postId } = ev.detail || {}; if (!settings.on || !/^(repost|share)$/.test(action)) return;
  const p = S.posts.get(`${A.platform}:${postId}`); if (!p?.signal?.flag || S.opened.has(p.id) || p._paused) return;
  ev.preventDefault(); p._paused = true; closeDetail(true); log('pause_shown', { post: p.id, layer: 'pause' });
  const cats = ORDER.map(id => p.signal.cats.find(c => c.id === id)), stood = cats.filter(c => c.cues.length);
  const box = document.createElement('div'); box.className = 'sg-pause sg-x';
  box.innerHTML = `<div class="pz-in"><div class="pz-h">${logoMark(26, 4)}<span>Before you ${action === 'share' ? 'share' : 'repost'}</span></div>
    <b class="pz-t">${stood.length} of 5 stood out on this post</b>
    <div class="pz-m">${cats.map(c => `<span title="${esc(c.name)}">${dots(c.id, 20, '#FFFFFF', { frame: 3, rest: c.cues.length ? '#3A3A3A' : '#2E2E2E' })}</span>`).join('')}</div></div>
    <div class="pz-b"><button class="pz-look">Look first</button><button class="pz-any"><svg viewBox="0 0 24 24"><path d="M4 9V7.5A2.5 2.5 0 0 1 6.5 5H18l-3-3M20 15v1.5a2.5 2.5 0 0 1-2.5 2.5H6l3 3"/></svg>${action === 'share' ? 'Share' : 'Repost'} anyway</button></div>
    <small>You decide. Signal never blocks.</small>`;
  document.body.appendChild(box);
  const btn = A.actionEl(p.el, action), br = (btn || p.el).getBoundingClientRect(), W = 340;
  box.style.left = Math.max(8, Math.min(innerWidth - W - 8, br.left + br.width / 2 - 40)) + scrollX + 'px'; box.style.top = (br.top + scrollY - 10) + 'px'; box.style.transform = 'translateY(-100%)';
  box.querySelectorAll('.pz-m svg').forEach((s, i) => setTimeout(() => play(s), 120 + i * 90));
  const done = how => { document.removeEventListener('pointerdown', outside, true); log('pause_' + how, { post: p.id, layer: 'pause' }); box.remove(); setTimeout(() => { p._paused = false; }, 400); };
  const outside = e => { if (!box.contains(e.target)) done('dismiss'); };
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  box.querySelector('.pz-look').onclick = () => { done('read_first'); openPod(p, p.el, { how: 'pause', list: true }); };
  box.querySelector('.pz-any').onclick = () => { done('repost'); S.opened.add(p.id); dispatchEvent(new CustomEvent('signal:proceed', { detail: { postId, action } })); };
}

// ---------------------------------------------------------------- the helper isn't running
let told = false;
function noHelper() {
  if (told || !helper) return; told = true; helper = false;
  const t = document.createElement('div'); t.className = 'sg-x sg-toast';
  t.innerHTML = `<span class="sg-tl">${dots('logo', 16, '#FFFFFF', { frame: 4 })}</span><span><b>Signal’s helper isn’t running</b><small>Open Terminal in the Signal folder and run <code>npm start</code>, then reload this page.</small></span><button aria-label="Close">×</button>`;
  document.body.appendChild(t); t.querySelector('button').onclick = () => t.remove(); setTimeout(() => t.remove(), 14000);
}
