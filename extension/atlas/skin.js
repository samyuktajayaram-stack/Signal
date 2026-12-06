// The surface Signal sits on. 'x' is the page as written in index.html; 'instagram' swaps in an Instagram-style
// web layout (left rail, stories, a single column of square posts, suggestions). Signal's layers are the same on both.
import { S } from './state.js';
import { hue } from './state.js';
import { esc } from './pods.js';

const IG_ICON = {
  home: '<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  explore: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>', reels: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M3 8h18M8 3l3 5M14 3l3 5M10 11.5v5l4.5-2.5z"/>',
  messages: '<path d="M21 3 3 10l7 3 3 7z"/><path d="m10 13 4-4"/>', heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
  create: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M12 8v8M8 12h8"/>', more: '<path d="M4 7h16M4 12h16M4 17h16"/>'
};
const ic = k => `<svg viewBox="0 0 24 24">${IG_ICON[k]}</svg>`;
const STORY_NAMES = ['lena.m', 'outdoors.kai', 'mira.cooks', 'dev_ari', 'sam.draws', 'ny.weather', 'joon', 'tessa.r'];
const SUGGEST = [['harbor.daily', 'Followed by ny.weather'], ['the.long.read', 'Suggested for you'], ['cedar.finch', 'Followed by mira.cooks'], ['field.notes', 'New to Instagram'], ['studio.ten', 'Suggested for you']];

export const isIG = () => S.platform === 'instagram';
export function applySkin() {
  if (!isIG()) return;
  document.body.classList.add('ig');
  document.title = 'Signal · simulated feed (Instagram)';
  const nav = document.querySelector('.nav');
  nav.innerHTML = `<div class="logo ig-word" aria-hidden="true">Instagram</div>` +
    [['home', 'Home', 1], ['search', 'Search'], ['explore', 'Explore'], ['reels', 'Reels'], ['messages', 'Messages'], ['heart', 'Notifications'], ['create', 'Create']].map(([k, n, on]) => `<a class="${on ? 'on' : ''}">${ic(k)}<span>${n}</span></a>`).join('') +
    `<a><span class="me-av">${esc(S.participant.slice(0, 1))}</span><span>Profile</span></a><a class="nav-more">${ic('more')}<span>More</span></a>`;
  document.querySelector('.tabs').outerHTML = `<header class="stories">${STORY_NAMES.map(n => `<div class="story"><span class="ring"><span class="sav" style="background:hsl(${hue(n)} 30% 42%)">${esc(n[0].toUpperCase())}</span></span><small>${esc(n)}</small></div>`).join('')}</header>`;
  document.querySelector('.side').innerHTML = `<div class="me"><span class="sav big" style="background:#3A3A3F">${esc(S.participant.slice(0, 1))}</span><div><b>${esc(S.participant.toLowerCase())}</b><small>Study participant</small></div><span class="link">Switch</span></div>
    <div class="sugg-h"><b>Suggested for you</b><span>See all</span></div>
    ${SUGGEST.map(([n, why]) => `<div class="sugg"><span class="sav" style="background:hsl(${hue(n)} 30% 42%)">${esc(n[0].toUpperCase())}</span><div><b>${esc(n)}</b><small>${esc(why)}</small></div><span class="link">Follow</span></div>`).join('')}
    <p class="ig-foot">About · Help · Press · Privacy · Terms<br>Simulated feed for a research study</p>`;
  document.querySelector('.end').textContent = 'You’ve completely caught up.';
  const pt = document.querySelector('.ptop'); if (pt) pt.innerHTML = `<span class="plogo ig-word">Instagram</span><span class="pright">${ic('heart')}${ic('messages')}</span>`;
  const tb = document.querySelector('.ptabs'); if (tb) tb.innerHTML = ['home', 'search', 'create', 'reels'].map(ic).join('') + `<span class="me-av">${esc(S.participant.slice(0, 1))}</span>`;
}

// one post, drawn like an Instagram feed post; keeps the same hooks (.hd .slot .txt .media .acts .rp .lk) Signal uses
const I = {
  like: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
  reply: '<path d="M20.5 11.5a8.5 8.5 0 1 1-3.3-6.7A8.4 8.4 0 0 1 20.5 11.5z"/><path d="M20.5 20.5l-2.6-3.6"/>',
  repost: '<path d="M4 9V7.5A2.5 2.5 0 0 1 6.5 5H18l-3-3M20 15v1.5a2.5 2.5 0 0 1-2.5 2.5H6l3 3"/>',
  send: '<path d="M21 3 3 10l7 3 3 7z"/><path d="m10 13 4-4"/>', save: '<path d="M6 3h12v18l-6-4-6 4z"/>'
};
const svg = k => `<svg viewBox="0 0 24 24">${I[k]}</svg>`;
export function igPostEl(p, { compact = false, textHTML, fmt }) {
  const el = document.createElement('article');
  el.className = 'post ig'; el.dataset.id = p.id;
  const imgs = (p.images || []).slice(0, 4), m = p.metrics || {};
  const handle = (p.handle || '').replace(/^@/, '') || (p.name || 'user').toLowerCase().replace(/\s+/g, '.');
  const media = imgs.length
    ? `<div class="media ig-media n1"><img src="/${imgs[0]}" alt="" loading="lazy">${imgs.length > 1 ? `<div class="ig-dots">${imgs.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</div>`
    : `<div class="media ig-media n1 card" style="background:linear-gradient(160deg,hsl(${hue(handle)} 28% 26%),hsl(${(hue(handle) + 40) % 360} 30% 14%))"><p>${esc(p.text.length > 220 ? p.text.slice(0, 217) + '…' : p.text)}</p></div>`;
  el.innerHTML = `<div class="body">
    <div class="hd"><span class="ring"><span class="av" style="background:hsl(${hue(p.handle || p.name)} 28% 38%)">${esc((p.name || '?').trim()[0] || '?')}</span></span><b>${esc(handle)}</b><span class="h">· ${esc(p.date)}</span><span class="sp"></span><span class="slot"></span><span class="more">···</span></div>
    ${media}
    ${compact || !p.metrics ? '' : `<div class="acts">
      <button class="lk ${S.liked.has(p.id) ? 'on' : ''}" aria-label="Like">${svg('like')}<span hidden>${fmt(m.likes)}</span></button>
      <button class="rr" aria-label="Comment">${svg('reply')}</button>
      <button class="rp ${S.reposted.has(p.id) ? 'on' : ''}" aria-label="Repost">${svg('repost')}<span hidden>${fmt(m.reposts)}</span></button>
      <button class="sh" aria-label="Share">${svg('send')}</button>
      <span class="right"><button aria-label="Save">${svg('save')}</button></span></div>
    <div class="likes">${(m.likes || 0).toLocaleString('en-US')} likes</div>`}
    <div class="igcap"><b>${esc(handle)}</b> <span class="txt">${textHTML(p.text)}</span></div>
    ${compact || !p.metrics ? '' : `<div class="cmts">View all ${(m.replies || 0).toLocaleString('en-US')} comments</div>`}
  </div>`;
  return el;
}
