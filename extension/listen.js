// Signal · listening (word of mouth). Runs in this tab only while it's open and switched on.
// Speech becomes text in Chrome; the last 30 seconds are sent to Signal's helper on this computer, matched against the
// posts with cues you saw on X and Instagram, and dropped. Nothing said is saved. When something fits, the menu bar
// banner (Mac) or a system notification says so, gently, and never shows the post's words.
import { dots, loop, stop as halt, play } from './ui/dots.js';
const HELPER = 'http://localhost:5190', WINDOW_MS = 30000, GAP_MS = 10000;
const $ = id => document.getElementById(id);
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const L = { on: false, said: [], interim: '', told: new Set(), last: 0, timer: 0, checking: false, rec: null, menubar: false };
const api = (path, body) => fetch(HELPER + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-signal': '1' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const live = d => api('/api/live', d).catch(() => {});

$('lg').innerHTML = dots('logo', 24, '#FFFFFF', { frame: 0 }); play($('lg'), { ms: 150 });
if (!SR) { $('warn').hidden = false; $('warn').textContent = 'This browser can’t turn speech into text. Use Chrome.'; $('go').disabled = true; }
$('no').onclick = () => window.close();
$('go').onclick = () => (L.on ? stop() : start());

async function start() {
  try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); } // asks for the microphone once
  catch { $('warn').hidden = false; $('warn').textContent = 'Signal needs the microphone for this. Allow it in the address bar, then try again.'; return; }
  try { await api('/api/hear/warm'); } catch { $('warn').hidden = false; $('warn').textContent = 'Signal’s helper isn’t running. In Terminal, in the Signal folder: npm start'; return; }
  L.on = true; L.said = []; L.told.clear(); L.last = 0;
  live({ on: true, match: null });
  const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = navigator.language || 'en-US';
  r.onresult = e => { let interim = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) heard(t); else interim += t; } if (interim) heard(interim, true); };
  r.onerror = e => { if (['not-allowed', 'service-not-allowed', 'audio-capture'].includes(e.error)) { stop(); $('warn').hidden = false; $('warn').textContent = 'The microphone stopped (' + e.error + ').'; } };
  r.onend = () => { if (L.on && L.rec === r) try { r.start(); } catch {} };
  L.rec = r; try { r.start(); } catch {}
  L.cmdT = setInterval(commands, 1000);
  view();
}
function stop() {
  L.on = false; L.said = []; const r = L.rec; L.rec = null; try { r?.stop(); } catch {}
  clearInterval(L.cmdT); live({ on: false, match: null }); view();
}
addEventListener('pagehide', () => { if (L.on) navigator.sendBeacon?.(HELPER + '/api/live/cmd', JSON.stringify({ stop: true })); live({ on: false, match: null }); });

function view() {
  const ic = $('lg');
  if (L.on) {
    $('h').textContent = 'Signal is on'; $('p').textContent = 'It speaks up only about posts you’ve seen. Nothing is saved. You can leave this tab in the background.';
    $('ul').hidden = true; $('go').textContent = 'Turn off'; $('go').classList.remove('light'); $('no').hidden = true;
    ic.innerHTML = dots('logo', 24, '#FFFFFF', { frame: 4 });
  } else {
    $('h').textContent = 'Listening is off'; $('p').textContent = 'Turn it on again whenever you like.';
    $('go').textContent = 'Turn on'; $('go').classList.add('light'); $('no').hidden = false; $('no').textContent = 'Close';
    halt(ic); ic.innerHTML = dots('logo', 24, '#FFFFFF', { frame: 4 });
  }
}

function heard(text, interim = false) {
  if (!L.on || !text?.trim()) return;
  const now = Date.now();
  if (interim) L.interim = text; else { L.interim = ''; L.said.push({ t: now, text }); }
  L.said = L.said.filter(x => now - x.t < WINDOW_MS);
  // check while someone is still talking, so the menu bar logo can start moving before anything pops up
  if (!interim) { clearTimeout(L.timer); L.timer = setTimeout(() => { L.timer = 0; check(); }, 150); }
  else if (!L.timer) L.timer = setTimeout(() => { L.timer = 0; check(); }, 400);
}
async function check() { if (L.checking) return; L.checking = true; try { await check1(); } finally { L.checking = false; } }
async function check1() {
  if (!L.on || Date.now() - L.last < GAP_MS) return;
  const said = [...L.said.map(x => x.text), L.interim].filter(Boolean).join('. ');
  let match = null, near = false;
  try { ({ match, near } = await api('/api/hear', { said, skip: [...L.told] })); } catch { return; }
  if (!match && near && L.on) stir();
  if (!match || L.told.has(match.id) || !L.on) return;
  L.told.add(match.id); setTimeout(() => L.told.delete(match.id), 30000); // the same post can come up again after 30 s
  L.last = Date.now(); L.said = []; L.interim = '';
  live({ on: true, match: { id: match.id, name: match.name || '', url: match.url || '', away: true } }); // the menu bar shows its banner
  chrome.storage.local.set({ ['url:' + match.id]: match.url || '' });
  if (!L.menubar) chrome.runtime.sendMessage({ type: 'signal-notify', match });
  setTimeout(() => live({ on: L.on, match: null }), 15000);
}
// talk turned to something Signal might know: the logo moves for a few seconds (here and in the menu bar)
function stir() {
  live({ on: true, near: Date.now() });
  const ic = $('lg');
  if (!ic._stir) { ic.innerHTML = dots('listen', 24, '#FFFFFF', { frame: 5 }); loop(ic); }
  clearTimeout(ic._stir);
  ic._stir = setTimeout(() => { halt(ic); ic.innerHTML = dots('logo', 24, '#FFFFFF', { frame: 4 }); ic._stir = 0; }, 3000);
}
// the menu bar: "Take another look" and "Turn off"
async function commands() {
  try {
    const r = await api('/api/live/cmd'); L.menubar = r.menubar;
    for (const c of r.cmds || []) {
      if (c.stop) stop();
      if (c.show) chrome.storage.local.set({ openKey: c.show }); // the extension opens Signal on it when the post's page loads
    }
  } catch {}
}
