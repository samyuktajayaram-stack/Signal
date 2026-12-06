// Signal on X and Instagram · the small shared state the v20 pod reads (the simulated feed has a bigger one).
export const S = { opened: new Set(), posts: new Map(), refs: new Map() };
export const LEVEL_WORD = { strong: 'Strong', medium: 'Medium', faint: 'Faint' };
export const byId = id => S.posts.get(id) || null;
export function log(type, data) { try { chrome.runtime.sendMessage({ type: 'signal-log', event: { type, ...data, t: Date.now() } }); } catch {} }
// any post Signal points to: a post you scrolled past, or a post that got a Community Note
export function postInfo(id) {
  const p = byId(id); if (p) return { id, name: p.name, handle: p.handle, date: p.date, text: p.text, img: p.images?.[0] || null, url: p.url };
  const r = S.refs.get(id) || {};
  return { id, name: r.name || 'Post', handle: r.handle || '', date: r.date || '', text: r.text || '', note: r.note || '', img: r.img || null, url: r.url || null, noted: !!r.noted };
}
export const storyOf = p => p?.signal?.narrative || null;
export const storyHas = () => null; // on a real site a narrative opens on the Atlas, not in a scroll
