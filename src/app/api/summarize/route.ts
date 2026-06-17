import { NextRequest, NextResponse } from 'next/server';
import { scrapeTranscript } from '@/lib/scrape-transcript';
import { getAdminDb } from '@/lib/firebase-admin';
import { getUserCredits, getIPCredits, deductUserCredit, deductIPCredit, hashIP, getClientIP } from '@/lib/credits';
import { GoogleGenerativeAI } from '@google/generative-ai';

export const maxDuration = 120;

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

export interface KeyMoment {
  seconds: number;
  timestamp: string;
  title: string;
  description: string;
}

export interface SummaryResult {
  videoId: string;
  title: string;
  channel: string;
  duration: number;
  summary: string;
  keyMoments: KeyMoment[];
  cached?: boolean;
  processedAt?: string;
}

function extractVideoId(url: string): string | null {
  const match = url.match(/(?:v=|\/shorts\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-user-id',
    'Content-Type': 'application/json',
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { youtubeUrl, userId } = body;

    if (!youtubeUrl) {
      return NextResponse.json({ error: 'Missing youtubeUrl' }, { status: 400, headers: corsHeaders() });
    }

    const videoId = extractVideoId(youtubeUrl);
    if (!videoId) {
      return NextResponse.json({ error: 'Invalid YouTube URL' }, { status: 400, headers: corsHeaders() });
    }

    // ── Credit gate ──────────────────────────────────────────────────────────
    const ip = getClientIP(request);
    const ipHash = hashIP(ip);
    let hasCredits = true;

    try {
      if (userId) {
        const userCredits = await getUserCredits(userId);
        hasCredits = userCredits.unlimited || userCredits.credits > 0;
      } else {
        const ipCredits = await getIPCredits(ipHash);
        hasCredits = ipCredits.credits > 0;
      }
    } catch {
      // Fail-open
      hasCredits = true;
    }

    if (!hasCredits) {
      return NextResponse.json(
        { error: 'No credits remaining', upgrade: true },
        { status: 402, headers: corsHeaders() }
      );
    }

    // ── Cache check ──────────────────────────────────────────────────────────
    const db = getAdminDb();
    const cacheRef = db.collection('summaryCache').doc(videoId);
    const cached = await cacheRef.get();

    if (cached.exists) {
      return NextResponse.json(
        { ...(cached.data() as SummaryResult), cached: true },
        { headers: corsHeaders() }
      );
    }

    // ── Scrape transcript ────────────────────────────────────────────────────
    const scrapeResult = await scrapeTranscript(youtubeUrl);

    if (!scrapeResult.success) {
      return NextResponse.json(
        { error: scrapeResult.error || 'Failed to fetch video transcript' },
        { status: 422, headers: corsHeaders() }
      );
    }

    // segments already have timestamp/text from scrapeTranscript
    const transcriptLines = scrapeResult.segments?.length
      ? scrapeResult.segments.map(s => `[${s.timestamp}] ${s.text}`).join('\n')
      : scrapeResult.transcript || '';

    if (!transcriptLines) {
      return NextResponse.json(
        { error: 'No captions available for this video. Try a video with subtitles enabled.' },
        { status: 422, headers: corsHeaders() }
      );
    }

    // ── Generate summary ─────────────────────────────────────────────────────
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.0-flash',
      generationConfig: { responseMimeType: 'application/json' },
    });

    const durationMins = Math.round((scrapeResult.duration || 0) / 60);
    const targetMoments = Math.min(15, Math.max(6, Math.floor(durationMins / 3)));

    const prompt = `You are summarizing a YouTube video for a viewer who wants the gist fast.

Video title: ${scrapeResult.title}
Channel: ${scrapeResult.channelName}
Duration: ${durationMins} minutes

Timestamped transcript:
${transcriptLines.slice(0, 50000)}

Return ONLY valid JSON in this exact shape:
{
  "summary": "3-4 sentences. Plain English. What this video covers and the key takeaway. Write for someone deciding whether to watch.",
  "keyMoments": [
    {
      "seconds": 0,
      "timestamp": "0:00",
      "title": "Short punchy title (4-7 words)",
      "description": "One sentence describing what happens here"
    }
  ]
}

Rules:
- Aim for ${targetMoments} key moments, evenly spread across the video
- timestamp format: "M:SS" for videos under 1 hour, "H:MM:SS" for longer
- seconds must be an integer matching the timestamp
- titles must be specific ("First $1 shawarma spot" not "Food stop")
- No markdown, no code fences, return raw JSON only`;

    const result = await model.generateContent(prompt);
    let text = result.response.text().trim();
    // Strip markdown code fences if present
    text = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();

    let parsed: { summary: string; keyMoments: KeyMoment[] };
    try {
      parsed = JSON.parse(text);
    } catch {
      return NextResponse.json({ error: 'AI response parse error' }, { status: 500, headers: corsHeaders() });
    }

    const summaryResult: SummaryResult = {
      videoId,
      title: scrapeResult.title ?? '',
      channel: scrapeResult.channelName ?? '',
      duration: scrapeResult.duration || 0,
      summary: parsed.summary,
      keyMoments: parsed.keyMoments,
      processedAt: new Date().toISOString(),
    };

    // ── Cache + deduct credit ────────────────────────────────────────────────
    await cacheRef.set(summaryResult);

    try {
      if (userId) {
        await deductUserCredit(userId);
      } else {
        await deductIPCredit(ipHash);
      }
    } catch {
      // Don't block on credit deduction failure
    }

    return NextResponse.json(summaryResult, { headers: corsHeaders() });

  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Processing failed';
    console.error('[/api/summarize]', message);
    return NextResponse.json({ error: message }, { status: 500, headers: corsHeaders() });
  }
}
