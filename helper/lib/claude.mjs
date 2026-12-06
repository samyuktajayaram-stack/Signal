// Signal · the Claude check, shared by the study (scripts/checks.mjs) and the extension's live checks (lib/live.mjs).
// Claude sees what a viewer would see and returns cues in Signal's five questions. It never gives a verdict.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadEnv } from './util.mjs';

loadEnv();
export const key = () => (process.env.ANTHROPIC_API_KEY || '').trim();
export const MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';
export const trusted = () => fs.readFileSync(path.join(ROOT, 'data', 'trusted_domains.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
export const usage = { in: 0, out: 0, searches: 0 };

export const SYSTEM = `You are the checking step of Signal, a research tool that helps people look more closely at social media posts.
Signal shows WHAT IT NOTICED AND WHY, and the reader decides. You never judge whether a post is true, false, fake, real or AI-generated.

You receive one post: its text, any attached image (shown), the date it was posted and the account's age. Check it the way a careful
fact-checker would, using web search (it only returns trusted outlets and fact-checkers). Many posts are ordinary: if nothing applies,
return no cues. Never invent problems; never use the same evidence for two cues.

Cues you may return, grouped by Signal's five questions. Certainty: high = trusted sources contradict it or it is unmistakable;
medium = confirmed but not contradicted (e.g. no reliable source found); low = possible, weak or partly checkable.
CLAIM (is it backed up?)
- unsupported_claim: a specific checkable factual claim with no reliable source. Not opinions, jokes, common knowledge.
- source_mismatch: the post cites a source that doesn't support the claim.
- expertise_no_credentials: borrows authority (a study, doctors, an agency) with no source.
- political_allegation: a factual allegation against a party, group or political figure with no evidence. Use the SAME neutral standard for every party and figure. Not: policy opinions, criticism, sourced reporting.
MEDIA (is it what it seems?) — look closely at the image
- visual_irregularity: specific, locatable details that don't hold together (garbled lettering, extra fingers, merging objects, warped lines, inconsistent light). Never high. Say where in "evidence".
- chronological_inconsistency: details that don't fit the claimed time or place.
- image_seen_before: trusted coverage shows this photo circulated earlier or in another context.
TONE (is it pushing you?)
- urgency: pressure to share or act fast. Not: official safety warnings from the responsible agency.
- emotional_pressure: strong emotion COMBINED with a push to act (share, donate, post).
- absolute_language: guarantees or miracle claims about health, money or results. Not ordinary product enthusiasm.
- conspiracy_framing: frames something as hidden or suppressed without evidence.
- extreme_views: dehumanising language or calls to target a group.
ACCOUNT (who's behind it?)
- unverified_link: a link that goes somewhere unrelated to the claim.
SPREAD
- commenter_doubt: only if replies are provided.

For each cue write:
- "title": 3-6 plain words describing what you noticed, as an observation. Good: "No report of leaders leaving", "Hands don't hold together".
- "evidence": 2-5 words for a small label, e.g. "6 news sources searched", "Lower left of the image", "AP, Oct 2".
- "phrase": for CLAIM and TONE cues, the exact words from the post the cue is about (copied character for character), else "".
- "sources": up to 2 trusted links you actually found, [{"title","url","outlet"}].
Then write "gist": ONE sentence of 8-16 words a friend would say, naming the one or two strongest things noticed, e.g.
"No source for the claim, and the photo was seen before." Use the hints from Signal's local models only if you agree with them.
If there are no cues, "gist" is "".
NEVER use the words fake, false, true, real, hoax, lie, misinformation, AI-generated, fabricated, debunked, contradicted, edited or doctored anywhere,
and never say what fact-checkers concluded. Describe what reports or sources show instead: "Reports describe the sign as undamaged",
"This photo was online years earlier", "No news source for this photo". Only give a "phrase" when those exact words are what the cue is about.

Return ONLY this JSON inside <json></json> tags:
{"cues":[{"id":"...","certainty":"low|medium|high","title":"...","evidence":"...","phrase":"...","sources":[]}],"gist":"...","topic":"3-6 words"}`;

export function extractJSON(text) { const m = text.match(/<json>([\s\S]*?)<\/json>/i); const body = m ? m[1] : text; const a = body.indexOf('{'), b = body.lastIndexOf('}'); if (a < 0) throw new Error('no JSON'); return JSON.parse(body.slice(a, b + 1)); }

export async function call(body) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch((process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com') + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key(), 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) }).catch(e => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }));
    const data = await res.json().catch(() => ({}));
    if (res.ok) { usage.in += data.usage?.input_tokens || 0; usage.out += data.usage?.output_tokens || 0; usage.searches += data.usage?.server_tool_use?.web_search_requests || 0; return data; }
    const msg = data?.error?.message || ''; const blocked = msg.match(/not accessible to our user agent:\s*\[([^\]]*)\]/i);
    if (blocked) { const bad = blocked[1].split(',').map(d => d.trim().replace(/^['"]|['"]$/g, '')); body.tools[0].allowed_domains = body.tools[0].allowed_domains.filter(d => !bad.includes(d)); continue; }
    if (res.status === 429 || res.status >= 500) { await new Promise(r => setTimeout(r, 4000 * (attempt + 1))); continue; }
    throw new Error(`API ${res.status}: ${msg}`);
  }
  throw new Error('API kept failing');
}

// one post: content blocks (images first, then the text block) → { cues, gist, topic }
export async function checkPost(content) {
  const body = { model: MODEL, max_tokens: 3000, system: SYSTEM, tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5, allowed_domains: trusted() }], messages: [{ role: 'user', content }] };
  let text = '';
  for (let turn = 0; turn < 4; turn++) { const data = await call(body); text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n') || text; if (data.stop_reason === 'pause_turn') { body.messages.push({ role: 'assistant', content: data.content }); continue; } break; }
  return extractJSON(text);
}
