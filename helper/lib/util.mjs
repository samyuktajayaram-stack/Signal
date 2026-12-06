import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = process.env.SIGNAL_ROOT ? path.resolve(process.env.SIGNAL_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift(); return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
export const readCSV = f => parseCSV(fs.readFileSync(f, 'utf8'));
export const cleanText = t => (t || '').replace(/https?:\/\/t\.co\/\w+/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
export const b64f32 = s => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
export function loadEnv() {
  const f = [path.join(ROOT, '..', '.env'), path.join(ROOT, '.env')].find(x => fs.existsSync(x)); if (!f) return;
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
}

// Every post in the feed: the noted posts (flagged.csv), the posts written for the study (ordinary.csv) and the real
// posts from large public accounts (public.csv, if pulled). Public posts count as ordinary everywhere.
export function feedRows() {
  const D = p => path.join(ROOT, 'data', 'sources', p);
  const rows = [...readCSV(D('flagged.csv')).map(r => ({ ...r, kind: 'flagged' })), ...readCSV(D('ordinary.csv')).map(r => ({ ...r, kind: 'ordinary' }))];
  if (fs.existsSync(D('public.csv'))) rows.push(...readCSV(D('public.csv')).map(r => ({ ...r, kind: 'ordinary', source: 'public' })));
  return rows.map(r => ({ ...r, id: r.id.replace(/^X/, '') }));
}
