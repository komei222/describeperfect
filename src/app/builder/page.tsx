'use client';

import { useEffect, useState, useMemo, useRef, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { BuilderData, ToggleState } from '@/lib/types';
import { assembleDescription, formatTags, DEFAULT_TOGGLES } from '@/lib/description-assembler';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

function BuilderContent() {
  const router = useRouter();
  const [builderData, setBuilderData] = useState<BuilderData | null>(null);
  const [toggles, setToggles] = useState<ToggleState>(DEFAULT_TOGGLES);
  const [copied, setCopied] = useState<'description' | 'tags' | null>(null);
  const [editedDescription, setEditedDescription] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackEmail, setFeedbackEmail] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const handleFeedbackSubmit = async () => {
    if (!feedbackMessage.trim()) return;
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: feedbackMessage,
          email: feedbackEmail,
          page: 'builder',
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

  useEffect(() => {
    const stored = sessionStorage.getItem('pd-builder-data');
    if (!stored) {
      router.push('/');
      return;
    }
    try {
      setBuilderData(JSON.parse(stored));
    } catch {
      router.push('/');
    }
  }, [router]);

  const hasLocations = builderData ? builderData.locations.length >= 4 : false;

  const assembledDescription = useMemo(() => {
    if (!builderData) return '';
    return assembleDescription(builderData, toggles);
  }, [builderData, toggles]);

  const currentDescription = editedDescription ?? assembledDescription;

  const handleToggle = (key: keyof ToggleState) => {
    setToggles(prev => ({ ...prev, [key]: !prev[key] }));
    setEditedDescription(null);
  };

  // Auto-resize textarea to fit content
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = textareaRef.current.scrollHeight + 'px';
    }
  }, [currentDescription]);

  const copyToClipboard = async (text: string, type: 'description' | 'tags') => {
    window.gtag?.('event', 'description_copied', {
      copy_type: type,
      video_title: builderData?.videoTitle,
      channel_name: builderData?.channelName,
      video_url: builderData?.youtubeUrl,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(type);
      setTimeout(() => setCopied(null), 2000);
    }
  };

  if (!builderData) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="w-[26px] h-[26px] border-[3px] border-[#1A1A1A] border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  const toggleConfig: {
    key: keyof ToggleState;
    label: string;
    hidden?: boolean;
  }[] = [
    { key: 'hookIntro', label: 'Hook Intro' },
    { key: 'summaryOfVideo', label: 'Summary of Video' },
    { key: 'chapters', label: 'Timestamps' },
    { key: 'emojis', label: 'Chapter Emojis' },
    { key: 'locationDescriptions', label: 'Locations', hidden: !hasLocations },
    { key: 'googleMapsLinks', label: 'Google Maps Links', hidden: !hasLocations },
    { key: 'thankYou', label: 'Thank You' },
    { key: 'hashtags', label: 'Hashtags' },
  ];

  const visibleToggles = toggleConfig.filter(t => !t.hidden);

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-8 md:px-6">
      <div className="w-full max-w-[900px]">

        {/* Header */}
        <header className="mb-[26px]">
          <div className="flex items-center justify-between mb-[10px]">
            <button
              onClick={() => {
                sessionStorage.removeItem('pd-builder-data');
                router.push('/');
              }}
              className="flex items-center gap-[8px] px-[16px] py-[8px] rounded-xl text-[26px] font-semibold tracking-tight text-[#6B7280] hover:text-[#1A1A1A] hover:bg-[#FAF9F6] transition-all"
            >
              <svg className="w-[22px] h-[22px]" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-11a1 1 0 10-2 0v3.586L7.707 9.293a1 1 0 00-1.414 1.414l3 3a1 1 0 001.414 0l3-3a1 1 0 00-1.414-1.414L11 10.586V7z" clipRule="evenodd" transform="rotate(90 10 10)" />
              </svg>
              New Video
            </button>
            <h1 className="text-[26px] font-semibold tracking-tight text-[#1A1A1A]">
              Description Builder
            </h1>
            <div className="w-[160px]" />
          </div>
          <p className="text-[14px] text-[#6B7280] truncate max-w-[500px] mx-auto text-center">
            {builderData.videoTitle}
          </p>
        </header>

        {/* Main Layout */}
        <div className="flex flex-col md:flex-row gap-[20px]">

          {/* Toggle Panel */}
          <div className="w-full md:w-[240px] flex-shrink-0">
            <div className="bg-[#FAF9F6] rounded-xl border border-[#E8E8E8] p-[12px]">
              <h2 className="text-[11px] font-medium text-[#9CA3AF] uppercase tracking-wider mb-[10px] px-[4px]">
                Customize
              </h2>

              <div className="space-y-[4px]">
                {visibleToggles.map(toggle => (
                  <button
                    key={toggle.key}
                    onClick={() => handleToggle(toggle.key)}
                    className={`
                      w-full flex items-center justify-between px-[10px] py-[8px] rounded-lg
                      transition-all duration-150 text-left
                      ${toggles[toggle.key]
                        ? 'bg-white border border-[#059669]/30'
                        : 'border border-transparent hover:bg-white/60'
                      }
                    `}
                  >
                    <span className={`text-[13px] ${toggles[toggle.key] ? 'text-[#1A1A1A] font-medium' : 'text-[#9CA3AF]'}`}>
                      {toggle.label}
                    </span>
                    <div className={`
                      w-[32px] h-[18px] rounded-full flex-shrink-0 ml-[8px]
                      transition-colors duration-150 relative
                      ${toggles[toggle.key] ? 'bg-[#059669]' : 'bg-[#D1D5DB]'}
                    `}>
                      <div className={`
                        absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow-sm
                        transition-transform duration-150
                        ${toggles[toggle.key] ? 'translate-x-[16px]' : 'translate-x-[2px]'}
                      `} />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Stats row */}
            <div className="mt-[12px] flex gap-[8px]">
              <div className="flex-1 bg-[#FAF9F6] rounded-lg border border-[#E8E8E8] py-[8px] text-center">
                <p className="text-[16px] font-bold text-[#1A1A1A]">
                  {builderData.chapters ? builderData.chapters.split('\n').filter(l => l.trim()).length : 0}
                </p>
                <p className="text-[10px] text-[#9CA3AF]">Chapters</p>
              </div>
              <div className="flex-1 bg-[#FAF9F6] rounded-lg border border-[#E8E8E8] py-[8px] text-center">
                <p className="text-[16px] font-bold text-[#1A1A1A]">
                  {builderData.tags.length}
                </p>
                <p className="text-[10px] text-[#9CA3AF]">SEO Tags</p>
              </div>
              {hasLocations && (
                <div className="flex-1 bg-[#FAF9F6] rounded-lg border border-[#E8E8E8] py-[8px] text-center">
                  <p className="text-[16px] font-bold text-[#1A1A1A]">
                    {builderData.locations.length}
                  </p>
                  <p className="text-[10px] text-[#9CA3AF]">Places</p>
                </div>
              )}
            </div>
          </div>

          {/* Preview Panel */}
          <div className="flex-1 min-w-0">
            <div className="bg-white rounded-xl border border-[#E8E8E8] p-[16px]">
              <div className="flex items-center justify-between mb-[12px]">
                <div className="flex items-center gap-[8px]">
                  <svg className="w-[16px] h-[16px] text-[#FF0000]" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z"/>
                  </svg>
                  <h2 className="text-[11px] font-medium text-[#9CA3AF] uppercase tracking-wider">
                    YouTube Preview
                  </h2>
                </div>
                <div className="flex items-center gap-[8px]">
                  {editedDescription !== null && (
                    <button
                      onClick={() => setEditedDescription(null)}
                      className="text-[11px] text-[#065fd4] hover:underline"
                    >
                      Reset
                    </button>
                  )}
                  <span className="text-[11px] text-[#9CA3AF]">
                    {currentDescription.length} chars
                  </span>
                </div>
              </div>

              {/* YouTube Description Card */}
              <div className="bg-[#f2f2f2] rounded-xl p-[12px]">
                <textarea
                  ref={textareaRef}
                  value={currentDescription}
                  onChange={(e) => setEditedDescription(e.target.value)}
                  className="w-full bg-transparent text-[#0f0f0f] resize-none focus:outline-none"
                  style={{
                    fontFamily: 'var(--font-roboto), Roboto, Arial, sans-serif',
                    fontSize: '14px',
                    lineHeight: '20px',
                  }}
                  placeholder="Toggle options to build your description..."
                />
              </div>

              {/* Action Buttons */}
              <div className="mt-[14px] flex gap-[8px]">
                <button
                  onClick={() => copyToClipboard(currentDescription, 'description')}
                  className={`
                    flex-1 py-[12px] px-[16px] rounded-xl text-[13px] font-medium
                    transition-all duration-150 active:scale-[0.98]
                    ${copied === 'description'
                      ? 'bg-[#059669] text-white'
                      : 'bg-[#1A1A1A] text-white hover:bg-[#2D2D2D]'
                    }
                  `}
                >
                  {copied === 'description' ? 'Copied!' : 'Copy Description'}
                </button>
                <button
                  onClick={() => copyToClipboard(formatTags(builderData.tags), 'tags')}
                  className={`
                    py-[12px] px-[16px] rounded-xl text-[13px] font-medium
                    border transition-all duration-150 active:scale-[0.98]
                    ${copied === 'tags'
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-white text-[#1A1A1A] border-[#E8E8E8] hover:border-[#D1D5DB]'
                    }
                  `}
                >
                  {copied === 'tags' ? 'Copied!' : 'Copy SEO Tags'}
                </button>
              </div>
            </div>

            {/* Tags */}
            {builderData.tags.length > 0 && (
              <div className="mt-[14px] bg-[#FAF9F6] rounded-xl border border-[#E8E8E8] p-[14px]">
                <h3 className="text-[11px] font-medium text-[#9CA3AF] uppercase tracking-wider mb-[8px]">
                  SEO-Optimized Tags
                </h3>
                <div className="flex flex-wrap gap-[5px]">
                  {builderData.tags.map((tag, i) => (
                    <span
                      key={i}
                      className="px-[8px] py-[3px] bg-white rounded-md border border-[#E8E8E8] text-[11px] text-[#6B7280]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Feedback */}
            <div className="mt-[14px] text-center">
              <button
                onClick={() => setShowFeedback(true)}
                className="inline-flex items-center gap-[6px] text-[13px] text-[#9CA3AF] hover:text-[#6B7280] transition-colors"
              >
                <svg className="w-[14px] h-[14px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
                Send Feedback
              </button>
            </div>
          </div>
        </div>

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

export default function BuilderPage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen flex items-center justify-center">
        <div className="w-[26px] h-[26px] border-[3px] border-[#1A1A1A] border-t-transparent rounded-full animate-spin" />
      </main>
    }>
      <BuilderContent />
    </Suspense>
  );
}
