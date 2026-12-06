// Signal · background. Passes the page's questions to Signal's helper on this computer (http://localhost:5190),
// opens the Atlas and the listening page, and shows notifications when listening finds a post you saw.
const HELPER = 'http://localhost:5190';
async function ask(path, body) {
  try {
    const r = await fetch(HELPER + path, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-signal': '1' }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({ error: `helper: HTTP ${r.status}` }));
    return r.ok ? j : { error: j.error || `helper: HTTP ${r.status}` };
  } catch { return { error: 'helper not running (Failed to fetch). Run npm start in the Signal folder.' }; }
}

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m.type === 'signal-analyze') { ask('/api/ext/analyze', m.post).then(reply); return true; }
  if (m.type === 'signal-check') { ask('/api/ext/check', { key: m.key }).then(reply); return true; }
  if (m.type === 'signal-status') { ask('/api/ext/status').then(reply); return true; }
  if (m.type === 'signal-open') { chrome.tabs.create({ url: m.url, index: sender.tab ? sender.tab.index + 1 : undefined }); return; }
  if (m.type === 'signal-listen') { openListener().then(() => reply({ ok: true })); return true; }
  if (m.type === 'signal-notify') { notify(m.match); return; }
  if (m.type === 'signal-log') return; // Signal keeps no log of your browsing
});

async function openListener() {
  const url = chrome.runtime.getURL('listen.html');
  const [t] = await chrome.tabs.query({ url });
  if (t) return chrome.tabs.update(t.id, { active: true });
  return chrome.tabs.create({ url, pinned: true });
}

// without the menu bar (Windows, Linux, or rumps not installed), listening speaks up with a system notification
function notify(match) {
  chrome.notifications.create('signal:' + match.id, {
    type: 'basic', iconUrl: 'icons/icon128.png', title: 'Sounds like a post you saw earlier',
    message: 'We found a few cues on it. Worth a careful look before you pass it on.', priority: 1
  });
  chrome.storage.local.set({ ['url:' + match.id]: match.url || '' });
}
chrome.notifications.onClicked.addListener(async id => {
  if (!id.startsWith('signal:')) return;
  const key = id.slice(7), url = (await chrome.storage.local.get('url:' + key))['url:' + key];
  await chrome.storage.local.set({ openKey: key });
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(id);
});

chrome.runtime.onInstalled.addListener(d => { if (d.reason === 'install') chrome.storage.local.set({ on: true, ask: 'click' }); });
