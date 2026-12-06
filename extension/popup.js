import { dots, play } from './ui/dots.js';
const $ = id => document.getElementById(id);
$('lg').innerHTML = dots('logo', 19, '#FFFFFF', { frame: 0 }); play($('lg'), { ms: 150 });
$('lg2').innerHTML = dots('listen', 18, '#FFFFFF', { frame: 5 }); $('lg3').innerHTML = dots('narrative', 18, '#FFFFFF', { frame: 3 });
$('listen').onmouseenter = () => play($('lg2')); $('atlas').onmouseenter = () => play($('lg3'));
const s = await chrome.storage.local.get({ on: true, ask: 'open' }); if (s.ask === 'click') s.ask = 'open';
$('on').checked = s.on; $('on').onchange = e => chrome.storage.local.set({ on: e.target.checked });
for (const r of document.querySelectorAll('input[name=ask]')) { r.checked = r.value === s.ask; r.onchange = () => chrome.storage.local.set({ ask: r.value }); }
$('listen').onclick = () => chrome.runtime.sendMessage({ type: 'signal-listen' }, () => window.close());
$('atlas').onclick = () => { chrome.tabs.create({ url: 'http://localhost:5190/atlas' }); window.close(); };
chrome.runtime.sendMessage({ type: 'signal-status' }, st => {
  const f = $('status');
  if (!st || st.error) { f.innerHTML = '<b>The helper isn’t running.</b> In Terminal, in the Signal folder: <code>npm start</code>'; return; }
  const m = { ready: 'ready', loading: 'loading…', idle: 'starting…', missing: 'missing (run npm install)' }[st.models.state] || st.models.state;
  f.innerHTML = `Helper running · local models ${m} · Claude ${st.claude ? 'on' : 'off (add your key to .env)'}${st.menubar ? ' · menu bar on' : ''} · ${st.seen} posts seen`;
});
