// Opens the Atlas full-page. ?atlas=<platform:id> places a post the extension saw among the noted posts.
import { S } from './state.js';
import { openMap } from './story.js';
const data = await (await fetch('/api/atlas')).json();
S.data = { posts: data.posts, stories: data.stories, points: data.points };
window.SIGNAL_MAP = data.map;
const key = new URLSearchParams(location.search).get('atlas');
let me = null;
if (key) { try { const r = await fetch('/api/live/post?key=' + encodeURIComponent(key)); if (r.ok) me = await r.json(); } catch {} }
if (me) { S.data.points.push([me.id, me.x, me.y, null, me.region, 1, me.img]); data.map.text[me.id] = me.text; }
const ov = document.getElementById('sg-overlay'), again = document.getElementById('again');
const open = () => { again.hidden = true; openMap(null, me ? me.id : null); };
new MutationObserver(() => { if (ov.hidden) again.hidden = false; }).observe(ov, { attributes: true, attributeFilter: ['hidden'] });
document.getElementById('re').onclick = open;
open();
