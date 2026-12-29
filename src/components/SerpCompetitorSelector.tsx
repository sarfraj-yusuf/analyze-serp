'use client';

import React from 'react';
import { SerpLookupPayload } from '@/types/seo';
import { Check, ExternalLink, HelpCircle, RotateCcw, Sparkles } from 'lucide-react';

interface SerpCompetitorSelectorProps {
  serpData: SerpLookupPayload & { cached?: boolean };
  selectedUrls: string[];
  onToggleUrl: (url: string) => void;
  onReset: () => void;
  maxSelect?: number;
}

export const SerpCompetitorSelector: React.FC<SerpCompetitorSelectorProps> = ({
  serpData,
  selectedUrls,
  onToggleUrl,
  onReset,
  maxSelect = 4,
}) => {
  const selectedSet = new Set(selectedUrls);
  const paaCount = serpData.peopleAlsoAsk?.length || 0;

  return (
    <div className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-4 space-y-3 animate-in fade-in duration-200">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80 dark:border-white/[0.06]">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
            Top Google Results for &ldquo;{serpData.keyword}&rdquo;
          </span>
          <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300">
            {serpData.gl}
          </span>
          {serpData.cached && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              <Sparkles className="w-2.5 h-2.5" />
              <span>Cached &bull; 0 credit</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
            {selectedUrls.length}/{maxSelect} selected
          </span>
          <button
            type="button"
            onClick={onReset}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Change</span>
          </button>
        </div>
      </div>

      {/* Scrollable Results Checklist */}
      <div className="max-h-[280px] overflow-y-auto modal-scroll space-y-1.5 pr-1">
        {serpData.organic.map((item) => {
          const isChecked = selectedSet.has(item.link);
          const isDisabled = !isChecked && selectedUrls.length >= maxSelect;

          return (
            <div
              key={item.link}
              role="checkbox"
              aria-checked={isChecked}
              tabIndex={0}
              onClick={() => {
                if (!isDisabled) onToggleUrl(item.link);
              }}
              onKeyDown={(e) => {
                if ((e.key === ' ' || e.key === 'Enter') && !isDisabled) {
                  e.preventDefault();
                  onToggleUrl(item.link);
                }
              }}
              className={`flex items-start justify-between gap-3 p-2.5 rounded-xl border transition-all ${
                isChecked
                  ? 'bg-emerald-500/[0.08] border-emerald-500/35 cursor-pointer'
                  : isDisabled
                  ? 'bg-white/40 dark:bg-white/[0.01] border-slate-200/50 dark:border-white/[0.04] opacity-55 cursor-not-allowed'
                  : 'bg-white dark:bg-slate-900/50 border-slate-200/80 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/15 cursor-pointer'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <span
                  className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                    isChecked
                      ? 'bg-emerald-500 border-emerald-500 text-slate-950'
                      : 'border-slate-300 dark:border-white/20 bg-white dark:bg-slate-900'
                  }`}
                >
                  {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                </span>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                      #{item.position}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 truncate max-w-[220px]">
                      {item.displayDomain}
                    </span>
                    {item.isForumOrSocial && (
                      <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                        Forum / Social
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 line-clamp-1">
                    {item.title}
                  </p>
                </div>
              </div>

              <a
                href={item.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                aria-label={`Open ${item.displayDomain} in new tab`}
                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-slate-100 dark:hover:bg-white/5 shrink-0 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          );
        })}
      </div>

      {/* PAA Capture Notice */}
      {paaCount > 0 && (
        <div className="pt-2 border-t border-slate-200/80 dark:border-white/[0.06] flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <HelpCircle className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>
            <strong>{paaCount} Google &ldquo;People Also Ask&rdquo; questions</strong> captured &mdash; included automatically in your audit &amp; content outline.
          </span>
        </div>
      )}
    </div>
  );
};
