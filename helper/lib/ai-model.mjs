// Signal's trained image model, run in plain JavaScript: how much a picture resembles images that X Community Notes
// described as AI-made. A resemblance, never a detector, so Signal never shows it as "strong".
// The weights are models/signal-ai-resemblance.json (exported by training/export_model.py); see models/README.md.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './util.mjs';

const f32 = s => { const b = Buffer.from(s, 'base64'); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
let M = null;
export function aiModel() {
  if (M) return M;
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, '..', 'models', 'signal-ai-resemblance.json'), 'utf8'));
  M = { ...j, mean: f32(j.mean), scale: f32(j.scale), sv: f32(j.sv), coef: f32(j.coef) };
  return M;
}
// x: 1024 numbers, [standard view, mean of five native crops], each L2-normalised CLIP ViT-B/32 embeddings
export function aiScore(x) {
  const m = aiModel(), d = m.n_features, z = new Float64Array(d);
  for (let i = 0; i < d; i++) z[i] = (x[i] - m.mean[i]) / m.scale[i];
  let dec = m.intercept;
  for (let k = 0; k < m.n_sv; k++) {
    let s = 0; const o = k * d;
    for (let i = 0; i < d; i++) { const t = z[i] - m.sv[o + i]; s += t * t; }
    dec += m.coef[k] * Math.exp(-m.gamma * s);
  }
  return 1 / (1 + Math.exp(m.probA * dec + m.probB));
}
export const aiLevel = p => { const t = aiModel().thresholds; return p >= t.medium ? 'medium' : p >= t.faint ? 'faint' : null; };
