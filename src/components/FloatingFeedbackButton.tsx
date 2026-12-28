'use client';

import React, { useState, useEffect } from 'react';
import { MessageSquarePlus } from 'lucide-react';

interface FloatingFeedbackButtonProps {
  onOpenFeedback: () => void;
}

export const FloatingFeedbackButton: React.FC<FloatingFeedbackButtonProps> = ({ onOpenFeedback }) => {
  const [hasCookieBanner, setHasCookieBanner] = useState(false);

  useEffect(() => {
    const consentAccepted = localStorage.getItem('analyzeserp_consent_accepted') === 'true';
    if (!consentAccepted) {
      setHasCookieBanner(true);
    }
    const handleBannerEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ visible?: boolean }>).detail;
      if (typeof detail?.visible === 'boolean') {
        setHasCookieBanner(detail.visible);
      }
    };
    window.addEventListener('analyzeserp:cookie-banner', handleBannerEvent);
    return () => window.removeEventListener('analyzeserp:cookie-banner', handleBannerEvent);
  }, []);

  return (
    <div
      className={`fixed right-4 sm:right-5 z-40 transition-all duration-200 ${
        hasCookieBanner ? 'bottom-24 sm:bottom-5' : 'bottom-5'
      }`}
    >
      <button
        onClick={onOpenFeedback}
        aria-label="Open feedback and suggestions dialog"
        className="group flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-white/95 dark:bg-slate-900/95 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/90 dark:border-white/10 hover:border-emerald-500/50 dark:hover:border-emerald-500/40 shadow-lg shadow-slate-950/5 dark:shadow-slate-950/40 backdrop-blur-md text-slate-700 dark:text-slate-200 hover:text-slate-800 dark:hover:text-slate-100 transition-all cursor-pointer text-xs font-medium active:scale-95"
      >
        <div className="relative flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500 group-hover:text-slate-950 transition-colors shrink-0">
          <MessageSquarePlus className="w-3 h-3" />
          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
        </div>
        <span className="font-semibold tracking-tight">Feedback &amp; Ideas</span>
      </button>
    </div>
  );
};
