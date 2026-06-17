'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';

export default function Home() {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackEmail, setFeedbackEmail] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const router = useRouter();
  const { user, signOut } = useAuth();

  const handleFeedbackSubmit = async () => {
    if (!feedbackMessage.trim()) return;
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: feedbackMessage,
          email: feedbackEmail || user?.email,
          userId: user?.uid,
          page: 'home',
        }),
      });
      if (response.ok) {
        setFeedbackSent(true);
        setTimeout(() => {
          setShowFeedback(false);
          setFeedbackMessage('');
          setFeedbackEmail('');
          setFeedbackSent(false);
        }, 2000);
      }
    } catch (err) {
      console.error('Failed to save feedback:', err);
    }
  };

  const validateYouTubeUrl = (url: string): boolean => {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&\n?#]+)/,
      /youtube\.com\/embed\/([^&\n?#]+)/,
      /youtube\.com\/v\/([^&\n?#]+)/,
    ];
    return patterns.some(pattern => pattern.test(url));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!url.trim()) {
      setError('Please enter a YouTube URL');
      return;
    }

    if (!validateYouTubeUrl(url)) {
      setError('Please enter a valid YouTube URL');
      return;
    }

    const params = new URLSearchParams({ url });
    router.push(`/processing?${params.toString()}`);
  };

  return (
    <main className="min-h-screen flex flex-col items-center px-6 py-8">
      {/* Auth Button - top right */}
      <div className="w-full max-w-[420px] flex justify-end">
        {user ? (
          <button
            onClick={() => signOut()}
            className="text-[13px] text-[#6B7280] hover:text-[#1A1A1A] transition-colors"
          >
            Sign Out
          </button>
        ) : (
          <button
            onClick={() => router.push('/login')}
            className="text-[13px] text-[#6B7280] hover:text-[#1A1A1A] transition-colors"
          >
            Sign In
          </button>
        )}
      </div>

      <div className="w-full max-w-[420px] mt-[42px]">

        {/* Header */}
        <header className="text-center mb-[42px]">
          {/* Pixel Art Pencil Icon */}
          <div className="mb-[26px] inline-flex items-center justify-center gap-[6px]">
            {/* Blue smiley */}
            <svg width="64" height="64" viewBox="0 0 32 32" style={{ imageRendering: 'pixelated' }}>
              <rect x="12" y="4" width="8" height="4" fill="#6B9FFF"/>
              <rect x="10" y="8" width="12" height="4" fill="#6B9FFF"/>
              <rect x="8" y="12" width="16" height="8" fill="#6B9FFF"/>
              <rect x="10" y="20" width="12" height="4" fill="#6B9FFF"/>
              <rect x="12" y="24" width="8" height="4" fill="#6B9FFF"/>
              <rect x="14" y="28" width="4" height="2" fill="#6B9FFF"/>
              <rect x="10" y="8" width="2" height="2" fill="#8EB8FF"/>
              <rect x="8" y="12" width="2" height="4" fill="#8EB8FF"/>
              <rect x="11" y="14" width="2" height="4" fill="#1A1A1A"/>
              <rect x="19" y="14" width="2" height="4" fill="#1A1A1A"/>
              <rect x="11" y="14" width="1" height="1" fill="#FFFFFF"/>
              <rect x="19" y="14" width="1" height="1" fill="#FFFFFF"/>
              <rect x="13" y="19" width="6" height="1" fill="#1A1A1A"/>
              <rect x="12" y="18" width="1" height="1" fill="#1A1A1A"/>
              <rect x="19" y="18" width="1" height="1" fill="#1A1A1A"/>
              <rect x="9" y="16" width="2" height="2" fill="#B3D1FF"/>
              <rect x="21" y="16" width="2" height="2" fill="#B3D1FF"/>
            </svg>
            {/* Pencil */}
            <svg width="64" height="64" viewBox="0 0 32 32" style={{ imageRendering: 'pixelated' }}>
              {/* Pencil body - warm yellow */}
              <rect x="10" y="4" width="12" height="4" fill="#FFD700"/>
              <rect x="8" y="8" width="16" height="12" fill="#FFD700"/>
              <rect x="10" y="20" width="12" height="4" fill="#FFD700"/>
              {/* Pencil tip */}
              <rect x="12" y="24" width="8" height="2" fill="#E8DCC8"/>
              <rect x="14" y="26" width="4" height="2" fill="#E8DCC8"/>
              <rect x="15" y="28" width="2" height="2" fill="#1A1A1A"/>
              {/* Eraser */}
              <rect x="10" y="2" width="12" height="2" fill="#F4C2C2"/>
              <rect x="12" y="4" width="8" height="2" fill="#F4C2C2"/>
              {/* Metal band */}
              <rect x="8" y="6" width="16" height="2" fill="#9CA3AF"/>
              {/* Pencil highlight */}
              <rect x="10" y="10" width="2" height="8" fill="#FFE44D"/>
              {/* Lines being written */}
              <rect x="20" y="14" width="8" height="2" fill="#E8E8E8"/>
              <rect x="22" y="18" width="6" height="2" fill="#E8E8E8"/>
              <rect x="21" y="22" width="7" height="2" fill="#E8E8E8"/>
            </svg>
            {/* Green smiley */}
            <svg width="64" height="64" viewBox="0 0 32 32" style={{ imageRendering: 'pixelated' }}>
              <rect x="12" y="4" width="8" height="4" fill="#6BCB77"/>
              <rect x="10" y="8" width="12" height="4" fill="#6BCB77"/>
              <rect x="8" y="12" width="16" height="8" fill="#6BCB77"/>
              <rect x="10" y="20" width="12" height="4" fill="#6BCB77"/>
              <rect x="12" y="24" width="8" height="4" fill="#6BCB77"/>
              <rect x="14" y="28" width="4" height="2" fill="#6BCB77"/>
              <rect x="10" y="8" width="2" height="2" fill="#8EDB97"/>
              <rect x="8" y="12" width="2" height="4" fill="#8EDB97"/>
              <rect x="11" y="14" width="2" height="4" fill="#1A1A1A"/>
              <rect x="19" y="14" width="2" height="4" fill="#1A1A1A"/>
              <rect x="11" y="14" width="1" height="1" fill="#FFFFFF"/>
              <rect x="19" y="14" width="1" height="1" fill="#FFFFFF"/>
              <rect x="13" y="19" width="6" height="1" fill="#1A1A1A"/>
              <rect x="12" y="18" width="1" height="1" fill="#1A1A1A"/>
              <rect x="19" y="18" width="1" height="1" fill="#1A1A1A"/>
              <rect x="9" y="16" width="2" height="2" fill="#B3E8B9"/>
              <rect x="21" y="16" width="2" height="2" fill="#B3E8B9"/>
            </svg>
          </div>

          <h1 className="text-[34px] font-semibold tracking-tight text-[#1A1A1A] mb-[10px]">
            DescribePerfect
          </h1>
          <p className="text-[15px] text-[#6B7280] leading-relaxed">
            The Best Youtube Description You Can Have
          </p>
        </header>

        {/* Input Section */}
        <form onSubmit={handleSubmit} className="mb-[42px]">
          {/* URL Input */}
          <div className="mb-[16px]">
            <div
              className={`
                relative rounded-xl border-2 transition-all duration-200
                ${isFocused
                  ? 'border-[#1A1A1A] shadow-[0_0_0_4px_rgba(244,194,194,0.3)]'
                  : 'border-[#E8E8E8] hover:border-[#D1D5DB]'
                }
                ${error ? 'border-[#DC2626]' : ''}
              `}
            >
              <input
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setError('');
                }}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder="Paste YouTube URL"
                className="
                  w-full px-[16px] py-[16px]
                  text-[16px] text-[#1A1A1A]
                  bg-[#FAF9F6] rounded-xl
                  placeholder:text-[#9CA3AF]
                  focus:outline-none
                "
              />
            </div>

            {error && (
              <p className="mt-[10px] text-[13px] text-[#DC2626] flex items-center gap-[6px]">
                <svg className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {error}
              </p>
            )}
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="
              w-full py-[16px] px-[26px]
              bg-[#1A1A1A] text-white
              text-[16px] font-medium
              rounded-xl
              hover:bg-[#2D2D2D]
              active:scale-[0.98]
              transition-all duration-150
              shadow-sm
            "
          >
            Generate Description
          </button>

        </form>

        {/* How It Works */}
        <section>
          <h2 className="text-[13px] font-medium text-[#9CA3AF] uppercase tracking-wider mb-[16px]">
            How it works
          </h2>

          <div className="space-y-[16px]">
            {[
              { num: '1', text: 'Paste any Youtube Video URL (Unlisted works too)' },
              { num: '2', text: 'DescribePerfect analyzes the video and creates timestamps and an SEO optimized description' },
              { num: '3', text: 'Customize your description' },
            ].map((step) => (
              <div key={step.num} className="flex items-start gap-[16px]">
                <div className="
                  w-[26px] h-[26px]
                  rounded-lg
                  bg-[#F5F2E8]
                  flex items-center justify-center
                  text-[13px] font-medium text-[#8B7355]
                  flex-shrink-0
                ">
                  {step.num}
                </div>
                <p className="text-[16px] text-[#6B7280] leading-relaxed pt-[2px]">
                  {step.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-[68px] pt-[26px] border-t border-[#E8E8E8] text-center">
          <p className="text-[14px] font-medium text-[#1A1A1A] mb-[6px]">DescribePerfect</p>
          <p className="text-[12px] text-[#9CA3AF] mb-[12px]">SEO Optimized Descriptions</p>
          <button
            onClick={() => setShowFeedback(true)}
            className="inline-flex items-center gap-[6px] text-[13px] text-[#9CA3AF] hover:text-[#6B7280] transition-colors"
          >
            <svg className="w-[14px] h-[14px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            Send Feedback
          </button>
        </footer>

      </div>

      {/* Feedback Modal */}
      {showFeedback && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl p-[26px] max-w-[400px] w-full">
            <div className="flex items-center justify-between mb-[16px]">
              <h2 className="text-[18px] font-semibold text-[#1A1A1A]">Send Feedback</h2>
              <button
                onClick={() => setShowFeedback(false)}
                className="text-[#9CA3AF] hover:text-[#6B7280] transition-colors"
              >
                <svg className="w-[20px] h-[20px]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {feedbackSent ? (
              <div className="text-center py-[20px]">
                <div className="w-[48px] h-[48px] bg-[#ECFDF5] rounded-full flex items-center justify-center mx-auto mb-[12px]">
                  <svg className="w-[24px] h-[24px] text-[#059669]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <p className="text-[14px] text-[#6B7280]">Thank you for your feedback!</p>
              </div>
            ) : (
              <>
                <input
                  type="email"
                  value={feedbackEmail}
                  onChange={(e) => setFeedbackEmail(e.target.value)}
                  placeholder="Email (optional, only if you want a reply)"
                  className="w-full p-[14px] text-[14px] border border-[#E8E8E8] rounded-xl focus:outline-none focus:border-[#1A1A1A] transition-colors mb-[10px]"
                />
                <textarea
                  value={feedbackMessage}
                  onChange={(e) => setFeedbackMessage(e.target.value)}
                  placeholder="Share your thoughts, suggestions, or report any issues..."
                  className="w-full h-[120px] p-[14px] text-[14px] border border-[#E8E8E8] rounded-xl resize-none focus:outline-none focus:border-[#1A1A1A] transition-colors"
                />
                <button
                  onClick={handleFeedbackSubmit}
                  disabled={!feedbackMessage.trim()}
                  className="w-full mt-[12px] py-[12px] bg-[#1A1A1A] text-white text-[14px] font-medium rounded-xl hover:bg-[#2D2D2D] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Send Feedback
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
