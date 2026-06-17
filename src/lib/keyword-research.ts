// ============================================================
// YouTube Keyword Research via Search Suggest API
// Two-phase: title-based (Phase 1) + content-aware (Phase 2)
// ============================================================

export interface KeywordResearchResult {
  keywords: string[];
  seedPhrases: string[];
  contentKeywords?: string[];
  contentEntities?: string[];
}

interface OcrTextEntry {
  text: string;
  timestamp: number | null;
  timestampFormatted: string | null;
  frequency: number;
  source: 'ocr';
}

const FILLER_WORDS = new Set([
  'vlog', 'ep', 'episode', 'part', 'day', 'the', 'a', 'an', 'in', 'of',
  'and', 'or', 'for', 'to', 'is', 'it', 'my', 'our', 'this', 'that',
  'with', 'from', 'at', 'on', 'by', 'i', 'we', 'you', 'me', 'us',
  'ft', 'feat', 'official', 'video', 'full', 'new', '2024', '2025', '2026',
]);

// Noise words that appear in OCR but aren't useful entities
const OCR_NOISE = new Set([
  'subscribe', 'like', 'comment', 'share', 'follow', 'link', 'below',
  'click', 'here', 'check', 'out', 'description', 'more', 'info',
  'thanks', 'thank', 'watching', 'watch', 'next', 'previous',
  'instagram', 'twitter', 'tiktok', 'facebook', 'patreon', 'discord',
]);

// Words that start with capitals in sentences but aren't proper nouns
const SENTENCE_STARTERS = new Set([
  'now', 'why', 'how', 'what', 'when', 'where', 'who', 'which',
  'but', 'and', 'then', 'find', 'get', 'let', 'see', 'try',
  'come', 'join', 'look', 'make', 'take', 'give', 'keep',
  'this', 'that', 'these', 'those', 'there', 'here',
  'just', 'also', 'still', 'even', 'only', 'very',
  'today', 'tomorrow', 'yesterday', 'finally', 'actually',
  'basically', 'honestly', 'literally', 'definitely', 'probably',
  'oh', 'wow', 'yes', 'no', 'ok', 'okay', 'hey', 'hi', 'bye',
  'so', 'if', 'or', 'not', 'all', 'can', 'will', 'should',
]);

/**
 * Extract 2-4 meaningful seed phrases from a video title.
 * Strips emojis, filler words, and YouTube noise.
 */
export function extractSeedPhrases(title: string): string[] {
  // Remove emojis and special characters (replace with space to avoid concatenation)
  const cleaned = title
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\p{Emoji_Modifier_Base}\p{Emoji_Component}]/gu, ' ')
    .replace(/[\u{1F1E0}-\u{1F1FF}]/gu, ' ')
    .replace(/[|•·—–\-#\[\](){}!?,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  // Split by common delimiters
  const segments = cleaned
    .split(/[/\\&+]/)
    .map(s => s.trim())
    .filter(s => s.length > 2);

  const phrases: string[] = [];

  for (const segment of segments) {
    const words = segment
      .split(/\s+/)
      .filter(w => w.length > 1 && !FILLER_WORDS.has(w));

    if (words.length >= 2) {
      phrases.push(words.slice(0, 5).join(' '));
    }
  }

  // Also use the full cleaned title (minus filler) as a phrase
  const titleWords = cleaned
    .split(/\s+/)
    .filter(w => w.length > 1 && !FILLER_WORDS.has(w));

  if (titleWords.length >= 2) {
    phrases.unshift(titleWords.slice(0, 5).join(' '));
  }

  // Deduplicate and limit to 4
  const unique = [...new Set(phrases)];
  return unique.slice(0, 4);
}

/**
 * Fetch YouTube autocomplete suggestions for a query.
 * Uses the free, no-auth-required YouTube Suggest API.
 * Returns [] on any failure — never throws.
 */
export async function fetchYouTubeSuggestions(query: string): Promise<string[]> {
  try {
    const encoded = encodeURIComponent(query);
    const url = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&q=${encoded}`;

    const response = await fetch(url, {
      signal: AbortSignal.timeout(3000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible)',
      },
    });

    if (!response.ok) return [];

    const text = await response.text();

    // Response is JSONP: window.google.ac.h([ ... ])
    // Extract the JSON array from inside the parentheses
    const match = text.match(/\((\[[\s\S]*\])\)$/);
    if (!match) return [];

    const data = JSON.parse(match[1]);

    // data[1] is an array of [suggestion, ?, ?] tuples
    if (!Array.isArray(data) || !Array.isArray(data[1])) return [];

    return data[1]
      .map((item: unknown[]) => (Array.isArray(item) && typeof item[0] === 'string' ? item[0] : ''))
      .filter((s: string) => s.length > 0);
  } catch {
    return [];
  }
}

/**
 * Phase 1: Research keywords from video title only.
 * Runs in parallel with OCR — adds zero latency.
 */
export async function researchKeywords(
  title: string,
  niche?: string
): Promise<KeywordResearchResult> {
  const emptyResult: KeywordResearchResult = { keywords: [], seedPhrases: [] };

  try {
    const seedPhrases = extractSeedPhrases(title);
    if (seedPhrases.length === 0) return emptyResult;

    // Optionally add niche-qualified seed phrase
    const queries = [...seedPhrases];
    if (niche && seedPhrases[0]) {
      queries.push(`${niche} ${seedPhrases[0]}`);
    }

    const results = await Promise.allSettled(
      queries.map(q => fetchYouTubeSuggestions(q))
    );

    const allSuggestions: string[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') {
        allSuggestions.push(...result.value);
      }
    }

    // Deduplicate (case-insensitive) and limit to 25
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const s of allSuggestions) {
      const lower = s.toLowerCase().trim();
      if (!seen.has(lower) && lower.length > 0) {
        seen.add(lower);
        unique.push(lower);
      }
    }

    return {
      keywords: unique.slice(0, 25),
      seedPhrases,
    };
  } catch {
    return emptyResult;
  }
}

// ============================================================
// Phase 2: Content-Aware Keyword Research
// ============================================================

// Common English words that get capitalized at sentence starts in auto-captions
// but are NOT proper nouns. Broad list to filter aggressively.
const COMMON_WORDS = new Set([
  // pronouns / determiners
  "i'm", "it's", "he's", "she's", "we're", "they're", "i've", "we've",
  "i'll", "he'll", "she'll", "we'll", "they'll", "you're", "you'll",
  "my", "his", "her", "our", "their", "its",
  // verbs / auxiliaries
  "been", "being", "does", "doing", "done", "goes", "going", "gone",
  "came", "coming", "have", "having", "had", "could", "would", "might",
  "shall", "must", "need", "want", "know", "knew", "known",
  "think", "thought", "feel", "felt", "seem", "seemed",
  "really", "pretty", "super", "quite", "much", "many",
  "some", "every", "each", "any", "few", "several", "both",
  "first", "last", "right", "left", "back", "down", "over", "under",
  "about", "after", "before", "between", "through", "during", "until",
  "like", "love", "hate",
]);

/**
 * Check if a capitalized phrase is likely a real named entity.
 * Must not start with common words/sentence starters,
 * and must contain at least one word that's clearly a proper noun.
 */
function isLikelyEntity(phrase: string): boolean {
  const words = phrase.split(/\s+/);
  if (words.length < 2 || words.length > 5) return false;

  const firstLower = words[0].toLowerCase();
  const firstStripped = firstLower.replace(/['']/g, '');
  if (SENTENCE_STARTERS.has(firstLower) || SENTENCE_STARTERS.has(firstStripped)) return false;
  if (COMMON_WORDS.has(firstLower) || COMMON_WORDS.has(firstStripped)) return false;
  if (FILLER_WORDS.has(firstLower) || FILLER_WORDS.has(firstStripped)) return false;
  // Filter contractions (I'm, It's, He's etc.)
  if (/^[a-z]+'[a-z]+$/i.test(words[0])) return false;

  // All words must start with a capital (proper noun pattern)
  const allCapitalized = words.every(w =>
    /^[A-Z]/.test(w) || /^(de|del|di|la|le|von|van|den|der|the|of|and|at|in)$/i.test(w)
  );
  if (!allCapitalized) return false;

  // At least one word must be >= 3 chars and not a common word
  const lowerWords = words.map(w => w.toLowerCase().replace(/['']/g, ''));
  const hasRealProperNoun = lowerWords.some(w =>
    w.length >= 3 &&
    !FILLER_WORDS.has(w) &&
    !SENTENCE_STARTERS.has(w) &&
    !COMMON_WORDS.has(w) &&
    !OCR_NOISE.has(w)
  );

  return hasRealProperNoun;
}

/**
 * Extract named entities from video content (transcript + OCR + description).
 * No Gemini call — uses regex/heuristics on structured data we already have.
 *
 * Strategy:
 * 1. OCR text entries (highest quality — actual signs/overlays from video frames)
 * 2. Description timestamp lines (creator-written, reliable)
 * 3. Transcript location patterns ("in Geneva", "at the market")
 * 4. Transcript proper nouns (filtered aggressively — auto-captions are noisy)
 */
export function extractContentEntities(
  transcript: string,
  ocrTextEntries: OcrTextEntry[],
  title: string,
  channelName: string
): string[] {
  const entities: string[] = [];
  const titleLower = title.toLowerCase();
  const channelLower = channelName.toLowerCase();

  // 1. OCR: entries appearing in multiple frames (highest signal)
  for (const entry of ocrTextEntries) {
    if (entry.frequency >= 2 && entry.text.length >= 3 && entry.text.length <= 60) {
      const lower = entry.text.toLowerCase();
      if (OCR_NOISE.has(lower)) continue;
      const words = lower.split(/\s+/);
      if (words.every(w => OCR_NOISE.has(w) || FILLER_WORDS.has(w))) continue;
      if (lower === titleLower || lower === channelLower) continue;
      entities.push(entry.text);
    }
  }

  // 2. Description/transcript timestamp lines: "2:30 Reptile House"
  const timestampEntities = transcript.match(
    /\d{1,2}:\d{2}\s+([A-Z][A-Za-z' -]{3,40})/g
  ) || [];

  for (const match of timestampEntities) {
    const name = match.replace(/^\d{1,2}:\d{2}\s+/, '').trim();
    if (name.length >= 4 && !titleLower.includes(name.toLowerCase())) {
      entities.push(name);
    }
  }

  // 3. Transcript location patterns: "in Geneva", "at the Grand Bazaar"
  const locationPatterns = [
    /(?:in|at|near|around)\s+([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+){0,3})/g,
    /(?:visit(?:ed|ing)?|went to|heading to|arrived at|stopped at|explored?)\s+(?:the\s+)?([A-Z][a-z'-]+(?:\s+[A-Z][a-z'-]+){0,3})/g,
  ];

  for (const pattern of locationPatterns) {
    const matches = transcript.matchAll(pattern);
    for (const m of matches) {
      const place = m[1];
      if (!place || place.length < 4) continue;
      if (titleLower.includes(place.toLowerCase())) continue;
      if (isLikelyEntity(place)) {
        entities.push(place);
      }
    }
  }

  // 4. Proper noun phrases (conservative — only clear multi-word names)
  const properNouns = transcript.match(
    /[A-Z][a-z'-]{2,}(?:\s+[A-Z][a-z'-]{2,}){1,3}/g
  ) || [];

  for (const noun of properNouns) {
    if (noun.length < 6) continue;
    if (titleLower.includes(noun.toLowerCase())) continue;
    if (channelLower.includes(noun.toLowerCase())) continue;
    if (!isLikelyEntity(noun)) continue;
    entities.push(noun);
  }

  // Deduplicate (case-insensitive), limit to 10
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const e of entities) {
    const lower = e.toLowerCase().trim();
    if (!seen.has(lower) && lower.length > 0) {
      seen.add(lower);
      unique.push(e.trim());
    }
  }

  return unique.slice(0, 10);
}

/**
 * Phase 2: Research keywords from content entities.
 * Runs each entity through YouTube Suggest in parallel.
 * Never throws — returns empty result on failure.
 */
export async function researchContentKeywords(
  entities: string[]
): Promise<KeywordResearchResult> {
  const emptyResult: KeywordResearchResult = { keywords: [], seedPhrases: [], contentKeywords: [], contentEntities: [] };

  if (entities.length === 0) return emptyResult;

  try {
    const results = await Promise.allSettled(
      entities.map(e => fetchYouTubeSuggestions(e))
    );

    const allSuggestions: string[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') {
        allSuggestions.push(...result.value);
      }
    }

    const seen = new Set<string>();
    const unique: string[] = [];
    for (const s of allSuggestions) {
      const lower = s.toLowerCase().trim();
      if (!seen.has(lower) && lower.length > 0) {
        seen.add(lower);
        unique.push(lower);
      }
    }

    return {
      keywords: [],
      seedPhrases: [],
      contentKeywords: unique.slice(0, 20),
      contentEntities: entities,
    };
  } catch {
    return emptyResult;
  }
}

/**
 * Merge Phase 1 (title) and Phase 2 (content) keyword results.
 * Deduplicates across both sets. Title keywords come first.
 */
export function mergeKeywordResults(
  titleResult: KeywordResearchResult,
  contentResult: KeywordResearchResult
): KeywordResearchResult {
  const contentKeywords = contentResult.contentKeywords || [];

  // Deduplicate content keywords against title keywords
  const titleSet = new Set(titleResult.keywords.map(k => k.toLowerCase()));
  const uniqueContent = contentKeywords.filter(k => !titleSet.has(k.toLowerCase()));

  // Merge: title keywords first, then unique content keywords
  const allKeywords = [...titleResult.keywords];
  for (const k of uniqueContent) {
    if (allKeywords.length >= 35) break;
    allKeywords.push(k);
  }

  return {
    keywords: allKeywords,
    seedPhrases: titleResult.seedPhrases,
    contentKeywords: uniqueContent,
    contentEntities: contentResult.contentEntities || [],
  };
}
