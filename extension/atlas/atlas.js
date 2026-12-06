// The Atlas and the narrative scroll: the study's own code (story.js), full-screen.
// Opened by the extension over X or Instagram (?embed=1, in a frame), or by the helper at http://localhost:5190/atlas.
//   ?atlas=<platform:id>             the Atlas, with a post you saw placed among the noted posts
//   ?story=<narrative>&at=<post id>   that narrative's scroll, starting at a post (the post you saw comes first)
import { S } from './state.js';
import { openMap, openStory, regionStory, mapData } from './story.js';
const API = location.protocol === 'chrome-extension:' ? 'http://localhost:5190' : '';
const q = new URLSearchParams(location.search), embed = q.has('embed');
const ov = document.getElementById('sg-overlay'), again = document.getElementById('again');
let data;
try { data = await (await fetch(API + '/api/atlas', { headers: { 'x-signal': '1' } })).json(); }
catch { again.hidden = false; again.querySelector('div').innerHTML = 'Signal’s helper isn’t running.<br>In Terminal, in the Signal folder: npm start'; throw new Error('helper'); }
if (API) for (const p of data.points) if (p[6]) p[6] = API + p[6];
S.data = { posts: data.posts, stories: data.stories, points: data.points };
window.SIGNAL_MAP = data.map;
const key = q.get('atlas');
let me = null;
if (key) { try { const r = await fetch(API + '/api/live/post?key=' + encodeURIComponent(key)); if (r.ok) me = await r.json(); } catch {} }
if (me) { S.data.points.push([me.id, me.x, me.y, null, me.region, 1, me.img]); data.map.text[me.id] = me.text; data.map.when[me.id] = ''; }

function open() {
  again.hidden = true;
  const sid = q.get('story'), M = data.map, r = sid && (M.regions || []).find(x => x.id === sid);
  if (r) {
    const st = regionStory(r, M);
    if (me && me.region === r.id) { st.members = st.members.filter(m => m.id !== me.id); st.members.unshift({ id: me.id, feed: false, name: me.name, handle: me.handle, date: '', text: me.text, images: me.img ? [me.img] : [] }); }
    openStory(st, q.get('at') || me?.id || st.members[0]?.id);
  } else openMap(null, me ? me.id : null);
}
// closing: in a frame, hand back to the page; on its own, offer to open it again
let closeT = 0;
new MutationObserver(() => {
  clearTimeout(closeT);
  if (!ov.hidden) return;
  closeT = setTimeout(() => { if (!ov.hidden) return; if (embed) parent.postMessage({ signal: 'close' }, '*'); else again.hidden = false; }, 500); // the scroll hands over to the Atlas in between
}).observe(ov, { attributes: true, attributeFilter: ['hidden'] });
document.getElementById('re').onclick = () => { q.delete('story'); open(); };
if (embed) { document.documentElement.classList.add('embed'); addEventListener('keydown', e => { if (e.key === 'Escape' && ov.hidden) parent.postMessage({ signal: 'close' }, '*'); }); }
open();
