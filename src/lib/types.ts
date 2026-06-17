// ============================================================
// Shared types for DescribePerfect
// ============================================================

export interface TranscriptSegment {
  timestamp: string;
  text: string;
  seconds: number;
}

export interface ScrapeResult {
  success: boolean;
  title?: string;
  channelName?: string;
  description?: string;
  duration?: number; // video duration in seconds
  segments?: TranscriptSegment[];
  transcript?: string;
  error?: string;
}

export interface GeneratedDescription {
  success: boolean;
  chapters?: string;
  summary?: string;
  seoDescription?: string;
  tags?: string[];
  hookIntro?: string;
  chapterEmojis?: Record<string, string>;
  locationDescriptions?: Record<string, string>;
  primaryLocation?: string;
  fullDescription?: string;
  error?: string;
}

export type ExtractionSource = 'description' | 'ocr' | 'captions';

export interface Location {
  name: string;
  category: string;
  notes: string | null;
  area: string | null;
  timestamp?: string | null;
  timestampSeconds?: number;
  confidence?: number;
  source?: ExtractionSource;
}

export interface ExtractionResult {
  success: boolean;
  locations: Location[];
  primaryLocation?: string;
  processingTime?: number;
  error?: string;
}

export interface OcrResult {
  success: boolean;
  ocrText?: string;
  textWithTimestamps?: Array<{
    text: string;
    timestamp: number | null;
    timestampFormatted: string | null;
    frequency: number;
    source: 'ocr';
  }>;
  processingTime?: number;
  method?: string;
  fps?: number;
  error?: string;
}

export type Niche = 'travel' | 'food' | 'product-review' | 'fitness' | 'music' | '';

export interface BuilderData {
  videoTitle: string;
  channelName: string;
  youtubeUrl: string;
  niche: Niche;
  chapters: string;
  summary: string;
  seoDescription: string;
  tags: string[];
  hookIntro: string;
  chapterEmojis: Record<string, string>;
  locationDescriptions: Record<string, string>;
  locations: Location[];
  primaryLocation: string;
  researchedKeywords?: string[];
}

export interface ToggleState {
  hookIntro: boolean;
  summaryOfVideo: boolean;
  chapters: boolean;
  emojis: boolean;
  locationDescriptions: boolean;
  googleMapsLinks: boolean;
  thankYou: boolean;
  hashtags: boolean;
}

export interface ProcessingStep {
  id: string;
  label: string;
  status: 'pending' | 'loading' | 'complete' | 'error';
}
