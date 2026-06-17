import { execSync } from 'child_process';
import { readFileSync, existsSync, unlinkSync, mkdirSync, readdirSync } from 'fs';
import { ScrapeResult, TranscriptSegment } from './types';

function extractVideoId(url: string): string | null {
  const match = url.match(/(?:v=|\/shorts\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function cleanupTempFiles(basePath: string) {
  try {
    const dir = basePath.substring(0, basePath.lastIndexOf('/'));
    const prefix = basePath.substring(basePath.lastIndexOf('/') + 1);
    const files = readdirSync(dir).filter(f => f.startsWith(prefix));
    files.forEach(f => { try { unlinkSync(`${dir}/${f}`); } catch {} });
  } catch {}
}

function findSubtitleFile(basePath: string): { path: string; lang: string } | null {
  const dir = basePath.substring(0, basePath.lastIndexOf('/'));
  const prefix = basePath.substring(basePath.lastIndexOf('/') + 1);

  try {
    const files = readdirSync(dir).filter(f => f.startsWith(prefix) && f.endsWith('.json3'));

    // Prefer English
    const enFile = files.find(f => f.includes('.en.'));
    if (enFile) return { path: `${dir}/${enFile}`, lang: 'en' };

    // Take any available language
    if (files.length > 0) {
      const langMatch = files[0].match(/\.([a-z]{2}(?:-[a-zA-Z]+)?)\.json3$/);
      const lang = langMatch ? langMatch[1] : 'unknown';
      return { path: `${dir}/${files[0]}`, lang };
    }
  } catch {}

  return null;
}

function parseSubtitleEvents(subData: { events?: Array<{ tStartMs?: number; segs?: Array<{ utf8: string }> }> }): TranscriptSegment[] {
  return (subData.events || [])
    .filter(e => e.segs)
    .map(e => {
      const seconds = Math.floor((e.tStartMs || 0) / 1000);
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      const text = e.segs!.map(s => s.utf8).join('').trim();
      return {
        timestamp: `${mins}:${secs.toString().padStart(2, '0')}`,
        text,
        seconds,
      };
    })
    .filter(s => s.text);
}

export async function scrapeTranscript(youtubeUrl: string): Promise<ScrapeResult> {
  try {
    const videoId = extractVideoId(youtubeUrl);
    if (!videoId) {
      return { success: false, error: 'Invalid YouTube URL' };
    }

    // Normalize URL to just the video ID (strips &t=, &list=, etc.)
    youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;

    const tmpDir = '/tmp/pd-scrape';
    if (!existsSync(tmpDir)) mkdirSync(tmpDir, { recursive: true });

    const basePath = `${tmpDir}/${videoId}`;
    cleanupTempFiles(basePath);

    // Step 1: Get video info + English subtitles
    try {
      execSync(
        `yt-dlp --write-auto-sub --write-sub --sub-lang en --sub-format json3 --skip-download --write-info-json -o "${basePath}" "${youtubeUrl}"`,
        { timeout: 60000, encoding: 'utf-8' }
      );
    } catch (e) {
      const err = e as { stderr?: string; stdout?: string; message?: string };
      const detail = err.stderr || err.stdout || err.message || 'Unknown error';
      return { success: false, error: `yt-dlp failed: ${detail}` };
    }

    // Parse video info
    const infoPath = `${basePath}.info.json`;
    let title = '';
    let channelName = '';
    let description = '';
    let duration = 0;

    if (existsSync(infoPath)) {
      const info = JSON.parse(readFileSync(infoPath, 'utf-8'));
      title = info.title || '';
      channelName = info.channel || info.uploader || '';
      description = info.description || '';
      duration = info.duration || 0;
    }

    // Check for subtitle file (English)
    let subFile = findSubtitleFile(basePath);

    // Step 2: If no English subs, try other languages
    if (!subFile && existsSync(infoPath)) {
      const info = JSON.parse(readFileSync(infoPath, 'utf-8'));
      const manualLangs = Object.keys(info.subtitles || {}).filter(l => !l.startsWith('en'));
      const originalLang = info.language || '';
      const autoLangs = Object.keys(info.automatic_captions || {}).filter(l => !l.startsWith('en'));

      // Prefer: manual subs > original language auto-captions > any auto-captions
      const fallbackLang = manualLangs[0]
        || (originalLang && autoLangs.includes(originalLang) ? originalLang : null)
        || autoLangs[0];

      if (fallbackLang) {
        try {
          execSync(
            `yt-dlp --write-auto-sub --write-sub --sub-lang "${fallbackLang}" --sub-format json3 --skip-download -o "${basePath}" "${youtubeUrl}"`,
            { timeout: 60000, encoding: 'utf-8' }
          );
          subFile = findSubtitleFile(basePath);
        } catch {}
      }
    }

    // If no subtitles at all, return success with empty transcript (OCR will be tried next)
    if (!subFile) {
      cleanupTempFiles(basePath);
      return {
        success: true,
        title,
        channelName,
        description,
        duration,
        segments: [],
        transcript: '',
      };
    }

    // Parse subtitle file
    const subData = JSON.parse(readFileSync(subFile.path, 'utf-8'));
    const segments = parseSubtitleEvents(subData);
    let transcript = segments.map(s => `[${s.timestamp}] ${s.text}`).join('\n');

    // If non-English, add a note for Gemini to translate
    if (subFile.lang !== 'en' && subFile.lang !== 'unknown') {
      transcript = `[Note: This transcript is in ${subFile.lang}. Please translate and use it for the English description.]\n\n${transcript}`;
    }

    cleanupTempFiles(basePath);

    return {
      success: true,
      title,
      channelName,
      description,
      duration,
      segments,
      transcript,
    };
  } catch (error) {
    const err = error as Error;
    return { success: false, error: err.message };
  }
}
