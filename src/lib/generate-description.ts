import { GoogleGenerativeAI } from '@google/generative-ai';
import { ScrapeResult, GeneratedDescription } from './types';
import { KeywordResearchResult } from './keyword-research';

let client: GoogleGenerativeAI | null = null;

function getClient(): GoogleGenerativeAI {
  if (!client) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY not set');
    client = new GoogleGenerativeAI(apiKey);
  }
  return client;
}

export async function generateDescription(
  scrapeResult: ScrapeResult,
  niche?: string,
  keywords?: KeywordResearchResult
): Promise<GeneratedDescription> {
  try {
    const genAI = getClient();
    const model = genAI.getGenerativeModel({
      model: 'gemini-2.0-flash',
      generationConfig: { responseMimeType: 'application/json' },
    });

    const nicheContext = getNicheContext(niche);
    const keywordContext = getKeywordContext(keywords);

    const prompt = `You are an expert YouTube SEO consultant creating a perfect description for a YouTube video.

VIDEO TITLE: ${scrapeResult.title}
CHANNEL: ${scrapeResult.channelName}
${niche ? `NICHE: ${niche}` : ''}

VIDEO DESCRIPTION (from creator):
${scrapeResult.description || 'No description provided'}

TRANSCRIPT WITH TIMESTAMPS:
${scrapeResult.transcript}

${nicheContext}
${keywordContext}
YOUR TASK: Generate a complete, SEO-optimized YouTube description with chapters, plus extra metadata for a Description Builder tool.

Generate the following sections:

## 1. CHAPTERS (YouTube Timestamps)
- Analyze the transcript to identify major topic shifts, segments, or sections
- Create timestamps in YouTube format: "0:00 Introduction"
- First chapter MUST start at 0:00
- Aim for 5-15 chapters depending on video length
- Chapter titles should be descriptive and include relevant keywords
- Each chapter title should be 3-8 words, clear and compelling
- Do NOT include emojis in chapter titles — emojis are handled separately in the chapterEmojis field
- Chapters should represent meaningful segments, not every minor topic change
- SKIP any sponsored segments, affiliate promotions, or ad reads (e.g. "Staying Safe Online with Surfshark", "This video is sponsored by NordVPN", "Use code X for 20% off"). Do NOT create chapters for these — just omit them entirely
${nicheContext ? '' : `
- For travel videos: chapter by location visited
- For product reviews: chapter by product reviewed
- For cooking: chapter by recipe or technique
- For fitness: chapter by exercise or routine segment
- For music mixes: chapter by track (if identifiable)
- For tutorials: chapter by concept or step`}

## 2. SUMMARY (2-3 sentences)
- Written in FIRST PERSON — describe what the creator did and experienced (e.g. "I explored...", "I tried...")
- Include the main topic and what viewers will learn/see
- Use natural language, not keyword stuffing
- This should feel like a personal recap, NOT a promotional teaser
- Do NOT mention any sponsorships, affiliate products, or ad segments (e.g. VPNs, discount codes, sponsored products)

## 3. SEO DESCRIPTION (concise summary + bullet points)
- Write ONE short engaging summary paragraph (2-3 sentences max) that captures the essence of the video
- Then add an "In this video:" section with 4-6 bullet points listing key highlights
- Use bullet character "•" for each point
- Keep the total under 100 words
- Include relevant keywords naturally
- Do NOT include social media links or subscribe prompts (creator will add those)
- Format example:
  "Short engaging summary here in 2-3 sentences.

  In this video:
  • First highlight
  • Second highlight
  • Third highlight"

## 4. TAGS (10-15 relevant tags)
- Mix of broad and specific/long-tail keywords
- Include the main topic, subtopics, and related search terms

## 5. HOOK INTRO (1 line)
- A standalone attention-grabbing opening line for the description
- Should evoke curiosity, excitement, or FOMO
- Maximum 120 characters
- IMPORTANT: Write the hook as a DESCRIPTIVE teaser about the video content — NOT in first person. Do NOT use "I", "me", "my" in the hook. Instead, describe what the video contains or what viewers will see.
- The hook should feel DIFFERENT from the summary — the summary is a personal first-person recap, the hook is a punchy promotional teaser
- Good examples: "Temples, bamboo forests, and the BEST matcha in Kyoto!" / "The hidden ramen spot that locals DON'T want you to know about..."
- Bad examples: "Come explore Kyoto with me!" / "Join me as I try the best ramen!"

## 6. CHAPTER EMOJIS
- You MUST provide an emoji for EVERY chapter title — no exceptions
- Map each chapter title to a single emoji
- Example: {"Introduction": "👋", "Shibuya Crossing": "🏙️", "Best Ramen Shop": "🍜", "Final Thoughts": "💭"}

## 7. LOCATION DESCRIPTIONS (if travel/food video)
- For each named location mentioned in the video, provide a 1-line description
- Map location name to description
- Location names must be real, specific, searchable place names — never include "(Unnamed)", "(Unknown)", or vague labels
- Only include locations you can confidently identify from the video — skip anything uncertain
- Example: {"Tsukiji Outer Market": "Historic Tokyo fish market with street food stalls", "Senso-ji Temple": "Tokyo's oldest Buddhist temple in Asakusa"}
- Return empty object {} if no specific locations

## 8. PRIMARY LOCATION
- Identify the city and country where this video takes place (e.g. "Barcelona, Spain", "Tokyo, Japan")
- This is used to improve Google Maps search accuracy for the locations above
- Return empty string "" if unknown

Return your response as a JSON object:
{
  "chapters": "0:00 Introduction\\n0:45 First Topic\\n...",
  "summary": "Two to three sentence summary...",
  "seoDescription": "Full SEO-optimized description text...",
  "tags": ["tag1", "tag2", "tag3", ...],
  "hookIntro": "Attention-grabbing one-liner...",
  "chapterEmojis": {"Chapter Title": "emoji", ...},
  "locationDescriptions": {"Location Name": "one-line description", ...},
  "primaryLocation": "City, Country"
}

IMPORTANT:
- Write EVERYTHING in FIRST PERSON as if the YouTuber themselves wrote it. Use "I", "me", "my" — NEVER refer to the creator by name in third person. For example, write "Join me as I explore..." NOT "Join [Name] as she explores..."
- Chapters MUST use exact timestamps from the transcript - NEVER fabricate timestamps
- Round timestamps to the nearest logical segment start
- The description should feel engaging, emotion-evoking, warm, and authentic — never robotic or generic
- The reader should feel something (excitement, curiosity, craving, wanderlust) within the first sentence
- Focus on searchable terms viewers would actually type into YouTube
- EXCLUDE all sponsorship/affiliate content: Do not include sponsored segments, ad reads, affiliate promotions, discount codes, or sponsor product mentions (e.g. VPN sponsors like Surfshark/NordVPN, mobile game sponsors, etc.) in ANY section — not in chapters, summary, seoDescription, tags, or hookIntro
- NEVER mention the number of chapters, timestamps, or the description format itself in any output field. The hookIntro, summary, and seoDescription should describe the VIDEO CONTENT — never reference "chapters", "timestamps", "X locations", or any structural element of the description. Bad: "14 chapters with timestamps" / "Complete guide with timestamps and locations". Good: "From hidden temples to the best ramen in Sapporo..."

Return ONLY the JSON object, no additional text.`;

    const result = await model.generateContent(prompt);
    const response = await result.response;
    const responseText = response.text();

    let parsed;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      // Strip BOM, markdown fences, and extract JSON object
      let text = responseText.replace(/^\uFEFF/, '').trim();
      text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('Failed to parse Gemini response as JSON');
      }
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        // Fix invalid escape sequences and control characters
        const cleaned = jsonMatch[0]
          // Fix invalid backslash escapes (e.g. \' \. \:) — must come first
          .replace(/\\(?!["\\/bfnrtu])/g, '\\\\')
          // Fix unescaped control characters inside strings
          .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
          // Fix raw newlines/tabs inside JSON string values
          .replace(/(?<=":[ ]*"[^"]*)\n/g, '\\n')
          .replace(/(?<=":[ ]*"[^"]*)\t/g, '\\t');
        try {
          parsed = JSON.parse(cleaned);
        } catch (e2) {
          // Last resort: try to fix by replacing all raw newlines
          const aggressive = jsonMatch[0]
            .replace(/\r\n/g, '\\n')
            .replace(/\n/g, '\\n')
            .replace(/\t/g, '\\t')
            .replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
          parsed = JSON.parse(aggressive);
        }
      }
    }

    const fullDescription = buildFullDescription(
      parsed.chapters,
      parsed.seoDescription,
      parsed.tags,
    );

    return {
      success: true,
      chapters: parsed.chapters,
      summary: parsed.summary,
      seoDescription: parsed.seoDescription,
      tags: parsed.tags,
      hookIntro: parsed.hookIntro || '',
      chapterEmojis: parsed.chapterEmojis || {},
      locationDescriptions: parsed.locationDescriptions || {},
      primaryLocation: parsed.primaryLocation || '',
      fullDescription,
    };
  } catch (error) {
    const err = error as Error;
    return {
      success: false,
      error: err.message,
    };
  }
}

function buildFullDescription(
  chapters: string,
  seoDescription: string,
  tags: string[],
): string {
  const lines: string[] = [];
  lines.push(seoDescription);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push('CHAPTERS:');
  lines.push(chapters);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`Tags: ${tags.join(', ')}`);
  return lines.join('\n');
}

function getKeywordContext(keywords?: KeywordResearchResult): string {
  if (!keywords || keywords.keywords.length === 0) return '';

  const contentKeywords = keywords.contentKeywords || [];
  const titleKeywords = keywords.keywords.filter(k => !contentKeywords.includes(k));

  let context = 'YOUTUBE SEARCH KEYWORDS (real terms people search on YouTube):\n';

  if (titleKeywords.length > 0) {
    context += `Topic-based: ${titleKeywords.join(', ')}\n`;
  }

  if (contentKeywords.length > 0) {
    context += `Content-specific (from what's actually in the video): ${contentKeywords.join(', ')}\n`;
  }

  context += `
Prioritize content-specific keywords — these match what's actually shown and said in the video.
Weave the most relevant keywords naturally into seoDescription, chapter titles, and tags. Never sacrifice readability for keyword stuffing.
`;

  return context;
}

function getNicheContext(niche?: string): string {
  if (!niche) return '';

  const contexts: Record<string, string> = {
    travel: `NICHE-SPECIFIC INSTRUCTIONS (Travel):
- Chapter by LOCATION visited (restaurant, attraction, area)
- Include specific place names in chapter titles
- SEO description should mention city/country and specific locations
- Tags should include destination names and "things to do in [city]" style keywords`,

    food: `NICHE-SPECIFIC INSTRUCTIONS (Food):
- Chapter by DISH or RESTAURANT visited
- Include specific dish names and restaurant names in chapter titles
- SEO description should mention cuisine type, restaurant names, and dish highlights
- Tags should include cuisine type, dish names, and "[city] food guide" style keywords`,

    'product-review': `NICHE-SPECIFIC INSTRUCTIONS (Product Review):
- Chapter by PRODUCT reviewed
- Include product name and brand in chapter titles
- SEO description should mention all products reviewed with key specs
- Tags should include product names, brand names, and "[product type] review" keywords`,

    fitness: `NICHE-SPECIFIC INSTRUCTIONS (Fitness):
- Chapter by EXERCISE or workout section (warmup, main set, cooldown)
- Include exercise name in chapter titles
- SEO description should mention workout type, duration, equipment needed
- Tags should include exercise names, workout type, and fitness goal keywords`,

    music: `NICHE-SPECIFIC INSTRUCTIONS (Music Mix/DJ Set):
- Chapter by TRACK (artist - song title)
- Try to identify tracks from any spoken mentions or on-screen text
- SEO description should list key tracks and genres
- Tags should include artist names, genre, and mix type keywords`,
  };

  return contexts[niche] || '';
}
