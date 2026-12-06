// Signal · adapter for instagram.com. Everything that depends on Instagram's page structure lives in this file.
// Instagram's class names are machine-made and change often, so this reads only what is stable: <article> for a
// post, links to /p/ or /reel/ for its id, the header's profile link for the account, <time>, and the pictures.
// If something can't be found it returns null, and Signal shows nothing for that part rather than guessing.
(function () {
  const A = (window.CueLayerAdapters = window.CueLayerAdapters || {});
  const CODE = /\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})/;
  const BAD = /^(more|less|see translation|follow|following|verified|original audio|sponsored|liked by|view all|\d[\d,.]*\s*(likes?|comments?|views?))\b/i;

  const largest = img => {
    const set = (img.getAttribute('srcset') || '').split(',').map(s => s.trim().split(/\s+/)).filter(x => x[0]);
    if (!set.length) return img.currentSrc || img.src;
    return set.sort((a, b) => (parseInt(b[1]) || 0) - (parseInt(a[1]) || 0))[0][0];
  };
  const header = el => el.querySelector('header');
  const handleOf = el => {
    const h = header(el); if (!h) return '';
    const a = [...h.querySelectorAll('a[href^="/"]')].find(a => /^\/[A-Za-z0-9._]{1,30}\/?$/.test(a.getAttribute('href')) && a.textContent.trim());
    return a ? a.textContent.trim() : '';
  };

  A.instagram = {
    name: 'instagram',
    platform: 'instagram',
    matches() { return /(^|\.)instagram\.com$/.test(location.hostname); },
    observeRoot() { return document.querySelector('main') || document.body; },
    column(el) { return el; },
    posts(root) { return [...(root || document).querySelectorAll('article')].filter(a => !a.parentElement?.closest('article')); },
    id(el) {
      for (const a of el.querySelectorAll('a[href]')) { const m = a.getAttribute('href').match(CODE); if (m) return m[1]; }
      const m = location.pathname.match(CODE); return m ? m[1] : null;
    },
    // the caption: the longest run of words in the post that isn't the header, a button or a count
    textEl(el) {
      const h = header(el), handle = handleOf(el);
      const c = [...el.querySelectorAll('h1, span[dir="auto"], div[dir="auto"]')]
        .filter(n => !(h && h.contains(n)) && !n.closest('button, [role="button"], a') && n.children.length < 40)
        .map(n => [n, n.innerText.trim()]).filter(([, t]) => t && t !== handle && !BAD.test(t) && t.length > 3);
      c.sort((a, b) => b[1].length - a[1].length);
      return c[0]?.[0] || null;
    },
    mediaEl(el) { return el.querySelector('img[srcset], video') || null; },
    // the logo sits in the header row, just before Instagram's "More options" button
    iconSlot(el) {
      const h = header(el); if (!h) return null;
      let slot = h.querySelector('.cl-slot'); if (slot) return slot;
      slot = document.createElement('div'); slot.className = 'cl-slot ig';
      const more = h.querySelector('svg[aria-label="More options"], svg[aria-label="More Options"]');
      const btn = more?.closest('[role="button"], button');
      if (btn?.parentElement) btn.parentElement.insertBefore(slot, btn); else h.appendChild(slot);
      return slot;
    },
    actionEl(el, action) {
      const label = { like: 'Like', share: 'Share', reply: 'Comment', bookmark: 'Save' }[action]; if (!label) return null;
      return el.querySelector(`svg[aria-label="${label}"]`)?.closest('[role="button"], button') || null;
    },
    read(el) {
      const id = this.id(el); if (!id) return null;
      const handle = handleOf(el), t = this.textEl(el);
      let text = t ? t.innerText.trim() : '';
      if (handle && text.startsWith(handle)) text = text.slice(handle.length).trim();
      text = text.replace(/\s*…\s*more$/i, '').replace(/\s+more$/i, '');
      const imgs = [...el.querySelectorAll('img')].filter(im => !/profile picture/i.test(im.alt || '') && !(header(el)?.contains(im)) && (im.naturalWidth || im.width || 0) >= 150)
        .map(im => ({ url: largest(im), alt: im.alt || '', type: 'photo' }));
      const poster = el.querySelector('video[poster]'); if (!imgs.length && poster) imgs.push({ url: poster.getAttribute('poster'), alt: '', type: 'video' });
      const time = el.querySelector('time[datetime]'), ts = time ? Date.parse(time.getAttribute('datetime')) : null;
      const kind = el.querySelector('a[href*="/reel/"]') || /\/reels?\//.test(location.pathname) ? 'reel' : 'p';
      return {
        id, platform: 'instagram', url: `https://www.instagram.com/${kind}/${id}/`,
        text, images: imgs.filter((x, i, a) => a.findIndex(y => y.url === x.url) === i).slice(0, 4),
        handle: handle ? '@' + handle : '', name: handle, verified: !!header(el)?.querySelector('svg[aria-label="Verified"]'),
        ts, date: ts ? new Date(ts).toISOString().slice(0, 10) : '', account_age_days: null
      };
    }
  };

  // ask Signal before sharing a post (Signal may pause first; see ui/main.js)
  let bypass = null;
  document.addEventListener('click', e => {
    const b = e.target.closest('[role="button"], button'); if (!b || e.target.closest('.sg-x, .sg-pod, .sg-mark')) return;
    const art = b.closest('article'); if (!art || !b.querySelector('svg[aria-label="Share"]')) return;
    if (bypass === b) { bypass = null; return; }
    const postId = A.instagram.id(art); if (!postId) return;
    const ev = new CustomEvent('feedline:action', { cancelable: true, detail: { action: 'share', postId } });
    if (!window.dispatchEvent(ev)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('signal:proceed', e => {
    const { postId } = e.detail || {}; const art = A.instagram.posts(document).find(a => A.instagram.id(a) === postId); if (!art) return;
    const b = A.instagram.actionEl(art, 'share'); if (b) { bypass = b; b.click(); }
  });
})();
