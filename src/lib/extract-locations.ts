/**
 * Location extraction — ported from NiceRec's filter pipeline
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import { ExtractionSource, Location, ExtractionResult } from './types';

let client: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY not set');
    client = new GoogleGenerativeAI(apiKey);
  }
  return client;
}

// ============================================================
// NORMALIZATION + CHAIN MAPPINGS
// ============================================================

function normalizeForFilter(str: string): string {
  return str
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u2018\u2019\u201A\u201B\u2032\u2035]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F\u2033\u2036]/g, '"');
}

const CHAIN_NAME_MAPPINGS: Record<string, string[]> = {
  'gyukaku': ['牛角', 'gyu-kaku', 'gyukaku', 'gyu kaku'],
  'yoshinoya': ['吉野家', 'yoshinoya'],
  'sukiya': ['すき家', 'sukiya'],
  'matsuya': ['松屋', 'matsuya'],
  'coco': ['coco壱番屋', 'coco ichibanya', 'cocoichi'],
  'mos': ['モスバーガー', 'mos burger'],
  'starbucks': ['スターバックス', 'starbucks'],
  'komeda': ['コメダ珈琲', 'komeda', "komeda's coffee"],
  'doutor': ['ドトール', 'doutor'],
  'tully': ['タリーズ', "tully's", 'tullys'],
  'familymart': ['ファミリーマート', 'familymart', 'family mart'],
  'lawson': ['ローソン', 'lawson'],
  'seveneleven': ['セブンイレブン', '7-eleven', 'seven eleven'],
  'donki': ['ドン・キホーテ', 'don quijote', 'donki', 'don-ki'],
  'uniqlo': ['ユニクロ', 'uniqlo'],
  'daiso': ['ダイソー', 'daiso'],
  'muji': ['無印良品', 'muji'],
  'tsutaya': ['蔦屋書店', 'tsutaya'],
  'torikizoku': ['鳥貴族', 'torikizoku'],
  'ichiran': ['一蘭', 'ichiran'],
  'ippudo': ['一風堂', 'ippudo'],
};

function getChainKey(name: string): string | null {
  const lower = name.toLowerCase().trim();
  for (const [key, variants] of Object.entries(CHAIN_NAME_MAPPINGS)) {
    for (const variant of variants) {
      if (lower.includes(variant.toLowerCase())) return key;
    }
  }
  return null;
}

function isSimilarName(name1: string, name2: string): boolean {
  const n1 = normalizeForFilter(name1.toLowerCase().trim());
  const n2 = normalizeForFilter(name2.toLowerCase().trim());

  if (n1 === n2) return true;

  const chain1 = getChainKey(n1);
  const chain2 = getChainKey(n2);
  if (chain1 && chain2 && chain1 === chain2) return true;

  if (n1.includes(n2) || n2.includes(n1)) return true;

  const skipWords = ['the', 'a', 'an', 'cafe', 'restaurant', 'bar', 'hotel', 'rooftop'];
  const getFirstSignificantWord = (name: string) => {
    const words = name.split(/\s+/);
    for (const word of words) {
      if (word.length > 2 && !skipWords.includes(word)) return word;
    }
    return words[0];
  };

  const word1 = getFirstSignificantWord(n1);
  const word2 = getFirstSignificantWord(n2);
  if (word1 === word2 && word1.length >= 4) return true;

  return false;
}

function deduplicateLocations(locations: Location[]): Location[] {
  const result: Location[] = [];
  for (const loc of locations) {
    const existingIndex = result.findIndex(existing => isSimilarName(existing.name, loc.name));
    if (existingIndex === -1) {
      result.push(loc);
    }
  }
  return result;
}

function filterVagueLocations(locations: Location[]): Location[] {
  const vaguePatterns = [
    /^auto\s*dealer/i, /^car\s*dealer/i, /^parking/i, /^gas\s*station/i,
    /^atm/i, /^bank$/i, /^post\s*office/i, /^police/i,
    /^hospital$/i, /^clinic$/i, /^pharmacy$/i, /^laundry/i, /^dry\s*clean/i,
  ];

  const productPatterns = [
    /brulee/i, /ice\s*cream$/i, /chocolate$/i, /candy$/i, /snack$/i,
    /drink$/i, /juice$/i, /milk$/i, /yogurt$/i, /cookie$/i, /chip$/i,
    /pocky/i, /kitkat/i, /meiji/i, /glico/i, /calbee/i,
  ];

  const stationPatterns = [
    /\bstation$/i,
    /\bstation\b.*\bfront\b/i,
    /^.+\s+(eki|駅)$/i,
  ];

  return locations.filter(loc => {
    const name = loc.name.toLowerCase();
    if (vaguePatterns.some(p => p.test(name))) return false;
    if (stationPatterns.some(p => p.test(name))) return false;
    const isStore = /store|shop|cafe|restaurant|market|shrine|temple/i.test(name);
    if (!isStore && productPatterns.some(p => p.test(name))) return false;
    return true;
  });
}

const OCR_CHAIN_FILTERS = [
  'mcdonald', 'starbucks', 'burger king', 'kfc', 'subway', 'wendy',
  'familymart', 'family mart', '7-eleven', '7eleven', 'lawson', 'ministop',
  "gold's gym", 'anytime fitness', 'planet fitness',
  'big c', 'tesco', 'carrefour', 'kaufland', 'walmart', 'costco', 'ozeki',
  'h&m', 'zara', 'forever 21', 'uniqlo',
  'docomo', 'softbank', 'mizuho bank', 'smbc', 'mufg',
];

function filterOcrVagueLocations(locations: Location[]): Location[] {
  const vagueAreaPatterns = [
    /district$/i, /\-gu$/i, /\-dong$/i, /\-si$/i, /\-gun$/i,
    /ward$/i, /airport$/i, /\bstation$/i, /\bcity$/i,
  ];

  const singleWordAreas = new Set([
    'shibuya', 'shinjuku', 'ginza', 'roppongi', 'harajuku', 'akihabara',
    'asakusa', 'ikebukuro', 'ueno', 'odaiba', 'omotesando', 'daikanyama',
    'shimokitazawa', 'nakameguro', 'ebisu', 'yoyogi', 'kichijoji',
    'gangnam', 'hongdae', 'myeongdong', 'insadong', 'itaewon',
    'sukhumvit', 'silom', 'sathorn', 'siam',
  ]);

  return locations.filter(loc => {
    if (loc.source !== 'ocr') return true;
    const name = normalizeForFilter(loc.name.toLowerCase().trim());
    if (vagueAreaPatterns.some(p => p.test(name))) return false;
    if (singleWordAreas.has(name)) return false;
    if (OCR_CHAIN_FILTERS.some(chain => name.includes(chain))) return false;
    return true;
  });
}

function filterBroadCityNames(locations: Location[], primaryLocation?: string): Location[] {
  const primaryParts = new Set<string>();
  if (primaryLocation) {
    primaryLocation.split(',').forEach(part => {
      const trimmed = part.trim().toLowerCase();
      if (trimmed.length > 1) primaryParts.add(trimmed);
    });
  }

  const broadNames = new Set([
    'france', 'germany', 'italy', 'spain', 'portugal', 'switzerland',
    'japan', 'china', 'korea', 'south korea', 'thailand', 'vietnam', 'indonesia',
    'usa', 'uk', 'england', 'australia', 'canada', 'mexico', 'brazil',
    'philippines', 'malaysia', 'singapore', 'taiwan', 'hong kong', 'india',
    'turkey', 'greece', 'croatia', 'czech republic', 'netherlands', 'belgium',
    'europe', 'asia', 'africa', 'america', 'north america', 'south america',
    'southeast asia', 'east asia', 'middle east',
    'tokyo', 'osaka', 'kyoto', 'paris', 'london', 'new york', 'rome',
    'bangkok', 'seoul', 'taipei', 'berlin', 'barcelona', 'madrid',
    'amsterdam', 'prague', 'vienna', 'budapest', 'lisbon', 'athens',
    'istanbul', 'dubai', 'singapore', 'hong kong', 'sydney', 'melbourne',
    'toronto', 'vancouver', 'los angeles', 'san francisco', 'chicago',
    'nice', 'cannes', 'antibes', 'marseille', 'lyon', 'bordeaux',
    'florence', 'venice', 'milan', 'naples', 'bologna', 'turin',
    'munich', 'hamburg', 'cologne', 'frankfurt',
    'manila', 'cebu', 'bali', 'hanoi', 'ho chi minh city', 'saigon',
    'kuala lumpur', 'penang', 'chiang mai', 'phuket',
    'yokohama', 'kobe', 'nara', 'hiroshima', 'fukuoka', 'sapporo',
    'busan', 'jeju', 'incheon',
  ]);

  return locations.filter(loc => {
    const name = normalizeForFilter(loc.name.toLowerCase().trim());
    if (primaryParts.has(name)) return false;
    if (broadNames.has(name)) return false;
    return true;
  });
}

function filterInvalidTimestamps(locations: Location[], videoDurationSeconds: number): Location[] {
  if (!videoDurationSeconds || videoDurationSeconds <= 0) return locations;
  return locations.filter(loc => {
    if (loc.timestampSeconds !== undefined && loc.timestampSeconds > videoDurationSeconds) return false;
    return true;
  });
}

function filterDuplicateTimestamps(locations: Location[]): Location[] {
  const timestampCounts: Record<number, number> = {};
  const timestampFirstSeen: Record<number, number> = {};

  locations.forEach((loc, index) => {
    if (loc.timestampSeconds !== undefined) {
      const ts = loc.timestampSeconds;
      timestampCounts[ts] = (timestampCounts[ts] || 0) + 1;
      if (timestampFirstSeen[ts] === undefined) timestampFirstSeen[ts] = index;
    }
  });

  return locations.filter((loc, index) => {
    if (loc.timestampSeconds === undefined) return true;
    const ts = loc.timestampSeconds;
    if (timestampCounts[ts] > 1) {
      return timestampFirstSeen[ts] === index;
    }
    return true;
  });
}

function correctCategory(name: string, category: string): string {
  const lowerName = name.toLowerCase();

  const foodKeywords = [
    'restaurant', 'ristorante', 'trattoria', 'osteria', 'pizzeria', 'pizza',
    'cafe', 'café', 'coffee', 'bakery', 'boulangerie', 'pâtisserie', 'patisserie',
    'bar ', 'pub ', 'bistro', 'brasserie', 'tavern', 'taverna',
    'ramen', 'sushi', 'izakaya', 'yakiniku', 'udon', 'soba', 'tempura',
    'gelateria', 'gelato', 'forno', 'panificio',
    'food', 'kitchen', 'diner', 'grill', 'bbq',
    'dim sum', 'noodle', 'dumpling', 'wonton',
    'tea house', 'teahouse', 'bubble tea', 'boba',
  ];
  const attractionKeywords = [
    'museum', 'gallery', 'castle', 'palace', 'cathedral', 'basilica', 'church',
    'temple', 'shrine', 'mosque', 'monastery',
    'colosseum', 'coliseum', 'tower', 'bridge', 'gate', 'steps', 'fountain',
    'park', 'garden', 'zoo', 'aquarium',
    'ruins', 'archaeological', 'monument', 'memorial', 'statue',
  ];
  const shoppingKeywords = [
    'market', 'mercato', 'marché', 'bazaar', 'souk',
    'mall', 'department store', 'outlet',
    'boutique', 'shop', 'store',
  ];

  if (foodKeywords.some(kw => lowerName.includes(kw))) {
    if (category.toLowerCase() !== 'food') return 'Food';
  }
  if (attractionKeywords.some(kw => lowerName.includes(kw))) {
    if (!['attraction', 'viewpoint', 'museum'].includes(category.toLowerCase())) return 'Attraction';
  }
  if (shoppingKeywords.some(kw => lowerName.includes(kw))) {
    const isFoodRelated = foodKeywords.some(kw => lowerName.includes(kw));
    if (!isFoodRelated && !['shopping', 'market'].includes(category.toLowerCase())) return 'Shopping';
  }
  return category;
}

function getSourceInstructions(source: ExtractionSource): string {
  switch (source) {
    case 'description':
      return `SOURCE TYPE: Video Description
This text is from the video's description box. It may contain:
- Place names the creator listed
- Timestamps with location names
- Affiliate links and discount codes (IGNORE these)
- Social media handles (IGNORE these)

Extract timestamps directly if they appear in format like "2:30 Place Name".`;

    case 'ocr':
      return `SOURCE TYPE: Video Frame Text (OCR)
This text was extracted from video frames using OCR.

CRITICAL OCR-SPECIFIC RULES:
- ONLY extract locations the creator INTENTIONALLY visited
- Do NOT extract brands/restaurants visible in the BACKGROUND
- Prefer FEWER locations with HIGH confidence
- Do NOT extract neighborhood/district/city names from text overlays
- Do NOT extract chain stores visible in passing`;

    case 'captions':
      return `SOURCE TYPE: Auto-Generated Captions/Transcript

CAPTION-SPECIFIC RULES:
- Auto-captions frequently misspell proper nouns - CORRECT them
- Extract timestamp where they ARRIVE at a place, not where they mention planning to go
- "we're at X" or "this is X" are strong signals of a visit`;
  }
}

function normalizePrimaryLocation(location: string): string {
  const standaloneRegions: Record<string, string> = {
    'hong kong, china': 'Hong Kong',
    'macau, china': 'Macau',
    'macao, china': 'Macau',
  };
  const lower = location.toLowerCase().trim();
  return standaloneRegions[lower] || location;
}

export async function extractLocations(
  text: string,
  videoTitle: string,
  source: ExtractionSource = 'description'
): Promise<ExtractionResult> {
  const startTime = Date.now();

  try {
    const genAI = getClient();
    const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

    const sourceInstructions = getSourceInstructions(source);
    const confidenceInstruction = source === 'ocr'
      ? `6. "confidence" - Rate 1-5 how confident you are this is a real visited location. ONLY include confidence 3+.`
      : '';
    const confidenceField = source === 'ocr' ? `      "confidence": 3-5` : '';

    const prompt = `You are analyzing a YouTube travel video to extract locations the creator ACTUALLY VISITED.

Video Title: ${videoTitle}

${sourceInstructions}

Content:
${text}

FIRST, identify the PRIMARY LOCATION (city and country) from the video title.

CRITICAL: ONLY EXTRACT PLACES THEY ARE CURRENTLY AT
✅ INCLUDE: "we are here at", "we're at", "this is", "we came to", "we stopped by"
❌ EXCLUDE: "tomorrow we're going to", "we're planning to visit", "you should check out"

Extract locations with SPECIFIC NAMES:
- Restaurants, cafes, food stalls
- Tourist attractions and landmarks
- Hotels and accommodations
- Shopping stores, markets

DO NOT EXTRACT:
- City/country names as standalone locations
- Generic services (ATMs, banks, hospitals)
- Transportation

For each location, provide:
1. Correct name
2. Category: "Food", "Attraction", "Shopping", "Hotel", "Museum"
3. Concise notes (one sentence)
4. "area" - specific neighborhood/district
5. "timestamp" - from [MM:SS] prefix. NEVER fabricate.
${confidenceInstruction}

Return as JSON:
{
  "primaryLocation": "City, Country",
  "locations": [
    {
      "name": "Location Name",
      "category": "Food/Attraction/Shopping/Hotel",
      "notes": "Brief description",
      "area": "Neighborhood",
      "timestamp": "MM:SS or null"${confidenceField ? ',\n' + confidenceField : ''}
    }
  ]
}

Return ONLY the JSON object.`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const responseText = response.text();

    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Failed to parse Gemini response');

    const parsed = JSON.parse(jsonMatch[0]);
    const rawLocations: Array<{
      name: string;
      category?: string;
      notes?: string;
      area?: string;
      timestamp?: string;
      confidence?: number;
    }> = parsed.locations || [];

    const locations: Location[] = rawLocations
      .filter(loc => {
        if (source === 'ocr' && loc.confidence !== undefined && loc.confidence < 3) return false;
        return true;
      })
      .map(loc => {
        const location: Location = {
          name: loc.name,
          category: correctCategory(loc.name, loc.category || 'Attraction'),
          notes: loc.notes || null,
          area: loc.area || null,
          source,
        };
        if (loc.timestamp && loc.timestamp !== 'null') {
          location.timestamp = loc.timestamp;
          const parts = loc.timestamp.split(':').map(Number);
          if (parts.length === 2) location.timestampSeconds = parts[0] * 60 + parts[1];
          else if (parts.length === 3) location.timestampSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
        }
        return location;
      });

    // Same-source dedup by name
    const deduped = new Map<string, Location>();
    for (const loc of locations) deduped.set(loc.name.toLowerCase().trim(), loc);
    const dedupedLocations = Array.from(deduped.values());

    const processingTime = (Date.now() - startTime) / 1000;

    return {
      success: true,
      locations: dedupedLocations,
      primaryLocation: normalizePrimaryLocation(parsed.primaryLocation || ''),
      processingTime,
    };
  } catch (err) {
    const e = err as Error;
    return { success: false, locations: [], error: e.message };
  }
}

/**
 * Merge locations from multiple sources and run the full filter pipeline
 */
export function mergeAndFilterLocations(
  results: ExtractionResult[],
  videoDurationSeconds: number = 0,
  primaryLocation?: string,
): { locations: Location[]; filterPipeline: string } {
  const allLocations: Location[] = [];
  for (const result of results) {
    if (!result.success) continue;
    allLocations.push(...result.locations);
    if (!primaryLocation && result.primaryLocation) {
      primaryLocation = result.primaryLocation;
    }
  }

  const deduplicated = deduplicateLocations(allLocations);
  const noVague = filterVagueLocations(deduplicated);
  const noOcrVague = filterOcrVagueLocations(noVague);
  const noBroadCities = filterBroadCityNames(noOcrVague, primaryLocation);
  const validTimestamps = filterInvalidTimestamps(noBroadCities, videoDurationSeconds);
  const filtered = filterDuplicateTimestamps(validTimestamps);

  const filterPipeline = `${allLocations.length}->${deduplicated.length}->${noVague.length}->${noOcrVague.length}->${noBroadCities.length}->${validTimestamps.length}->${filtered.length}`;

  const sorted = filtered.sort((a, b) => {
    if (a.timestampSeconds && b.timestampSeconds) return a.timestampSeconds - b.timestampSeconds;
    if (a.timestampSeconds) return -1;
    if (b.timestampSeconds) return 1;
    return 0;
  });

  return { locations: sorted, filterPipeline };
}
