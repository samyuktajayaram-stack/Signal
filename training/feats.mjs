// CLIP image features for the AI-resemblance model: the standard view plus the mean of five native-resolution crops
// (four corners and the centre, no resizing, so fine pixel detail survives). Resumes where it stopped.
//
//   node scripts/train/feats.mjs <model id> <dtype> <out.jsonl> <image folder> [<image folder> ...]
//   e.g. node scripts/train/feats.mjs Xenova/clip-vit-large-patch14 fp32 data/train/feats_l14.jsonl ~/Downloads/signal/data/real/images data/public/images
//
// Models are read from models/base (npm run models -- --large; MODELS=<folder> to change); nothing is downloaded.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { env, AutoProcessor, CLIPVisionModelWithProjection, RawImage } from '@huggingface/transformers';
const [model, dtype, out, ...dirs] = process.argv.slice(2);
env.localModelPath = process.env.MODELS || path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'models', 'base'); env.allowRemoteModels = false;
const proc = await AutoProcessor.from_pretrained(model);
const vis = await CLIPVisionModelWithProjection.from_pretrained(model, { dtype });
const S = proc.image_processor.crop_size?.height || 224;
const done = new Set(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l).f) : []);
const files = dirs.flatMap(d => fs.readdirSync(d).filter(f => /\.(jpe?g|png|webp)$/i.test(f)).map(f => path.join(d, f))).filter(f => !done.has(path.basename(f)));
const unit = a => { let n = 0; for (const x of a) n += x * x; n = Math.sqrt(n) || 1; return a.map(x => x / n); };
const b64 = a => Buffer.from(Float32Array.from(a).buffer).toString('base64');
const emb = async im => unit(Array.from((await vis(await proc(im))).image_embeds.data));
let k = 0; const t0 = Date.now();
for (const f of files) {
  try {
    const im = (await RawImage.read(f)).rgb();
    const v0 = await emb(im);
    const W = im.width, H = im.height; let vn = null;
    if (Math.min(W, H) >= S) {
      const pts = [[0, 0], [W - S, 0], [0, H - S], [W - S, H - S], [(W - S) >> 1, (H - S) >> 1]];
      const acc = new Array(v0.length).fill(0);
      for (const [x, y] of pts) { const v = await emb(await im.crop([x, y, x + S - 1, y + S - 1])); for (let i = 0; i < v.length; i++) acc[i] += v[i] / pts.length; }
      vn = acc;
    }
    fs.appendFileSync(out, JSON.stringify({ f: path.basename(f), w: W, h: H, v0: b64(v0), vn: vn ? b64(vn) : null }) + '\n');
  } catch (e) { fs.appendFileSync(out, JSON.stringify({ f: path.basename(f), err: String(e.message).slice(0, 100) }) + '\n'); }
  if (++k % 25 === 0) console.log(`${k}/${files.length} · ${((Date.now() - t0) / k / 1000).toFixed(2)} s/image`);
}
console.log('done', k);
