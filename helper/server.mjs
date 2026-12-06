// Signal · the helper. Runs on your computer while you browse; the browser extension talks only to it.
//
//   npm start            then load the extension (see README.md)
//
// It runs the local models (MiniLM, CLIP and Signal's trained image model), asks Claude when you ask it to
// (your key, in .env), listens for talk about posts you've seen if you turn listening on, shows Signal in the
// macOS menu bar, and serves the Atlas at http://localhost:5190/atlas. It answers only this computer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT } from './lib/util.mjs';
import { hear, warm, lastScore } from './lib/hear.mjs';
import { analyze, check, claudeReady, modelState, seenFlagged, atlasPoint, modelInfo, SEEN, warmModels } from './lib/live.mjs';

const PORT = +process.env.PORT || 5190;
const HOST = process.env.HOST || '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
const LIVE = { on: false, match: null, near: 0, cmds: [], helper: 0 };
const MOUNTS = [['/thumbs/', path.join(ROOT, 'data', 'thumbs')], ['/fonts/', path.join(ROOT, '..', 'extension', 'fonts')], ['/icons/', path.join(ROOT, '..', 'extension', 'icons')], ['/ui/', path.join(ROOT, '..', 'extension', 'ui')], ['/atlas/', path.join(ROOT, '..', 'extension', 'atlas')]];

const send = (res, code, body, type = 'text/plain; charset=utf-8', extra = {}) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...extra }); res.end(body); };
const json = (res, code, o) => send(res, code, JSON.stringify(o), TYPES['.json']);
const readJSON = (req, max = 2e5) => new Promise((ok, no) => { let b = ''; req.on('data', c => { b += c; if (b.length > max) { no(new Error('too big')); req.destroy(); } }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(e); } }); });
// Only Signal itself may ask: requests from this computer that carry Signal's header. A web page can't add that
// header to a request to another site without permission, so no site can spend your Claude key or read results.
const own = req => req.headers['x-signal'] === '1';

// the Atlas: every post that got a Community Note in Signal's library, placed by what it says and shows
let ATLAS = null;
function atlasData() {
  if (ATLAS) return ATLAS;
  const local = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'local.json'), 'utf8'));
  const lib = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'library.json'), 'utf8'));
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'map.json'), 'utf8'));
  const ids = new Set(lib.items.map(x => x.id));
  const thumbs = new Set(fs.readdirSync(path.join(ROOT, 'data', 'thumbs')));
  const points = Object.entries(local.points).filter(([id]) => ids.has(id)).map(([id, p]) => [id, p.p[0], p.p[1], null, p.r, 0, thumbs.has(id + '.jpg') ? `/thumbs/${id}.jpg` : null]);
  return (ATLAS = { posts: [], stories: [], points, map: { regions: map.regions, text: map.text, when: map.when } });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  // ---- the extension
  if (p.startsWith('/api/ext/')) {
    if (!own(req)) return send(res, 403, 'Signal answers only its own extension.');
    if (p === '/api/ext/status') return json(res, 200, { ok: true, models: modelState(), claude: claudeReady(), menubar: Date.now() - LIVE.helper < 3000, listening: LIVE.on, seen: SEEN.size, model: modelInfo() });
    if (p === '/api/ext/warm') { warmModels(); return json(res, 200, { ok: true }); }
    if (req.method === 'POST' && p === '/api/ext/analyze') return readJSON(req).then(b => { if (!b.id || !/^(x|instagram)$/.test(b.platform)) throw new Error('needs platform and id'); return analyze(b); }).then(r => json(res, 200, r), e => json(res, 400, { error: e.message }));
    if (req.method === 'POST' && p === '/api/ext/check') return readJSON(req).then(b => check(String(b.key))).then(r => json(res, 200, r), e => json(res, 400, { error: e.message }));
    return send(res, 404, 'Not found');
  }
  // ---- listening: what was said is matched in memory and dropped; it is never written anywhere
  if (req.method === 'POST' && p === '/api/hear') {
    if (!own(req)) return send(res, 403, 'no');
    return readJSON(req, 2e4).then(async b => {
      const skip = new Set([].concat(b.skip || [])), seen = seenFlagged().filter(k => !skip.has(k));
      const m = await hear(String(b.said || '').slice(0, 1500), seen);
      if (m) { const e = SEEN.get(m.id); if (e) Object.assign(m, { url: e.post.url, name: e.post.author || e.post.handle || '' }); }
      console.log(`Listening · ${seen.length} flagged posts seen${skip.size ? ` (${skip.size} just shown, back in 30 s)` : ''} · ${m ? 'matched a post (' + m.score + ')' : 'no match'}`);
      json(res, 200, { match: m, near: !m && lastScore() >= 0.3 });
    }, e => send(res, 400, e.message));
  }
  if (p === '/api/hear/warm') { warm(); return json(res, 200, { ok: true }); }
  // ---- shared with the menu bar (helper/menubar.py): in memory only
  if (p === '/api/live') {
    if (req.method === 'POST') { if (!own(req)) return send(res, 403, 'no'); return readJSON(req, 4e3).then(d => { for (const k of ['on', 'match', 'near']) if (k in d) LIVE[k] = d[k]; if (!LIVE.on) { LIVE.match = null; LIVE.near = 0; } json(res, 200, { ok: true }); }, e => send(res, 400, e.message)); }
    LIVE.helper = Date.now(); return json(res, 200, { on: LIVE.on, match: LIVE.match, near: !!LIVE.near && Date.now() - LIVE.near < 3000 });
  }
  if (p === '/api/live/cmd') {
    if (req.method === 'POST') return readJSON(req, 1e3).then(c => { LIVE.cmds.push(c); json(res, 200, { ok: true }); }, e => send(res, 400, e.message));
    if (!own(req)) return send(res, 403, 'no');
    return json(res, 200, { cmds: LIVE.cmds.splice(0), menubar: Date.now() - LIVE.helper < 3000 });
  }
  // ---- the Atlas
  if (p === '/api/atlas') return json(res, 200, atlasData());
  if (p === '/api/live/post') { const pt = atlasPoint(String(url.searchParams.get('key') || '')); return pt ? json(res, 200, pt) : json(res, 404, {}); }
  if (p === '/' || p === '/atlas') { res.writeHead(302, { location: '/atlas/' + url.search }); return res.end(); }
  for (const [prefix, dir] of MOUNTS) {
    if (!p.startsWith(prefix)) continue;
    const file = path.join(dir, decodeURIComponent(p.slice(prefix.length)) || 'index.html'); if (!file.startsWith(dir)) return send(res, 403, 'no');
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
  }
  send(res, 404, 'Not found');
}).listen(PORT, HOST, () => {
  console.log(`Signal's helper is running on http://localhost:${PORT}\n  Claude checks: ${claudeReady() ? 'on (key found in .env)' : 'off (add ANTHROPIC_API_KEY to .env to turn them on)'}\n  The Atlas: http://localhost:${PORT}/atlas\nStop with Ctrl+C.`);
  warmModels(); menubar();
}).on('error', e => { console.log(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy: is Signal (or the study feed) already running? Stop it, or run PORT=5191 npm start.` : e.message); process.exit(1); });

// on a Mac, Signal also sits in the menu bar so listening shows up over any app (needs `rumps`, see helper/menubar.py)
function menubar() {
  if (process.platform !== 'darwin' || process.env.NO_MENUBAR) return;
  spawnSync('pkill', ['-f', 'menubar.py']);
  const kid = spawn('python3', [path.join(ROOT, 'menubar.py')], { stdio: ['ignore', 'inherit', 'pipe'], env: { ...process.env, SIGNAL_URL: `http://localhost:${PORT}` } });
  let err = ''; kid.stderr.on('data', d => { err += d; const l = String(d).trim(); if (l && !/rumps missing/.test(l)) console.log('Menu bar: ' + l.split('\n').pop()); });
  kid.on('error', () => console.log('Menu bar: python3 not found, so Signal shows only in Chrome.'));
  kid.on('exit', code => { if (code === 3) console.log('Menu bar: to show Signal in the menu bar, run once:  python3 -m pip install --user "pyobjc-core<12" "pyobjc-framework-Cocoa<12" rumps   then restart.'); else if (code) console.log('Menu bar stopped: ' + err.trim().split('\n').pop()); });
  const end = () => { try { kid.kill(); } catch {} process.exit(); };
  process.on('SIGINT', end); process.on('SIGTERM', end);
}
