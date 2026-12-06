// Signal · adapter for x.com (from Signal 0.5). Everything that depends on X's page structure lives in this file,
// so when X changes its layout only this file needs fixing. If something can't be found, return null:
// Signal then shows nothing for that part rather than guessing.
(function () {
  const A = (window.CueLayerAdapters = window.CueLayerAdapters || {});
  const DAY = 864e5;

  // ---- data the page already loaded (from page/x-bridge.js) ----
  const tweets = new Map();        // id -> tweet from X's own JSON
  const repliesOf = new Map();     // id -> Set(reply ids)
  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.source !== 'signal-bridge') return;
    if (e.data.kind === 'trends') { try { chrome.runtime.sendMessage({ type: 'signal-trends', trends: e.data.trends }); } catch {} return; }
    if (e.data.kind !== 'tweets') return;
    const changed = new Set();
    for (const t of e.data.tweets || []) {
      const had = tweets.get(t.id);
      tweets.set(t.id, { ...(had || {}), ...t });
      if (!had) changed.add(t.id);
      if (t.reply_to) { (repliesOf.get(t.reply_to) || repliesOf.set(t.reply_to, new Set()).get(t.reply_to)).add(t.id); changed.add(t.reply_to); }
    }
    if (changed.size) window.dispatchEvent(new CustomEvent('signal:data', { detail: { ids: [...changed] } }));
  });

  window.postMessage({ source: 'signal-adapter', kind: 'hello' }, location.origin); // ask the bridge for anything it saw before we started

  const STATUS = /\/status\/(\d+)/;
  const inQuote = (node, art) => { const q = node.closest('div[role="link"]'); return q && art.contains(q) && q !== art; };
  const own = (art, sel) => [...art.querySelectorAll(sel)].find(n => n.closest('article') === art && !inQuote(n, art)) || null;
  const ageDays = (created, at) => created ? Math.max(0, Math.floor(((at || Date.now()) - Date.parse(created)) / DAY)) : null;

  A.x = {
    name: 'x',
    platform: 'x',
    matches() { return /(^|\.)(x|twitter)\.com$/.test(location.hostname); },
    observeRoot() { return document.querySelector('main') || document.body; },
    column() { return document.querySelector('[data-testid="primaryColumn"]') || document.querySelector('main'); },
    posts(root) { return [...(root || document).querySelectorAll('article[data-testid="tweet"]')]; },
    id(el) {
      const t = own(el, 'a[href*="/status/"] time');
      const a = t ? t.closest('a') : own(el, 'a[href*="/status/"]');
      const m = a && a.getAttribute('href').match(STATUS);
      if (m) return m[1];
      // the focal post on a post page has no time link: take the id from the address
      const p = location.pathname.match(STATUS);
      return p && el.closest('[data-testid="cellInnerDiv"]') && !el.querySelector('a[href*="/status/"] time') ? p[1] : null;
    },
    textEl(el) { return own(el, '[data-testid="tweetText"]'); },
    mediaEl(el) { return own(el, '[data-testid="tweetPhoto"]') || own(el, '[data-testid="videoPlayer"]') || own(el, '[data-testid="card.layoutLarge.media"]'); },
    handleEl(el) {
      const box = own(el, '[data-testid="User-Name"]'); if (!box) return null;
      return [...box.querySelectorAll('span')].find(s => /^@\w{1,15}$/.test(s.textContent.trim())) || null;
    },
    iconSlot(el) {
      const caret = own(el, '[data-testid="caret"]');
      if (!caret) return null;
      let slot = caret.parentElement.querySelector(':scope > .cl-slot');
      if (!slot) {
        slot = document.createElement('div'); slot.className = 'cl-slot'; caret.before(slot);
        const row = caret.parentElement; if (getComputedStyle(row).display !== 'flex') { row.style.display = 'flex'; row.style.alignItems = 'center'; }
      }
      return slot;
    },
    stripAnchor(el) { return [...el.querySelectorAll('[role="group"]')].filter(g => g.closest('article') === el && !inQuote(g, el)).pop() || null; },
    actionEl(el, action) {
      const ids = { reply: ['reply'], repost: ['retweet', 'unretweet'], like: ['like', 'unlike'], bookmark: ['bookmark', 'removeBookmark'] }[action];
      if (ids) for (const id of ids) { const b = own(el, `[data-testid="${id}"]`); if (b) return b; }
      if (action === 'share') return [...el.querySelectorAll('[role="group"] button')].find(b => /share/i.test(b.getAttribute('aria-label') || '')) || null;
      return null;
    },
    isDetail(el) { const p = location.pathname.match(STATUS); return !!p && this.id(el) === p[1]; },
    repliesEl() { return null; }, // replies come from the page's data, not the layout
    // Everything Signal needs to analyse one post.
    read(el) {
      const id = this.id(el); if (!id) return null;
      const t = tweets.get(id) || {};
      const textNode = this.textEl(el);
      const time = own(el, 'time');
      const ts = t.created_at ? Date.parse(t.created_at) : time ? Date.parse(time.getAttribute('datetime')) : null;
      const handle = t.author?.handle || this.handleEl(el)?.textContent.trim() || '';
      const imgs = (t.media || []).map(m => ({ url: m.url, alt: m.alt, type: m.type }));
      if (!imgs.length) for (const im of el.querySelectorAll('[data-testid="tweetPhoto"] img')) if (im.closest('article') === el && !inQuote(im, el)) imgs.push({ url: im.src.replace(/name=\w+/, 'name=large'), alt: im.alt && im.alt !== 'Image' ? im.alt : '', type: 'photo' });
      const a = t.author || {};
      const age = ageDays(a.created_at, ts);
      const replies = this.isDetail(el) || repliesOf.has(id) ? [...(repliesOf.get(id) || [])].map(rid => tweets.get(rid)).filter(Boolean).slice(0, 80).map(r => ({
        id: r.id, text: r.text, handle: r.author?.handle || '', account_age_days: ageDays(r.author?.created_at, Date.parse(r.created_at)),
        minutes_after_post: ts && r.created_at ? Math.round((Date.parse(r.created_at) - ts) / 60e3) : null, likes: r.likes
      })) : undefined;
      return {
        id, platform: 'x', url: `https://x.com/${handle.replace(/^@/, '')}/status/${id}`,
        text: t.text || (textNode ? textNode.innerText : ''),
        image: imgs.map(i => i.alt).filter(Boolean).join(' · '), images: imgs.slice(0, 4),
        handle, name: a.name || '', verified: !!a.verified, verified_type: a.verified_type || '', location: a.location || '', following: !!a.following,
        account_created: a.created_at || null, account_age_days: age, followers: a.followers ?? null, following: a.following ?? null,
        posts_per_day: a.statuses != null && age ? +(a.statuses / Math.max(1, age)).toFixed(1) : null,
        ts, date: ts ? new Date(ts).toISOString().slice(0, 10) : '', posted_hours_ago: ts ? Math.max(0, Math.round((Date.now() - ts) / 3600e3)) : null,
        likes: t.likes ?? null, reposts: t.reposts ?? null, views: t.views ?? null, reply_count: t.replies ?? null, quotes: t.quotes ?? null,
        links: t.links || [], reply_to: t.reply_to || null, lang: t.lang || '',
        replies
      };
    }
  };

  // ---- asking Signal before like / repost / reply / share (Signal may pause first; see cue-layer.js) ----
  const ACTION = { reply: 'reply', retweet: 'repost', unretweet: null, like: 'like', unlike: null, bookmark: null };
  let bypass = null;
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-testid], button'); if (!b) return;
    const art = b.closest('article[data-testid="tweet"]'); if (!art || e.target.closest('[data-cl]')) return;
    let action = ACTION[b.dataset.testid];
    if (action === undefined && b.closest('[role="group"]') && /share/i.test(b.getAttribute('aria-label') || '')) action = 'share';
    if (!action) return;
    const postId = A.x.id(art); if (!postId) return;
    if (bypass === b) { bypass = null; return; }
    const ev = new CustomEvent('feedline:action', { cancelable: true, detail: { action, postId } });
    if (!window.dispatchEvent(ev)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('signal:proceed', e => {
    const { postId, action } = e.detail || {};
    const art = A.x.posts(document).find(a => A.x.id(a) === postId); if (!art) return;
    const b = A.x.actionEl(art, action); if (!b) return;
    bypass = b; b.click();
  });
})();
