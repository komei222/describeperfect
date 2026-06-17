'use client';

import { useEffect, useState, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ProcessingStep, BuilderData } from '@/lib/types';
import { useAuth } from '@/lib/auth-context';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

function ProcessingContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const youtubeUrl = searchParams.get('url') || '';
  const niche = searchParams.get('niche') || '';

  const [steps, setSteps] = useState<ProcessingStep[]>([
    { id: 'scrape', label: 'Watching video', status: 'pending' },
    { id: 'generate', label: 'Writing description', status: 'pending' },
  ]);
  const [progress, setProgress] = useState(0);
  const [magicMessageIndex, setMagicMessageIndex] = useState(0);
  const [error, setError] = useState('');
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [videoTitle, setVideoTitle] = useState<string | null>(null);
  const [estimatedTime, setEstimatedTime] = useState<string | null>(null);
  const processingRef = useRef(false);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const currentProgressRef = useRef(0);

  const magicMessages = [
    "Analyzing your content...",
    "Crafting the perfect description...",
    "Finding the best chapters...",
    "Almost there...",
    "Optimizing for SEO...",
    "Extracting key moments...",
    "Polishing the final draft...",
    "So close now...",
  ];

  const calculateEstimatedTime = (durationMinutes: number): string => {
    if (durationMinutes <= 0) return '30 seconds - 1 minute';
    if (durationMinutes <= 10) return '30 - 45 seconds';
    if (durationMinutes <= 30) return '45 seconds - 1.5 minutes';
    if (durationMinutes <= 60) return '1.5 - 2.5 minutes';
    return '2 - 4 minutes';
  };

  const startProgressAnimation = (from: number, to: number, durationMs: number) => {
    if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);

    const actualFrom = Math.max(from, currentProgressRef.current);
    if (actualFrom >= to) return;

    const animSteps = 20;
    const increment = (to - actualFrom) / animSteps;
    const intervalMs = durationMs / animSteps;
    let current = actualFrom;

    progressIntervalRef.current = setInterval(() => {
      current += increment;
      if (current >= to) {
        current = to;
        if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
      }
      currentProgressRef.current = Math.round(current);
      setProgress(Math.round(current));
    }, intervalMs);
  };

  const setProgressWithRef = (value: number) => {
    currentProgressRef.current = value;
    setProgress(value);
  };

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
    };
  }, []);

  // Rotate magic messages
  useEffect(() => {
    const interval = setInterval(() => {
      setMagicMessageIndex(prev => (prev + 1) % magicMessages.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [magicMessages.length]);

  useEffect(() => {
    if (!youtubeUrl) {
      router.push('/');
      return;
    }
    if (processingRef.current) return;
    processingRef.current = true;
    processVideo();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [youtubeUrl]);

  const updateStepStatus = (stepId: string, status: ProcessingStep['status']) => {
    setSteps(prev => prev.map(step => (step.id === stepId ? { ...step, status } : step)));
  };

  const processVideo = async () => {
    try {
      updateStepStatus('scrape', 'loading');
      setProgressWithRef(5);

      window.gtag?.('event', 'video_process_started', {
        video_url: youtubeUrl,
      });

      const response = await fetch('/api/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ youtubeUrl, niche, userId: user?.uid }),
      });

      if (response.status === 402) {
        setError('You\'ve used your 10 free descriptions! Subscribe to continue generating unlimited descriptions.');
        setShowUpgrade(true);
        updateStepStatus('scrape', 'error');
        window.gtag?.('event', 'video_process_failed', {
          error_message: 'no_credits',
          video_url: youtubeUrl,
        });
        return;
      }

      if (!response.ok) throw new Error('Failed to connect to processing server');

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      if (!reader) throw new Error('Failed to read response stream');

      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              handleStreamEvent(data);
            } catch {}
          }
        }
      }
    } catch (err: unknown) {
      const error = err as { message?: string };
      setError(error.message || 'Something went wrong');
      window.gtag?.('event', 'video_process_failed', {
        error_message: error.message || 'unknown',
        video_url: youtubeUrl,
      });
      const loadingStep = steps.find(s => s.status === 'loading');
      if (loadingStep) updateStepStatus(loadingStep.id, 'error');
    }
  };

  const handleStreamEvent = (data: {
    type: string;
    message?: string;
    step?: number;
    videoTitle?: string;
    channelName?: string;
    duration?: number;
    cached?: boolean;
    error?: string;
  } & Partial<BuilderData>) => {
    switch (data.type) {
      case 'status':
        if (data.step === 1) {
          updateStepStatus('scrape', 'loading');
          startProgressAnimation(5, 20, 10000);
        } else if (data.step === 2) {
          // OCR step — still part of "Watching video"
          startProgressAnimation(20, 50, 30000);
        } else if (data.step === 3) {
          updateStepStatus('scrape', 'complete');
          updateStepStatus('generate', 'loading');
          setProgressWithRef(50);
          startProgressAnimation(50, 90, 15000);
        }
        break;

      case 'videoInfo':
        if (data.videoTitle) setVideoTitle(data.videoTitle);
        if (data.cached) {
          // Cached result — skip straight to completion
          updateStepStatus('scrape', 'complete');
          updateStepStatus('generate', 'complete');
          setProgressWithRef(100);
        } else if (data.duration) {
          const durationMinutes = Math.round((data.duration || 0) / 60);
          setEstimatedTime(calculateEstimatedTime(durationMinutes));
        }
        break;

      case 'progress':
        break;

      case 'complete': {
        if (progressIntervalRef.current) clearInterval(progressIntervalRef.current);
        updateStepStatus('scrape', 'complete');
        updateStepStatus('generate', 'complete');
        setProgressWithRef(100);

        const builderData: BuilderData = {
          videoTitle: data.videoTitle || '',
          channelName: data.channelName || '',
          youtubeUrl: data.youtubeUrl || youtubeUrl,
          niche: (data.niche || niche || '') as BuilderData['niche'],
          chapters: data.chapters || '',
          summary: data.summary || '',
          seoDescription: data.seoDescription || '',
          tags: data.tags || [],
          hookIntro: data.hookIntro || '',
          chapterEmojis: data.chapterEmojis || {},
          locationDescriptions: data.locationDescriptions || {},
          locations: data.locations || [],
          primaryLocation: data.primaryLocation || '',
        };

        sessionStorage.setItem('pd-builder-data', JSON.stringify(builderData));

        window.gtag?.('event', 'video_process_completed', {
          video_title: builderData.videoTitle,
          channel_name: builderData.channelName,
          video_url: builderData.youtubeUrl,
        });

        setTimeout(() => {
          router.replace('/builder');
        }, 500);
        break;
      }

      case 'error':
        setError(data.error || 'An error occurred');
        window.gtag?.('event', 'video_process_failed', {
          error_message: data.error || 'unknown',
          video_url: youtubeUrl,
        });
        const loadingStep = steps.find(s => s.status === 'loading');
        if (loadingStep) updateStepStatus(loadingStep.id, 'error');
        break;
    }
  };

  const getStepIcon = (step: ProcessingStep) => {
    const icons: Record<string, string> = {
      scrape: '🎬',
      generate: '✍️',
    };

    switch (step.status) {
      case 'loading':
        return (
          <div className="relative w-[32px] h-[32px] flex items-center justify-center">
            <span className="text-[18px]">{icons[step.id]}</span>
            <div className="absolute -top-1 -right-1 w-[12px] h-[12px] border-2 border-[#1A1A1A] border-t-transparent rounded-full animate-spin bg-white" />
          </div>
        );
      case 'complete':
        return (
          <div className="relative w-[32px] h-[32px] flex items-center justify-center">
            <span className="text-[18px]">{icons[step.id]}</span>
            <div className="absolute -top-1 -right-1 w-[14px] h-[14px] rounded-full bg-[#059669] flex items-center justify-center">
              <svg className="w-[8px] h-[8px] text-white" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            </div>
          </div>
        );
      case 'error':
        return (
          <div className="relative w-[32px] h-[32px] flex items-center justify-center">
            <span className="text-[18px]">{icons[step.id]}</span>
            <div className="absolute -top-1 -right-1 w-[14px] h-[14px] rounded-full bg-[#DC2626] flex items-center justify-center">
              <svg className="w-[8px] h-[8px] text-white" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </div>
          </div>
        );
      default:
        return (
          <div className="w-[32px] h-[32px] flex items-center justify-center opacity-40">
            <span className="text-[18px]">{icons[step.id]}</span>
          </div>
        );
    }
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-[420px]">

        {/* Header */}
        <header className="text-center mb-[42px]">
          {error ? (
            <>
              <div className="mb-[26px] inline-flex items-center justify-center w-[68px] h-[68px] rounded-2xl bg-[#FEF2F2] border border-[#FECACA]">
                <svg className="w-[28px] h-[28px] text-[#DC2626]" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
              </div>
              <p className="text-[16px] text-[#DC2626] leading-relaxed mb-[16px]">{error}</p>
              {showUpgrade ? (
                <div className="flex flex-col gap-[10px]">
                  <button
                    onClick={() => router.push('/pricing')}
                    className="px-[20px] py-[10px] bg-[#1A1A1A] text-white text-[14px] font-medium rounded-xl hover:bg-[#333] transition-colors"
                  >
                    Subscribe — $5/month unlimited
                  </button>
                  <button
                    onClick={() => router.push('/')}
                    className="px-[20px] py-[10px] text-[#6B7280] text-[13px] hover:text-[#1A1A1A] transition-colors"
                  >
                    Back to home
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => router.push('/')}
                  className="px-[20px] py-[10px] bg-[#1A1A1A] text-white text-[14px] font-medium rounded-xl hover:bg-[#333] transition-colors"
                >
                  Try another video
                </button>
              )}
            </>
          ) : (
            <>
              <div className="mb-[26px] inline-flex items-center justify-center w-[68px] h-[68px] rounded-2xl bg-[#FAF9F6] border border-[#E8E8E8]">
                <div className="w-[26px] h-[26px] border-[3px] border-[#1A1A1A] border-t-transparent rounded-full animate-spin" />
              </div>

              <h1 className="text-[26px] font-semibold tracking-tight text-[#1A1A1A] mb-[10px]">
                Crafting Your Description
              </h1>
              {estimatedTime && progress < 100 ? (
                <p className="text-[15px] text-[#9CA3AF] italic mb-[6px]">
                  Estimated time: {estimatedTime}
                </p>
              ) : (
                <p className="text-[15px] text-[#9CA3AF] italic mb-[6px]">
                  Sit back and relax
                </p>
              )}
              <p className="text-[16px] text-[#6B7280]">
                {videoTitle || magicMessages[magicMessageIndex]}
              </p>

              {/* Progress Bar */}
              <div className="mt-[26px] flex items-center gap-[16px]">
                <div className="flex-1 h-[6px] bg-[#F5F2E8] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1A1A1A] rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <span className="text-[13px] font-medium text-[#1A1A1A] min-w-[42px] text-right tabular-nums">
                  {Math.round(progress)}%
                </span>
              </div>
            </>
          )}
        </header>

        {/* Steps */}
        {!error && (
          <section className="mb-[26px]">
            <div className="space-y-[12px]">
              {steps.map((step) => (
                <div
                  key={step.id}
                  className={`
                    flex items-center gap-[14px] p-[14px] rounded-xl
                    transition-all duration-200
                    ${step.status === 'loading' ? 'bg-[#FAF9F6] border border-[#E8E8E8]' : ''}
                    ${step.status === 'complete' ? 'bg-[#ECFDF5]/50' : ''}
                    ${step.status === 'error' ? 'bg-[#FEF2F2]' : ''}
                  `}
                >
                  <div className="flex-shrink-0">
                    {getStepIcon(step)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={`
                      text-[15px] leading-tight
                      ${step.status === 'loading' ? 'text-[#1A1A1A] font-medium' : ''}
                      ${step.status === 'complete' ? 'text-[#059669]' : ''}
                      ${step.status === 'error' ? 'text-[#DC2626]' : ''}
                      ${step.status === 'pending' ? 'text-[#9CA3AF]' : ''}
                    `}>
                      {step.label}
                    </p>
                    {step.status === 'loading' && (
                      <p className="text-[12px] text-[#9CA3AF] mt-[4px]">{magicMessages[magicMessageIndex]}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* URL Display */}
        <div className="flex items-center gap-[10px] px-[16px] py-[12px] bg-[#FAF9F6] rounded-xl border border-[#E8E8E8]">
          <svg className="w-[20px] h-[20px] text-[#DC2626] flex-shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M19.615 3.184c-3.604-.246-11.631-.245-15.23 0-3.897.266-4.356 2.62-4.385 8.816.029 6.185.484 8.549 4.385 8.816 3.6.245 11.626.246 15.23 0 3.897-.266 4.356-2.62 4.385-8.816-.029-6.185-.484-8.549-4.385-8.816zm-10.615 12.816v-8l8 3.993-8 4.007z"/>
          </svg>
          <p className="text-[13px] text-[#6B7280] truncate flex-1">{youtubeUrl}</p>
        </div>

      </div>
    </main>
  );
}

export default function ProcessingPage() {
  return (
    <Suspense fallback={
      <main className="min-h-screen flex flex-col items-center justify-center px-6 py-16">
        <div className="w-[26px] h-[26px] border-[3px] border-[#1A1A1A] border-t-transparent rounded-full animate-spin" />
      </main>
    }>
      <ProcessingContent />
    </Suspense>
  );
}
