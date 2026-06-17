import { getAdminDb } from './firebase-admin';
import { BuilderData } from './types';

const COLLECTION = 'processedDescriptions';

export interface CachedDescription {
  videoId: string;
  builderData: BuilderData;
  processedAt: string;
}

export async function getCachedResult(videoId: string): Promise<BuilderData | null> {
  try {
    const db = getAdminDb();
    const doc = await db.collection(COLLECTION).doc(videoId).get();
    if (doc.exists) {
      const data = doc.data() as CachedDescription;
      return data.builderData;
    }
    return null;
  } catch (err) {
    console.error('Cache read error:', err);
    return null;
  }
}

export async function saveResult(videoId: string, builderData: BuilderData): Promise<void> {
  try {
    const db = getAdminDb();
    const cached: CachedDescription = {
      videoId,
      builderData,
      processedAt: new Date().toISOString(),
    };
    await db.collection(COLLECTION).doc(videoId).set(cached);
  } catch (err) {
    console.error('Cache write error:', err);
  }
}

export async function logProcessingEvent(params: {
  videoId: string | null;
  videoTitle: string;
  channelName: string;
  youtubeUrl: string;
  ipHash: string;
  userId: string | null;
  cached: boolean;
  outreach?: boolean;
}): Promise<void> {
  try {
    const db = getAdminDb();
    await db.collection('processingLogs').add({
      ...params,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Processing log error:', err);
  }
}
