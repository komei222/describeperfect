import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import nodemailer from 'nodemailer';

async function sendFeedbackEmail(feedbackId: string, message: string, email: string | null, page: string) {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) return;

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"DescribePerfect Feedback" <${user}>`,
    to: 'perfectdescriptionservice@gmail.com',
    subject: `Feedback from ${page} page`,
    text: [
      `New feedback received (${feedbackId})`,
      '',
      `Page: ${page}`,
      `From: ${email || 'anonymous'}`,
      `Time: ${new Date().toISOString()}`,
      '',
      '--- Message ---',
      message,
    ].join('\n'),
  });
}

export async function POST(request: NextRequest) {
  try {
    const { message, email, userId, page } = await request.json();

    if (!message || !message.trim()) {
      return NextResponse.json({ success: false, error: 'Message is required' }, { status: 400 });
    }

    const db = getAdminDb();
    const feedbackId = `feedback_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    await db.collection('feedback').doc(feedbackId).set({
      message: message.trim(),
      email: email?.trim() || null,
      userId: userId || null,
      page: page || 'unknown',
      createdAt: new Date().toISOString(),
      userAgent: request.headers.get('user-agent') || null,
    });

    // Send email notification (don't block the response)
    sendFeedbackEmail(feedbackId, message.trim(), email?.trim() || null, page || 'unknown')
      .catch(err => console.error('Failed to send feedback email:', err));

    return NextResponse.json({ success: true, id: feedbackId });
  } catch (error) {
    console.error('Error saving feedback:', error);
    return NextResponse.json({ success: false, error: 'Failed to save feedback' }, { status: 500 });
  }
}
