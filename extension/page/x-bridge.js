// Signal · page bridge for x.com (runs in the page's own context, before X's code).
// X's web app loads posts as JSON from its own servers. This script reads those responses as they arrive,
// so Signal knows what the page itself knows but doesn't show in the feed: when an account joined, its
// follower and post counts, the replies under a post, and full image URLs.
// It makes no requests of its own, changes nothing, and only passes data to Signal inside this tab.
(() => {
  if (window.__signalBridge) return;
  window.__signalBridge = true;
  const WANT = /\/i\/api\/graphql\/[^/]+\/(ExplorePage|ExploreSidebar|GenericTimelineById|HomeTimeline|HomeLatestTimeline|TweetDetail|TweetResultByRestId|UserTweets|UserTweetsAndReplies|UserMedia|SearchTimeline|ListLatestTweetsTimeline|Bookmarks|Likes|CommunityTweetsTimeline|ExploreTimeline|GenericTimelineById)/;

  const pick = (o, ...keys) => { for (const k of keys) { const v = k.split('.').reduce((x, y) => x == null ? x : x[y], o); if (v != null) return v; } return null; };
  function user(u) {
    if (!u || !u.rest_id) return null;
    const L = u.legacy || {}, C = u.core || {};
    return {
      id: u.rest_id,
      handle: '@' + (C.screen_name || L.screen_name || ''),
      name: C.name || L.name || '',
      created_at: C.created_at || L.created_at || null,
      followers: pick(L, 'followers_count') ?? pick(u, 'relationship_counts.followers'),
      following: pick(L, 'friends_count'),
      statuses: pick(L, 'statuses_count'),
      verified: !!(u.is_blue_verified || L.verified),
      verified_type: u.verification?.verified_type || L.verified_type || '',
      protected: !!(L.protected || u.privacy?.protected),
      location: (u.location?.location || L.location || '').slice(0, 80),
      following: !!(u.relationship_perspectives?.following ?? L.following),
      bio: (u.profile_bio?.description || L.description || '').slice(0, 200)
    };
  }
  function tweet(t) {
    if (!t) return null;
    if (t.__typename === 'TweetWithVisibilityResults') t = t.tweet;
    if (!t || !t.legacy || !t.rest_id) return null;
    const L = t.legacy;
    const u = user(t.core?.user_results?.result);
    const media = (L.extended_entities?.media || L.entities?.media || []).map(m => ({
      type: m.type, url: m.media_url_https, alt: m.ext_alt_text || '',
      // a video's still frame is in media_url_https; we never download video
    }));
    const text = t.note_tweet?.note_tweet_results?.result?.text || L.full_text || '';
    return {
      id: t.rest_id, text, created_at: L.created_at, lang: L.lang,
      author: u, reply_to: L.in_reply_to_status_id_str || null, conversation: L.conversation_id_str || null,
      replies: L.reply_count, reposts: L.retweet_count, likes: L.favorite_count, quotes: L.quote_count, bookmarks: L.bookmark_count,
      views: t.views?.count ? Number(t.views.count) : null,
      media, links: (L.entities?.urls || []).map(u => u.expanded_url).filter(Boolean),
      quoted: t.quoted_status_result?.result?.rest_id || null,
      repost_of: L.retweeted_status_result?.result?.rest_id || null
    };
  }
  // X's trends ("Trending in <place>"), from the Explore page and the sidebar
  function trend(n) {
    const name = n.name || n.trend?.name; if (!name) return null;
    const meta = n.trend_metadata || n.trend?.trend_metadata || {};
    return { name: String(name).slice(0, 80), context: String(meta.domain_context || '').slice(0, 80), posts: String(meta.meta_description || '').slice(0, 40) };
  }
  function walk(node, out, depth = 0, trends = null) {
    if (!node || typeof node !== 'object' || depth > 40) return;
    if (trends && (node.__typename === 'TimelineTrend' || node.itemType === 'TimelineTrend')) { const t = trend(node); if (t) trends.push(t); }
    if (Array.isArray(node)) { for (const x of node) walk(x, out, depth + 1, trends); return; }
    if ((node.__typename === 'Tweet' || node.__typename === 'TweetWithVisibilityResults' || (node.rest_id && node.legacy && typeof node.legacy.full_text === 'string')) && (node.legacy || node.tweet)) {
      const t = tweet(node); if (t) out.push(t);
      // keep walking: quoted and reposted tweets sit inside
    }
    for (const k in node) if (node[k] && typeof node[k] === 'object') walk(node[k], out, depth + 1, trends);
  }
  // Keep recent posts so Signal can catch up if it starts after the first data arrived.
  const kept = new Map();
  function handle(url, json) {
    try {
      const out = [], trends = []; walk(json, out, 0, trends);
      const op = (url.match(WANT) || [])[1] || '';
      if (trends.length) window.postMessage({ source: 'signal-bridge', kind: 'trends', trends: trends.slice(0, 40) }, location.origin);
      // posts loaded by the "Following" tab come from accounts you follow
      if (op === 'HomeLatestTimeline') for (const t of out) if (t.author) t.author.following = true;
      if (!out.length) return;
      const seen = new Set(); const tweets = out.filter(t => !seen.has(t.id) && seen.add(t.id));
      for (const t of tweets) { kept.delete(t.id); kept.set(t.id, t); }
      while (kept.size > 3000) kept.delete(kept.keys().next().value);
      window.postMessage({ source: 'signal-bridge', kind: 'tweets', op, tweets }, location.origin);
    } catch {}
  }
  window.addEventListener('message', e => {
    if (e.source === window && e.data && e.data.source === 'signal-adapter' && e.data.kind === 'hello' && kept.size)
      window.postMessage({ source: 'signal-bridge', kind: 'tweets', op: 'replay', tweets: [...kept.values()] }, location.origin);
  });

  // fetch
  const ofetch = window.fetch;
  window.fetch = function (input, init) {
    const p = ofetch.apply(this, arguments);
    try {
      const url = typeof input === 'string' ? input : input?.url || '';
      if (WANT.test(url)) p.then(r => r.clone().json().then(j => handle(url, j)).catch(() => {})).catch(() => {});
    } catch {}
    return p;
  };
  // XMLHttpRequest
  const XO = XMLHttpRequest.prototype.open, XS = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, url) { this.__signalUrl = String(url || ''); return XO.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (WANT.test(this.__signalUrl || '')) this.addEventListener('load', () => {
      try { const j = this.responseType === 'json' ? this.response : JSON.parse(this.responseText); handle(this.__signalUrl, j); } catch {}
    });
    return XS.apply(this, arguments);
  };
})();
