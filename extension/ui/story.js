// On a real site, a post Signal points to opens where it lives (X, Instagram, or the noted post on X), and a
// narrative opens on the Atlas, served by Signal's helper on this computer.
import { S, postInfo, log } from './state.js';
export function openStory(st, id) { return openMap(st, id); }
export function openMap(st, id) {
  const here = S.posts.has(id) && S.current === id;
  const info = postInfo(id);
  if (!here && info.url) { window.open(info.url, '_blank', 'noopener'); return; }
  const key = S.current || id;
  log('map_open', { post: key, layer: 'map', value: st?.id || null });
  chrome.runtime.sendMessage({ type: 'signal-open', url: `http://localhost:5190/?atlas=${encodeURIComponent(key)}` });
}
