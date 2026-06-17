/**
 * Video OCR via Gemini 2.5 Flash — native video understanding
 * Target: 0.4 fps coverage with multi-pass for long videos
 */

import { GoogleGenAI } from '@google/genai';
import { OcrResult } from './types';

/**
 * OCR via YouTube URL direct — Gemini can ingest YouTube URLs natively
 */
async function ocrViaYouTubeUrl(
  youtubeUrl: string,
  durationSeconds: number,
  apiKey: string,
  fps: number
): Promise<OcrResult> {
  const startTime = Date.now();

  const ai = new GoogleGenAI({ apiKey });

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [{
      role: 'user',
      parts: [
        {
          fileData: {
            fileUri: youtubeUrl,
            mimeType: 'video/*',
          },
          videoMetadata: {
            fps,
            startOffset: '0s',
            endOffset: '9999s',
          },
        } as any,
        {
          text: `You are analyzing a video to extract all visible text related to locations.

Extract ALL visible text focusing on:

PRIORITY (most important):
- Restaurant names, cafe names, bar names, shop names
- Business names and store signs
- Street names and addresses
- Building names, hotel names, landmark names

ALSO EXTRACT:
- Text overlays and captions added by the video creator
- Menu headers or titles that mention a place name
- Any signage showing a location name

TIMESTAMP INSTRUCTIONS:
- For each text you find, estimate WHEN in the video it appears
- Use absolute timestamps from the video start in seconds
- Be as precise as possible

Return as: "text@timestamp" pairs, comma-separated. For example:
"Cafe Paris@45, Tokyo Tower@120, Shibuya Crossing@180"

If no location-related text is visible, return: "no text found"`,
        },
      ],
    }],
    config: {
      thinkingConfig: { thinkingBudget: 0 },
      mediaResolution: 'MEDIA_RESOLUTION_LOW' as any,
    },
  });

  const rawText = response.text?.trim() || '';
  const processingTime = (Date.now() - startTime) / 1000;

  const parsed = parseOcrResponse(rawText);

  return {
    success: true,
    ocrText: parsed.fullText,
    textWithTimestamps: parsed.items,
    processingTime,
    method: 'youtube-url-direct',
    fps,
  };
}

/**
 * Parse Gemini OCR response: "text@timestamp, text@timestamp, ..."
 */
function parseOcrResponse(rawText: string): {
  fullText: string;
  items: NonNullable<OcrResult['textWithTimestamps']>;
} {
  const textFrequency: Record<string, { count: number; timestamps: number[] }> = {};

  if (rawText.toLowerCase().includes('no text found')) {
    return { fullText: '', items: [] };
  }

  const segments = rawText
    .split(',')
    .map(t => t.trim())
    .filter(t => t && t.length > 2 && !t.toLowerCase().includes('no text'));

  segments.forEach(segment => {
    let text = segment;
    let timestamp: number | null = null;

    const atMatch = segment.match(/^(.+?)@(\d+)$/);
    if (atMatch) {
      text = atMatch[1].trim();
      timestamp = parseInt(atMatch[2], 10);
    }

    // Fix Gemini MMSS bug
    if (timestamp !== null && timestamp >= 100) {
      const mm = Math.floor(timestamp / 100);
      const ss = timestamp % 100;
      timestamp = mm * 60 + ss;
    }

    if (!text || text.length < 2) return;

    if (!textFrequency[text]) {
      textFrequency[text] = { count: 0, timestamps: [] };
    }
    textFrequency[text].count++;
    if (timestamp !== null && !textFrequency[text].timestamps.includes(timestamp)) {
      textFrequency[text].timestamps.push(timestamp);
    }
  });

  const items = Object.entries(textFrequency).map(([text, data]) => {
    data.timestamps.sort((a, b) => a - b);
    const earliest = data.timestamps.length > 0 ? data.timestamps[0] : null;
    let formatted: string | null = null;
    if (earliest !== null) {
      const m = Math.floor(earliest / 60);
      const s = earliest % 60;
      formatted = `${m}:${s.toString().padStart(2, '0')}`;
    }
    return {
      text,
      timestamp: earliest,
      timestampFormatted: formatted,
      frequency: data.count,
      source: 'ocr' as const,
    };
  });

  const fullText = Object.keys(textFrequency).join(' ').replace(/\s+/g, ' ').trim();

  return { fullText, items };
}

/**
 * Merge two OcrResults by deduplicating text entries
 */
function mergeOcrResults(a: OcrResult, b: OcrResult): OcrResult {
  const seenTexts = new Set<string>();
  const merged: NonNullable<OcrResult['textWithTimestamps']> = [];

  for (const item of [...(a.textWithTimestamps || []), ...(b.textWithTimestamps || [])]) {
    const key = item.text.toLowerCase();
    if (!seenTexts.has(key)) {
      seenTexts.add(key);
      merged.push(item);
    }
  }

  const fullText = merged.map(i => i.text).join(' ').replace(/\s+/g, ' ').trim();

  return {
    success: true,
    ocrText: fullText,
    textWithTimestamps: merged,
    processingTime: (a.processingTime || 0) + (b.processingTime || 0),
    method: 'youtube-url-direct',
    fps: 0.4,
  };
}

/**
 * Multi-pass OCR targeting 0.4 fps effective coverage
 * - Videos ≤ 60 min: single pass at 0.4 fps
 * - Videos > 60 min: two passes at 0.2 fps each, merged
 */
export async function ocrVideoMultiPass(youtubeUrl: string, durationSeconds: number = 0): Promise<OcrResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return { success: false, error: 'GEMINI_API_KEY not set' };

  try {
    if (durationSeconds > 3600) {
      // Long video: two passes at 0.2 fps
      const pass1 = await ocrViaYouTubeUrl(youtubeUrl, durationSeconds, apiKey, 0.2);

      let pass2: OcrResult;
      try {
        pass2 = await ocrViaYouTubeUrl(youtubeUrl, durationSeconds, apiKey, 0.2);
      } catch {
        // If second pass fails, return first pass results
        if (pass1.success && pass1.ocrText) return pass1;
        return { success: false, error: 'OCR returned no text' };
      }

      if (pass1.success && pass2.success) {
        return mergeOcrResults(pass1, pass2);
      }
      // Return whichever succeeded
      if (pass1.success && pass1.ocrText) return pass1;
      if (pass2.success && pass2.ocrText) return pass2;
      return { success: false, error: 'OCR returned no text' };
    } else {
      // Short/medium video: single pass at 0.4 fps
      const result = await ocrViaYouTubeUrl(youtubeUrl, durationSeconds, apiKey, 0.4);
      if (result.success && result.ocrText && result.ocrText.length > 0) {
        return result;
      }
      return { success: false, error: 'OCR returned no text' };
    }
  } catch (err) {
    const e = err as Error;
    return { success: false, error: `OCR failed: ${e.message}` };
  }
}

/**
 * Single-pass OCR (kept for backwards compatibility)
 */
export async function ocrVideo(youtubeUrl: string, durationSeconds: number = 0): Promise<OcrResult> {
  return ocrVideoMultiPass(youtubeUrl, durationSeconds);
}
