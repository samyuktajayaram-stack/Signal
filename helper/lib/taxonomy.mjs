// The five questions and the 20 cues, in the words the interface uses. Shared by the build script and the app.
export const CATEGORIES = [
  { id: 'claim', name: 'Claim', q: 'Is it backed up?' },
  { id: 'media', name: 'Media', q: 'Is it what it seems?' },
  { id: 'tone', name: 'Tone', q: 'Is it pushing you?' },
  { id: 'source', name: 'Account', q: 'Who’s behind it?' },
  { id: 'spread', name: 'Spread', q: 'How is it moving?' }
];
export const CUES = {
  unsupported_claim:          { cat: 'claim',  title: 'No source found' },
  source_mismatch:            { cat: 'claim',  title: 'Source says otherwise' },
  expertise_no_credentials:   { cat: 'claim',  title: 'Unnamed experts' },
  political_allegation:       { cat: 'claim',  title: 'Accusation, no evidence' },
  visual_irregularity:        { cat: 'media',  title: 'Details don’t add up' },
  chronological_inconsistency:{ cat: 'media',  title: 'Wrong time or place' },
  image_seen_before:          { cat: 'media',  title: 'Seen before, other caption' },
  resembles_ai:               { cat: 'media',  title: 'Looks like images noted as AI-made' },
  urgency:                    { cat: 'tone',   title: 'Rushes you' },
  emotional_pressure:         { cat: 'tone',   title: 'Pulls on emotions' },
  absolute_language:          { cat: 'tone',   title: 'Promises too much' },
  conspiracy_framing:         { cat: 'tone',   title: '“They’re hiding it”' },
  extreme_views:              { cat: 'tone',   title: 'Pushes an extreme view' },
  new_account:                { cat: 'source', title: 'New account' },
  posting_frequency:          { cat: 'source', title: 'Posts nonstop' },
  unverified_link:            { cat: 'source', title: 'Broken or unrelated link' },
  synchronised_posting:       { cat: 'spread', title: 'Posted all at once' },
  coordinated_comments:       { cat: 'spread', title: 'Replies look coordinated' },
  commenter_doubt:            { cat: 'spread', title: 'Replies doubt it' },
  high_coverage_event:        { cat: 'spread', title: 'Part of an emerging narrative' },
  similar_to_flagged:         { cat: 'spread', title: 'Like posts that got a Community Note' }
};
export const TOTAL = Object.fromEntries(CATEGORIES.map(c => [c.id, Object.values(CUES).filter(x => x.cat === c.id && x !== CUES.similar_to_flagged).length]));
export const LEVELS = ['faint', 'medium', 'strong'];
export const levelOf = c => ({ high: 'strong', medium: 'medium', low: 'faint', strong: 'strong', faint: 'faint' }[c] || 'faint');
