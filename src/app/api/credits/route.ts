import { NextRequest, NextResponse } from 'next/server';
import { getUserCredits, getIPCredits, hashIP, getClientIP } from '@/lib/credits';

export async function GET(request: NextRequest) {
  try {
    const userId = request.nextUrl.searchParams.get('userId');

    if (userId) {
      const result = await getUserCredits(userId);
      return NextResponse.json(result);
    }

    // Anonymous — IP-based
    const ip = getClientIP(request);
    const ipHash = hashIP(ip);
    const result = await getIPCredits(ipHash);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Credits check error:', error);
    // Fail-open so the app isn't blocked
    return NextResponse.json({ credits: 10, unlimited: false });
  }
}
