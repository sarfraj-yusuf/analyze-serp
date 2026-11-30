'use client';

import React from 'react';
import { BookOpen, ArrowUp } from 'lucide-react';

interface ToolGuideDividerProps {
  label?: string;
}

export const ToolGuideDivider: React.FC<ToolGuideDividerProps> = ({
  label = 'Tool Guide & Documentation',
}) => {
  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div
      aria-label="End of tool results, start of documentation"
      className="max-w-5xl mx-auto w-full pt-6 pb-2 flex items-center gap-3"
    >
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-slate-300 dark:via-white/15 to-slate-300 dark:to-white/15" />

      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-100 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shadow-2xs shrink-0">
        <BookOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
        <span>{label}</span>
        <span className="text-slate-300 dark:text-white/15">|</span>
        <button
          type="button"
          onClick={scrollToTop}
          className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
          title="Back to tool input and results"
        >
          <ArrowUp className="w-3 h-3" />
          <span>Back to Tool</span>
        </button>
      </div>

      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-slate-300 dark:via-white/15 to-slate-300 dark:to-white/15" />
    </div>
  );
};
