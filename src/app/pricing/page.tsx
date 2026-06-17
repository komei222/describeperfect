'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

function PricingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, credits, refreshCredits } = useAuth();
  const [loading, setLoading] = useState(false);

  const success = searchParams.get('success') === 'true';
  const canceled = searchParams.get('canceled') === 'true';

  useEffect(() => {
    if (success) {
      refreshCredits();
    }
  }, [success, refreshCredits]);

  const handleSubscribe = async () => {
    if (!user) {
      router.push('/login?redirect=/pricing');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.uid, email: user.email }),
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      }
    } catch {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center px-6 py-8">
      {/* Back link */}
      <div className="w-full max-w-[420px] flex justify-start mb-[26px]">
        <button
          onClick={() => router.push('/')}
          className="text-[13px] text-[#6B7280] hover:text-[#1A1A1A] transition-colors flex items-center gap-[6px]"
        >
          <svg className="w-[14px] h-[14px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>
      </div>

      <div className="w-full max-w-[420px]">
        {/* Success banner */}
        {success && (
          <div className="mb-[26px] p-[16px] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl text-center">
            <p className="text-[16px] font-medium text-[#059669]">Subscription activated!</p>
            <p className="text-[13px] text-[#6B7280] mt-[4px]">You now have unlimited generations.</p>
          </div>
        )}

        {/* Canceled banner */}
        {canceled && (
          <div className="mb-[26px] p-[16px] bg-[#FAF9F6] border border-[#E8E8E8] rounded-xl text-center">
            <p className="text-[14px] text-[#6B7280]">Payment canceled. No charges were made.</p>
          </div>
        )}

        {/* Header */}
        <header className="text-center mb-[42px]">
          <h1 className="text-[34px] font-semibold tracking-tight text-[#1A1A1A] mb-[10px]">
            Pricing
          </h1>
          <p className="text-[15px] text-[#6B7280] leading-relaxed">
            {credits === -1
              ? 'You have unlimited generations'
              : credits !== null && credits > 0
              ? `You have ${credits} free generation${credits !== 1 ? 's' : ''} remaining`
              : credits === 0
              ? 'You\'ve used all your free generations'
              : 'Generate perfect YouTube descriptions'
            }
          </p>
        </header>

        {/* Pricing card */}
        <div className="border-2 border-[#1A1A1A] rounded-xl p-[26px] bg-[#FAF9F6]">
          {/* Price */}
          <div className="text-center mb-[26px]">
            <div className="flex items-baseline justify-center gap-[4px]">
              <span className="text-[42px] font-semibold text-[#1A1A1A]">$5</span>
              <span className="text-[16px] text-[#6B7280]">/month</span>
            </div>
            <p className="text-[16px] font-medium text-[#1A1A1A] mt-[6px]">Unlimited Descriptions</p>
          </div>

          {/* Features */}
          <ul className="space-y-[12px] mb-[26px]">
            {[
              'Unlimited description generations',
              'SEO-optimized descriptions',
              'Auto-generated timestamps',
              'Location detection & maps',
              'Smart keyword research',
              'Cancel anytime',
            ].map((feature) => (
              <li key={feature} className="flex items-start gap-[10px]">
                <svg className="w-[18px] h-[18px] text-[#059669] flex-shrink-0 mt-[2px]" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                </svg>
                <span className="text-[15px] text-[#6B7280]">{feature}</span>
              </li>
            ))}
          </ul>

          {/* CTA */}
          {credits === -1 ? (
            <div className="text-center py-[12px]">
              <p className="text-[15px] font-medium text-[#059669]">Active subscriber</p>
            </div>
          ) : (
            <button
              onClick={handleSubscribe}
              disabled={loading}
              className="
                w-full py-[16px] px-[26px]
                bg-[#1A1A1A] text-white
                text-[16px] font-medium
                rounded-xl
                hover:bg-[#2D2D2D]
                active:scale-[0.98]
                transition-all duration-150
                shadow-sm
                disabled:opacity-60 disabled:cursor-not-allowed
              "
            >
              {loading ? (
                <span className="flex items-center justify-center gap-[10px]">
                  <div className="w-[16px] h-[16px] border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Redirecting...
                </span>
              ) : user ? (
                'Subscribe'
              ) : (
                'Sign up to subscribe'
              )}
            </button>
          )}
        </div>

        {/* Free tier info */}
        <div className="mt-[26px] text-center">
          <p className="text-[13px] text-[#9CA3AF]">
            Every user gets 10 free generations to start.
          </p>
        </div>
      </div>
    </main>
  );
}

export default function PricingPage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen flex flex-col items-center justify-center px-6 py-16">
        <div className="w-[26px] h-[26px] border-[3px] border-[#1A1A1A] border-t-transparent rounded-full animate-spin" />
      </main>
    }>
      <PricingContent />
    </Suspense>
  );
}
