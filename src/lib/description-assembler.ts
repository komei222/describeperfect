import { BuilderData, ToggleState } from './types';

export interface DescriptionSection {
  key: keyof ToggleState;
  text: string;
}

/**
 * Returns structured sections for preview highlighting.
 */
export function assembleDescriptionSections(data: BuilderData, toggles: ToggleState): DescriptionSection[] {
  const sections: DescriptionSection[] = [];

  if (toggles.hookIntro && data.hookIntro) {
    sections.push({ key: 'hookIntro', text: data.hookIntro });
  }

  if (toggles.summaryOfVideo && data.seoDescription) {
    sections.push({ key: 'summaryOfVideo', text: data.seoDescription });
  }

  if (toggles.chapters && data.chapters) {
    const chapterLines = data.chapters.split('\n').filter(l => l.trim());
    let result: string[];
    if (toggles.emojis && data.chapterEmojis) {
      result = chapterLines.map(line => {
        const match = line.match(/^(\d+:\d+)\s+(.+)$/);
        if (match) {
          const [, timestamp, title] = match;
          const emoji = findEmojiForChapter(title, data.chapterEmojis);
          return emoji ? `${timestamp} ${emoji} ${title}` : line;
        }
        return line;
      });
    } else {
      result = chapterLines;
    }
    sections.push({ key: 'chapters', text: result.join('\n') });
  }

  const hasLocDescs = toggles.locationDescriptions && data.locations.length >= 4 && Object.keys(data.locationDescriptions).length > 0;
  const hasMapsOnly = toggles.googleMapsLinks && data.locations.length >= 4;

  if (hasLocDescs || hasMapsOnly) {
    const locLines = ['PLACES MENTIONED:'];
    for (const loc of data.locations) {
      const desc = hasLocDescs ? findLocationDescription(loc.name, data.locationDescriptions) : null;
      const mapsUrl = toggles.googleMapsLinks
        ? `https://maps.google.com/?q=${encodeURIComponent(loc.name + (loc.area ? ', ' + loc.area : ''))}`
        : null;
      if (desc && mapsUrl) {
        locLines.push(`• ${loc.name} — ${desc} (${mapsUrl})`);
      } else if (desc) {
        locLines.push(`• ${loc.name} — ${desc}`);
      } else if (mapsUrl) {
        locLines.push(`• ${loc.name} (${mapsUrl})`);
      } else {
        locLines.push(`• ${loc.name}`);
      }
    }
    sections.push({ key: 'locationDescriptions', text: locLines.join('\n') });
  }

  if (toggles.thankYou) {
    sections.push({ key: 'thankYou', text: 'Thanks for watching! If you enjoyed this video, please like, comment, and subscribe for more content.' });
  }

  if (toggles.hashtags && data.tags.length > 0) {
    const hashtags = data.tags.slice(0, 10).map(tag =>
      '#' + tag.replace(/\s+/g, '').replace(/[^a-zA-Z0-9]/g, '')
    );
    sections.push({ key: 'hashtags', text: hashtags.join(' ') });
  }

  return sections;
}

/**
 * Pure client-side function: assembles a YouTube description from builder data + toggle state.
 * No API calls — runs instantly on toggle change.
 */
export function assembleDescription(data: BuilderData, toggles: ToggleState): string {
  const lines: string[] = [];

  // 1. Hook intro
  if (toggles.hookIntro && data.hookIntro) {
    lines.push(data.hookIntro);
    lines.push('');
  }

  // 2. SEO description body
  if (toggles.summaryOfVideo && data.seoDescription) {
    lines.push(data.seoDescription);
    lines.push('');
  }

  // 3. Chapters
  if (toggles.chapters && data.chapters) {
    const chapterLines = data.chapters.split('\n').filter(l => l.trim());

    if (toggles.emojis && data.chapterEmojis) {
      // Add emojis to chapter titles
      const emojiChapters = chapterLines.map(line => {
        // Parse "0:00 Chapter Title" format
        const match = line.match(/^(\d+:\d+)\s+(.+)$/);
        if (match) {
          const [, timestamp, title] = match;
          const emoji = findEmojiForChapter(title, data.chapterEmojis);
          return emoji ? `${timestamp} ${emoji} ${title}` : line;
        }
        return line;
      });
      lines.push(...emojiChapters);
    } else {
      lines.push(...chapterLines);
    }
    lines.push('');
  }

  // 4. Location descriptions (if travel/food)
  if (toggles.locationDescriptions && data.locations.length >= 4 && Object.keys(data.locationDescriptions).length > 0) {
    lines.push('PLACES MENTIONED:');
    for (const loc of data.locations) {
      const desc = findLocationDescription(loc.name, data.locationDescriptions);
      if (toggles.googleMapsLinks) {
        const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(loc.name + (loc.area ? ', ' + loc.area : ''))}`;
        lines.push(desc
          ? `• ${loc.name} — ${desc} (${mapsUrl})`
          : `• ${loc.name} (${mapsUrl})`
        );
      } else {
        lines.push(desc
          ? `• ${loc.name} — ${desc}`
          : `• ${loc.name}`
        );
      }
    }
    lines.push('');
  } else if (toggles.googleMapsLinks && data.locations.length >= 4) {
    // Just maps links without descriptions
    lines.push('PLACES MENTIONED:');
    for (const loc of data.locations) {
      const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(loc.name + (loc.area ? ', ' + loc.area : ''))}`;
      lines.push(`• ${loc.name} (${mapsUrl})`);
    }
    lines.push('');
  }

  // 5. Thank you message
  if (toggles.thankYou) {
    lines.push('Thanks for watching! If you enjoyed this video, please like, comment, and subscribe for more content.');
    lines.push('');
  }

  // 6. Hashtags
  if (toggles.hashtags && data.tags.length > 0) {
    const hashtags = data.tags.slice(0, 10).map(tag =>
      '#' + tag.replace(/\s+/g, '').replace(/[^a-zA-Z0-9]/g, '')
    );
    lines.push(hashtags.join(' '));
  }

  return lines.join('\n').trim();
}

/**
 * Find the best emoji match for a chapter title
 */
function findEmojiForChapter(title: string, emojis: Record<string, string>): string | null {
  // Exact match
  if (emojis[title]) return emojis[title];

  // Case-insensitive match
  const lower = title.toLowerCase();
  for (const [key, emoji] of Object.entries(emojis)) {
    if (key.toLowerCase() === lower) return emoji;
  }

  // Partial match — chapter title contains emoji key or vice versa
  for (const [key, emoji] of Object.entries(emojis)) {
    if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) {
      return emoji;
    }
  }

  // Fallback — generic emoji so no chapter is left blank
  return '▶️';
}

/**
 * Find the best location description match
 */
function findLocationDescription(name: string, descriptions: Record<string, string>): string | null {
  if (descriptions[name]) return descriptions[name];

  const lower = name.toLowerCase();
  for (const [key, desc] of Object.entries(descriptions)) {
    if (key.toLowerCase() === lower) return desc;
    if (lower.includes(key.toLowerCase()) || key.toLowerCase().includes(lower)) return desc;
  }

  return null;
}

/**
 * Format tags as a comma-separated string for easy copying
 */
export function formatTags(tags: string[]): string {
  return tags.join(', ');
}

/**
 * Default toggle state
 */
export const DEFAULT_TOGGLES: ToggleState = {
  hookIntro: true,
  summaryOfVideo: true,
  chapters: true,
  emojis: false,
  locationDescriptions: true,
  googleMapsLinks: false,
  thankYou: false,
  hashtags: true,
};
