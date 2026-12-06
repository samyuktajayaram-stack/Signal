// The Atlas page's small shared state (the study build has a bigger one).
export const S = { data: null, platform: 'x', opened: new Set(), shown: new Set() };
export function log() {} // the Atlas keeps no log
export const byId = id => S.data?.posts.find(p => p.id === id) || null;
export const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n || '');
export function hue(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
