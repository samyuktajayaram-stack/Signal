// Signal · starts on X or Instagram: picks the site's adapter and loads the interface (ui/main.js).
(async () => {
  const A = window.CueLayerAdapters || {};
  const site = Object.values(A).find(a => a.matches());
  if (!site || window.__signal) return; window.__signal = true;
  const ui = await import(chrome.runtime.getURL('ui/main.js'));
  ui.start(site);
})();
