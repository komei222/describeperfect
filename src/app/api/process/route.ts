import { NextRequest } from 'next/server';
import { scrapeTranscript } from '@/lib/scrape-transcript';
import { generateDescription } from '@/lib/generate-description';
import { ocrVideoMultiPass } from '@/lib/ocr-video';
import { researchKeywords, researchContentKeywords, extractContentEntities, mergeKeywordResults, KeywordResearchResult } from '@/lib/keyword-research';
import { getCachedResult, saveResult, logProcessingEvent } from '@/lib/cache-service';
import { BuilderData, OcrResult } from '@/lib/types';
import { getUserCredits, getIPCredits, deductUserCredit, deductIPCredit, hashIP, getClientIP } from '@/lib/credits';

export const maxDuration = 120;

function sendEvent(controller: ReadableStreamDefaultController, data: object) {
  const encoder = new TextEncoder();
  controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
}

function extractVideoId(url: string): string | null {
  const match = url.match(/(?:v=|\/shorts\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { youtubeUrl, niche, userId } = body;

    if (!youtubeUrl) {
      return new Response(JSON.stringify({ error: 'Missing youtubeUrl' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // ── Credit gate ──────────────────────────────────────────────
    const ip = getClientIP(request);
    const ipHash = hashIP(ip);
    let hasCredits = true;

    // Outreach bypass: skip credit check with secret key
    const outreachKey = request.headers.get('x-outreach-key');
    const bypassCredits = outreachKey === process.env.OUTREACH_API_KEY;

    if (!bypassCredits) {
      try {
        if (userId) {
          const userCredits = await getUserCredits(userId);
          hasCredits = userCredits.unlimited || userCredits.credits > 0;
        } else {
          const ipCredits = await getIPCredits(ipHash);
          hasCredits = ipCredits.credits > 0;
        }
      } catch {
        // Fail-open: if credit check fails, allow the request
        hasCredits = true;
      }
    }

    if (!hasCredits) {
      return new Response(
        JSON.stringify({ error: 'No credits remaining', redirect: '/pricing' }),
        { status: 402, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const videoId = extractVideoId(youtubeUrl);

    const stream = new ReadableStream({
      async start(controller) {
        try {
          // ── Cache check ──────────────────────────────────────
          if (videoId) {
            const cached = await getCachedResult(videoId);
            if (cached) {
              logProcessingEvent({
                videoId, videoTitle: cached.videoTitle, channelName: cached.channelName,
                youtubeUrl, ipHash, userId: userId || null, cached: true,
                outreach: bypassCredits || undefined,
              }).catch(() => {});
              sendEvent(controller, {
                type: 'videoInfo',
                videoTitle: cached.videoTitle,
                channelName: cached.channelName,
                duration: 0,
                cached: true,
              });
              sendEvent(controller, {
                type: 'complete',
                ...cached,
              });
              controller.close();
              return;
            }
          }

          // ── Deduct credit (only for non-cached results) ─────
          if (!bypassCredits) {
            try {
              if (userId) {
                await deductUserCredit(userId);
              } else {
                await deductIPCredit(ipHash);
              }
            } catch {
              // Fail-open: don't block if deduction fails
            }
          }

          // ── Tier 1 + 3: yt-dlp (video info + subtitles) ─────
          sendEvent(controller, {
            type: 'status',
            message: 'Fetching video info...',
            step: 1,
          });

          const scrapeResult = await scrapeTranscript(youtubeUrl);

          if (!scrapeResult.success) {
            sendEvent(controller, {
              type: 'error',
              error: scrapeResult.error || 'Failed to fetch video info',
            });
            controller.close();
            return;
          }

          sendEvent(controller, {
            type: 'videoInfo',
            videoTitle: scrapeResult.title,
            channelName: scrapeResult.channelName,
            duration: scrapeResult.duration,
          });

          // ── Tier 2: OCR (only if no transcript) + Keyword Research (parallel) ─────────
          const hasTranscript = !!(scrapeResult.transcript && scrapeResult.transcript.trim());

          sendEvent(controller, {
            type: 'status',
            message: hasTranscript ? 'Researching keywords...' : 'Analyzing video frames...',
            step: 2,
          });

          const emptyKeywords: KeywordResearchResult = { keywords: [], seedPhrases: [] };
          const emptyOcr: OcrResult = { success: false, error: 'skipped' };
          const [ocrResult, keywordResult] = await Promise.all([
            hasTranscript
              ? Promise.resolve(emptyOcr)
              : ocrVideoMultiPass(youtubeUrl, scrapeResult.duration || 0),
            researchKeywords(scrapeResult.title || '', niche || undefined).catch(() => emptyKeywords),
          ]);

          // Build combined transcript for generation
          // Always include all available data: transcript + OCR + description
          const transcriptParts: string[] = [];

          if (scrapeResult.transcript) {
            transcriptParts.push('SUBTITLES/CAPTIONS:');
            transcriptParts.push(scrapeResult.transcript);
            transcriptParts.push('');
          }

          if (ocrResult.success && ocrResult.ocrText) {
            transcriptParts.push('VISIBLE TEXT FROM VIDEO (OCR):');
            transcriptParts.push(ocrResult.ocrText);
            transcriptParts.push('');
          }

          if (scrapeResult.description) {
            transcriptParts.push('VIDEO DESCRIPTION (from creator):');
            transcriptParts.push(scrapeResult.description);
          }

          // Need at least something to work with
          if (transcriptParts.length === 0) {
            sendEvent(controller, {
              type: 'error',
              error: 'No subtitles, visual text, or description available for this video',
            });
            controller.close();
            return;
          }

          // Replace the transcript with the combined data
          scrapeResult.transcript = transcriptParts.join('\n');

          // ── Phase 2: Content-aware keyword research ───────────
          const contentEntities = extractContentEntities(
            scrapeResult.transcript || '',
            ocrResult.textWithTimestamps || [],
            scrapeResult.title || '',
            scrapeResult.channelName || ''
          );
          const contentKeywordResult = await researchContentKeywords(contentEntities)
            .catch(() => emptyKeywords);
          const mergedKeywords = mergeKeywordResults(keywordResult, contentKeywordResult);

          // ── Tier 4: Generate description ─────────────────────
          sendEvent(controller, {
            type: 'status',
            message: 'Writing your description...',
            step: 3,
          });

          const descResult = await generateDescription(scrapeResult, niche || undefined, mergedKeywords);

          if (!descResult.success) {
            sendEvent(controller, {
              type: 'error',
              error: descResult.error || 'Failed to generate description',
            });
            controller.close();
            return;
          }

          // Build complete result
          const builderData: BuilderData = {
            videoTitle: scrapeResult.title || '',
            channelName: scrapeResult.channelName || '',
            youtubeUrl,
            niche: niche || '',
            chapters: descResult.chapters || '',
            summary: descResult.summary || '',
            seoDescription: descResult.seoDescription || '',
            tags: descResult.tags || [],
            hookIntro: descResult.hookIntro || '',
            chapterEmojis: descResult.chapterEmojis || {},
            locationDescriptions: descResult.locationDescriptions || {},
            locations: Object.keys(descResult.locationDescriptions || {}).map(name => ({
              name,
              category: '',
              notes: null,
              area: descResult.primaryLocation || null,
            })),
            primaryLocation: descResult.primaryLocation || '',
            researchedKeywords: mergedKeywords.keywords.length > 0 ? mergedKeywords.keywords : undefined,
          };

          // ── Log + save to cache ──────────────────────────────
          logProcessingEvent({
            videoId, videoTitle: builderData.videoTitle, channelName: builderData.channelName,
            youtubeUrl, ipHash, userId: userId || null, cached: false,
            outreach: bypassCredits || undefined,
          }).catch(() => {});
          if (videoId) {
            saveResult(videoId, builderData).catch(() => {});
          }

          sendEvent(controller, {
            type: 'complete',
            ...builderData,
          });

          controller.close();
        } catch (err) {
          const e = err as Error;
          sendEvent(controller, {
            type: 'error',
            error: e.message || 'An unexpected error occurred',
          });
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (err) {
    const e = err as Error;
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
