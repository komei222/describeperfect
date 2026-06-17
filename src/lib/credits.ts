import { createHash } from 'crypto';
import { getAdminDb } from './firebase-admin';

const FREE_CREDITS = 10;
const UNLIMITED = -1;

export function hashIP(ip: string): string {
  return createHash('sha256').update(ip).digest('hex').slice(0, 16);
}

export function getClientIP(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return '127.0.0.1';
}

// ── IP-based credits (anonymous users) ──────────────────────────

export async function getIPCredits(ipHash: string): Promise<{ credits: number; used: number }> {
  const db = getAdminDb();
  const doc = await db.collection('ipCredits').doc(ipHash).get();

  if (!doc.exists) {
    return { credits: FREE_CREDITS, used: 0 };
  }

  const data = doc.data()!;
  const used = data.used || 0;
  return { credits: Math.max(0, FREE_CREDITS - used), used };
}

export async function deductIPCredit(ipHash: string): Promise<boolean> {
  const db = getAdminDb();
  const ref = db.collection('ipCredits').doc(ipHash);
  const doc = await ref.get();

  if (!doc.exists) {
    await ref.set({
      used: 1,
      firstUsed: new Date().toISOString(),
      lastUsed: new Date().toISOString(),
    });
    return true;
  }

  const data = doc.data()!;
  const used = data.used || 0;
  if (used >= FREE_CREDITS) return false;

  await ref.update({
    used: used + 1,
    lastUsed: new Date().toISOString(),
  });
  return true;
}

// ── User-based credits (authenticated users) ────────────────────

export async function getUserCredits(userId: string): Promise<{
  credits: number;
  unlimited: boolean;
  subscriptionStatus?: string;
}> {
  const db = getAdminDb();
  const ref = db.collection('users').doc(userId);
  const doc = await ref.get();

  if (!doc.exists) {
    // Lazy-init new user with free credits
    await ref.set({
      credits: FREE_CREDITS,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return { credits: FREE_CREDITS, unlimited: false };
  }

  const data = doc.data()!;
  const credits = data.credits ?? FREE_CREDITS;
  return {
    credits,
    unlimited: credits === UNLIMITED,
    subscriptionStatus: data.subscriptionStatus,
  };
}

export async function deductUserCredit(userId: string): Promise<boolean> {
  const db = getAdminDb();
  const ref = db.collection('users').doc(userId);
  const doc = await ref.get();

  if (!doc.exists) {
    // Lazy-init and deduct one
    await ref.set({
      credits: FREE_CREDITS - 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    return true;
  }

  const data = doc.data()!;
  const credits = data.credits ?? FREE_CREDITS;

  // Unlimited subscriber — no deduction needed
  if (credits === UNLIMITED) return true;

  if (credits <= 0) return false;

  await ref.update({
    credits: credits - 1,
    updatedAt: new Date().toISOString(),
  });
  return true;
}
