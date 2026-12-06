// On X and Instagram, the narrative scroll and the Atlas open full-screen over the page, exactly as in the study:
// the extension's own page (atlas/), in a frame, with data from Signal's helper on this computer.
import { S, postInfo, log } from './state.js';
export function openStory(st, id) { show(`story=${encodeURIComponent(st.id)}&at=${encodeURIComponent(id)}`); }
export function openMap(st, id) {
  // a post you saw on X or Instagram (not the one open): open it where it lives
  if (id && S.posts.has(id) && id !== S.last && postInfo(id).url) { window.open(postInfo(id).url, '_blank', 'noopener'); return; }
  log('map_open', { post: S.last, layer: 'map' });
  show('');
}
let frame = null;
function show(params) {
  frame?.remove();
  const f = frame = document.createElement('iframe');
  f.className = 'sg-x sg-frame'; f.title = 'Signal Atlas';
  f.src = chrome.runtime.getURL('atlas/index.html') + `?embed=1&atlas=${encodeURIComponent(S.last || '')}${params ? '&' + params : ''}`;
  document.body.appendChild(f); document.documentElement.classList.add('sg-framed');
  f.onload = () => { f.classList.add('in'); f.focus(); };
}
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow || e.data?.signal !== 'close') return;
  const f = frame; frame = null; f.classList.remove('in'); document.documentElement.classList.remove('sg-framed');
  setTimeout(() => f.remove(), 260);
});
