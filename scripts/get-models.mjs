// Downloads the two base models Signal runs on your computer into models/base (about 110 MB, once):
//   Xenova/clip-vit-base-patch32  (images; quantized)      Xenova/all-MiniLM-L6-v2  (text; quantized)
// Signal's own trained model is already in models/signal-ai-resemblance.json.
//
//   npm run models            (add --large for CLIP ViT-L/14 too, 1.2 GB, only needed to retrain with training/)
// If a download stops, run it again: finished files are skipped. (npm start also downloads them on first use.)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEST = process.env.MODELS || path.join(ROOT, 'models', 'base');
const SETS = [
  ['Xenova/clip-vit-base-patch32', ['config.json', 'preprocessor_config.json', 'onnx/vision_model_quantized.onnx']],
  ['Xenova/all-MiniLM-L6-v2', ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx']],
];
if (process.argv.includes('--large')) SETS.push(['Xenova/clip-vit-large-patch14', ['config.json', 'preprocessor_config.json', 'onnx/vision_model.onnx']]);
async function get(repo, file) {
  const out = path.join(DEST, repo, file);
  if (fs.existsSync(out) && fs.statSync(out).size > 0) return console.log(`  have ${repo}/${file}`);
  const res = await fetch(`https://huggingface.co/${repo}/resolve/main/${file}`);
  if (!res.ok) throw new Error(`${repo}/${file}: HTTP ${res.status}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const total = +res.headers.get('content-length') || 0; let got = 0, last = 0;
  const tmp = out + '.part', fh = fs.openSync(tmp, 'w');
  for await (const chunk of res.body) { fs.writeSync(fh, chunk); got += chunk.length; if (total && got - last > 10e6) { last = got; process.stdout.write(`  ${file}: ${(got / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB\r`); } }
  fs.closeSync(fh); fs.renameSync(tmp, out);
  console.log(`  got ${repo}/${file} (${(got / 1e6).toFixed(1)} MB)          `);
}
console.log(`Downloading Signal's base models to ${DEST}`);
for (const [repo, files] of SETS) for (const f of files) await get(repo, f);
console.log('\nDone. Start Signal with: npm start\n');
