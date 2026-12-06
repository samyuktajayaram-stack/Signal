// Signal on X and Instagram · the small shared state the v20 pod reads (the simulated feed has a bigger one).
export const S = { opened: new Set(), posts: new Map(), refs: new Map(), current: null, last: null };
export const LEVEL_WORD = { strong: 'Strong', medium: 'Medium', faint: 'Faint' };
export const byId = id => S.posts.get(id) || null;
export function log() {} // Signal keeps no log of your browsing
// any post Signal points to: a post you scrolled past, or a post that got a Community Note
export function postInfo(id) {
  const p = byId(id); if (p) return { id, name: p.name, handle: p.handle, date: p.date, text: p.text, img: p.images?.[0] || null, url: p.url };
  const r = S.refs.get(id) || {};
  return { id, name: r.name || 'Post', handle: r.handle || '', date: r.date || '', text: r.text || '', note: r.note || '', img: r.img || null, url: r.url || null, noted: !!r.noted };
}
export const storyOf = p => p?.signal?.narrative || null;
// the narrative's scroll holds the open post and its nearest noted posts
export function storyHas(id) {
  const p = byId(S.last), st = storyOf(p);
  return st && (id === S.last || (st.near || []).includes(id)) ? st : null;
}
