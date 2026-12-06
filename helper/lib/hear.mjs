// Listening (word of mouth): is what was just said about a post this participant has already seen?
// Only posts the extension saw and Signal flagged are candidates. Nothing said is written to disk or the log.
//
// Two matchers, best one wins:
//  · words  — shared distinctive words (always available, no models)
//  · meaning — MiniLM sentence similarity, used when @huggingface/transformers is installed (npm install)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './util.mjs';
import { modelsDir } from './models.mjs';

const STOP = new Set(`a about above after again against all am an and any are aren as at be because been before being below between both but by can could did didn do does doing don down during each few for from further had has have having he her here hers herself him himself his how i if in into is isn it its itself just let like me more most my myself no nor not now of off on once only or other our ours out over own really right same say said see seen saw she should so some such than that thats the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yeah okay ok oh um uh hmm gonna wanna kinda thing things stuff something someone everyone people guy guys did know think thought look looked looks looking post posted posts posting saw seen see watch watched video picture pictures photo photos image images online twitter tweet tweets instagram reel reels`.split(/\s+/));
const stem = w => w.replace(/'s$/, '').replace(/(ing|ed|es|s)$/, m => (w.length > 4 ? '' : m));
// People retell posts loosely: "the crying kid with the dog" for a photo of a girl holding a puppy.
// Words are folded into shared ideas first, so any of these count as the same thing.
const CONCEPTS = {
  girl: 'girl kid child children little toddler daughter baby', puppy: 'puppy puppie dog pup doggy doggo', boat: 'boat raft canoe',
  jacket: 'jacket vest lifejacket', cry: 'crying cry cried tear sobbing upset', flood: 'flood flooded flooding underwater water submerged drown drowning',
  fire: 'fire burning burned burnt burn flame blaze wildfire ablaze smoke', hollywood: 'hollywood', sign: 'sign letter',
  disney: 'disney disneyworld disneyland castle cinderella', orlando: 'orlando florida', church: 'church chapel cathedral', palisades: 'palisade palisades',
  survive: 'survived survive surviving standing untouched intact', trump: 'trump donald', rescue: 'rescue rescuing rescued saving saved pulling carrying',
  shaq: 'shaq shaquille oneal', girlfriend: 'girlfriend dating date', fema: 'fema', money: '750 dollar ukraine billion zelensky',
  hurricane: 'hurricane helene milton storm', carolina: 'carolina asheville appalachia mountain', la: 'angeles california',
  help: 'help helped helpless abandoned deserted left nobody alone', government: 'government federal official agency kamala harris biden',
};
const CONCEPT_OF = new Map(); for (const [c, ws] of Object.entries(CONCEPTS)) for (const w of ws.split(' ')) { CONCEPT_OF.set(w, c); CONCEPT_OF.set(stem(w), c); }
const fold = s => String(s || '').toLowerCase().replace(/seven hundred (and )?fifty/g, '750').replace(/\$\s?750/g, '750').replace(/life ?jacket/g, 'lifejacket').replace(/los angeles/g, 'angeles').replace(/o'?neal/g, 'oneal').replace(/disney ?world/g, 'disney');
export const tokens = s => fold(s).normalize('NFKD').replace(/[^a-z0-9\s']/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => CONCEPT_OF.get(w) || CONCEPT_OF.get(stem(w)) || stem(w));
const near = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5)); // "evacuat-ed" ~ "evacuat-ion"

let INDEX = null;
function index() {
  if (INDEX) return INDEX;
  const docs = [], df = new Map();
  const idf = w => Math.log((docs.length + 1) / ((df.get(w) || 0) + 0.5));
  return (INDEX = { docs, idf, df });
}

// ---- meaning (optional)
let embedP = null;
async function embedder() {
  if (embedP) return embedP;
  embedP = (async () => {
    try {
      if (process.env.LISTEN_WORDS_ONLY) throw new Error('words only');
      const { pipeline, env } = await import('@huggingface/transformers');
      const local = modelsDir();
      if (local) { env.localModelPath = local + path.sep; }
      const m = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' });
      const embed = async t => Array.from((await m(t.slice(0, 1000), { pooling: 'mean', normalize: true })).data);
      for (const d of index().docs) d.vec = await embed(d.text);
      console.log('Listening: matching by meaning (MiniLM) and by words.');
      return embed;
    } catch (e) { console.log('Listening: matching by words only (run npm install to add MiniLM).'); return null; }
  })();
  return embedP;
}
export function warm() { embedder(); }

// posts the extension saw on X or Instagram that Signal flagged: they can come up in conversation too
export function addDoc({ id, text }) {
  const I = index(); let d = I.docs.find(x => x.id === id);
  if (d) { for (const w of d.toks) I.df.set(w, (I.df.get(w) || 1) - 1); d.text = text; d.toks = new Set(tokens(text)); d.vec = null; }
  else { d = { id, story: null, text, toks: new Set(tokens(text)) }; I.docs.push(d); }
  for (const w of d.toks) I.df.set(w, (I.df.get(w) || 0) + 1);
  if (embedP) embedP.then(e => e && e(text).then(v => { d.vec = v; })).catch(() => {});
}

// how close the last thing said came to any post (0 to 1), even when nothing matched: lets Signal stay quiet
// until talk turns to something it might know
let last = 0; export const lastScore = () => last;
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
export async function hear(said, seen, debug = false) {
  const { docs, idf, df } = index();
  last = 0;
  const pool = docs.filter(d => seen.includes(d.id)); if (!pool.length || !said.trim()) return null;
  const q = [...new Set(tokens(said))]; if (!q.length) return null;
  const embed = await embedder(); const qv = embed ? await embed(said) : null;
  const scored = pool.map(d => {
    const shared = q.filter(w => [...d.toks].some(t => near(w, t)));
    const W = shared.reduce((s, w) => s + idf(w), 0);
    // two ideas in common is enough; so is one that only these posts have (Shaq, the Hollywood sign, the church)
    const rare = shared.filter(w => w in CONCEPTS && (df.get(w) || 0) <= 2); // a known idea, not a stray word like "new" or "night"
    const words = shared.length >= 2 ? Math.min(1, (W / (W + 3)) * 1.5) : rare.length ? 0.62 : 0;
    const meaning = qv && d.vec ? Math.min(1, Math.max(0, (dot(qv, d.vec) - 0.22) / 0.4)) : 0;
    return { id: d.id, story: d.story, shared, words: +words.toFixed(3), meaning: +meaning.toFixed(3), score: Math.max(words, meaning) };
  }).sort((a, b) => b.score - a.score);
  if (debug) console.log(JSON.stringify(scored.slice(0, 3)));
  last = Math.max(scored[0]?.score || 0, scored.some(d => d.shared.length) ? 0.35 : 0);
  if (scored[0].score < 0.6) return null;
  // several posts fit about equally (the same photo shared by different accounts)? the one seen most recently
  const close = scored.filter(d => scored[0].score - d.score < 0.1);
  const best = close.sort((a, b) => seen.lastIndexOf(b.id) - seen.lastIndexOf(a.id))[0];
  return { id: best.id, score: +best.score.toFixed(3), method: best.meaning > best.words ? 'meaning' : 'words', alike: close.length };
}
