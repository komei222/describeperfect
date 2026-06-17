import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getAdminDb } from '@/lib/firebase-admin';

function getStripe() {
  return new Stripe(process.env.STRIPE_SECRET_KEY!);
}

export async function POST(request: NextRequest) {
  const body = await request.text();
  const sig = request.headers.get('stripe-signature');

  if (!sig) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const db = getAdminDb();

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId = session.metadata?.userId;
        if (!userId) break;

        const subscriptionId = session.subscription as string;

        await db.collection('users').doc(userId).set(
          {
            credits: -1,
            subscriptionId,
            subscriptionStatus: 'active',
            stripeCustomerId: session.customer as string,
            email: session.customer_email || undefined,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const userId = subscription.metadata?.userId;
        if (!userId) break;

        const isActive = subscription.status === 'active' || subscription.status === 'trialing';
        await db.collection('users').doc(userId).set(
          {
            credits: isActive ? -1 : 0,
            subscriptionStatus: subscription.status,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        const userId = subscription.metadata?.userId;
        if (!userId) break;

        await db.collection('users').doc(userId).set(
          {
            credits: 0,
            subscriptionStatus: 'canceled',
            subscriptionId: null,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        break;
      }
    }
  } catch (error) {
    console.error('Webhook handler error:', error);
    return NextResponse.json({ error: 'Webhook handler failed' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
