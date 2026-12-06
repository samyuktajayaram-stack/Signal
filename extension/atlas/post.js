// One post, drawn like the X timeline. Signal's pieces are added by app.js.
import { esc } from './pods.js';
import { fmt, hue, S } from './state.js';
import { isIG, igPostEl } from './skin.js';

const I = {
  reply: '<path d="M4 12a8 7 0 0 1 8-7h0a8 7 0 0 1 0 14H8l-4 3v-4.5A7 7 0 0 1 4 12z"/>',
  repost: '<path d="M4 9V7.5A2.5 2.5 0 0 1 6.5 5H18l-3-3M20 15v1.5a2.5 2.5 0 0 1-2.5 2.5H6l3 3"/>',
  like: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"/>',
  views: '<path d="M5 20V12M10 20V6M15 20v-9M20 20V9"/>',
  save: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5M5 14v5h14v-5"/>'
};
const svg = k => `<svg viewBox="0 0 24 24">${I[k]}</svg>`;
const VER = '<svg class="ver" viewBox="0 0 24 24"><path fill="#E7E9EA" d="M22.5 12.5c0-1.6-.9-3-2.2-3.6.5-1.4.2-3-.9-4.1s-2.7-1.4-4.1-.9C14.7 2.6 13.4 1.7 12 1.7S9.3 2.6 8.7 3.9c-1.4-.5-3-.2-4.1.9s-1.4 2.7-.9 4.1C2.4 9.5 1.5 10.9 1.5 12.5s.9 3 2.2 3.6c-.5 1.4-.2 3 .9 4.1s2.7 1.4 4.1.9c.6 1.3 2 2.2 3.5 2.2s2.9-.9 3.5-2.2c1.4.5 3 .2 4.1-.9s1.4-2.7.9-4.1c1.3-.6 2.2-2 2.2-3.6z"/><path d="M8 12.5l2.8 2.8L16.5 9.6" fill="none" stroke="#000" stroke-width="2"/></svg>';

export function textHTML(text, mark = null) {
  if (!mark || !mark.phrase) return esc(text);
  const i = text.indexOf(mark.phrase); if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + `<mark class="sg-u ${mark.level}">${esc(mark.phrase)}</mark>` + esc(text.slice(i + mark.phrase.length));
}

export function postEl(p, { compact = false } = {}) {
  if (isIG()) return igPostEl(p, { compact, textHTML, fmt });
  const el = document.createElement('article');
  el.className = 'post'; el.dataset.id = p.id;
  const imgs = (p.images || []).slice(0, 4);
  const m = p.metrics || {};
  el.innerHTML = `
    <div class="av" style="background:hsl(${hue(p.handle || p.name)} 28% 38%)">${esc((p.name || '?').trim()[0] || '?')}</div>
    <div class="body">
      <div class="hd"><b>${esc(p.name)}</b>${p.verified ? VER : ''}<span class="h">${esc(p.handle)} · ${esc(p.date)}</span><span class="sp"></span><span class="slot"></span><span class="more">···</span></div>
      <div class="txt">${textHTML(p.text)}</div>
      ${imgs.length ? `<div class="media n${imgs.length}">${imgs.map(s => `<img src="${/^(https?:|data:)/.test(s) ? s : '/' + s}" alt="" loading="lazy">`).join('')}</div>` : ''}
      ${compact || !p.metrics ? '' : `<div class="acts">
        <button class="rr">${svg('reply')}<span>${fmt(m.replies)}</span></button>
        <button class="rp ${S.reposted.has(p.id) ? 'on' : ''}" aria-label="Repost">${svg('repost')}<span>${fmt(m.reposts + (S.reposted.has(p.id) ? 1 : 0))}</span></button>
        <button class="lk ${S.liked.has(p.id) ? 'on' : ''}" aria-label="Like">${svg('like')}<span>${fmt(m.likes + (S.liked.has(p.id) ? 1 : 0))}</span></button>
        <button class="vw">${svg('views')}<span>${fmt(m.views)}</span></button>
        <span class="right"><button>${svg('save')}</button><button>${svg('share')}</button></span></div>`}
    </div>`;
  return el;
}
export function setReposted(el, p, on) { const b = el.querySelector('.rp'); if (!b) return; b.classList.toggle('on', on); b.querySelector('span').textContent = fmt(p.metrics.reposts + (on ? 1 : 0)); }
