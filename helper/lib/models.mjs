// Where the base models live (MiniLM for text, CLIP ViT-B/32 for images). Checked in this order:
//   1. MODELS=<folder>            (any folder laid out like Xenova/<model>/...)
//   2. models/base in this repo   (where `npm run models` puts them)
//   3. ~/Downloads/models          (where the study laptop keeps them)
// If none has them, @huggingface/transformers downloads them from Hugging Face the first time and caches them.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './util.mjs';

export function modelsDir(name = 'Xenova/all-MiniLM-L6-v2') {
  const c = [process.env.MODELS, path.join(ROOT, '..', 'models', 'base'), path.join(os.homedir(), 'Downloads', 'models')].filter(Boolean).map(d => path.resolve(d.replace(/^~/, os.homedir())));
  return c.find(d => fs.existsSync(path.join(d, name))) || null;
}

let T = null;
export async function transformers() {
  if (T) return T;
  const m = await import('@huggingface/transformers'); // optional dependency: npm install
  const dir = modelsDir('Xenova/clip-vit-base-patch32') || modelsDir();
  if (dir) m.env.localModelPath = dir.endsWith(path.sep) ? dir : dir + path.sep;
  m.env.allowRemoteModels = !process.env.OFFLINE;
  return (T = m);
}
