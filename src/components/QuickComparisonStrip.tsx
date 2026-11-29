'use client';

import React from 'react';
import { SinglePageAudit } from '@/types/seo';
import {
  FileText,
  Heading1,
  Gauge,
  AlignLeft,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowUpRight,
} from 'lucide-react';

interface QuickComparisonStripProps {
  targetAudit: SinglePageAudit;
  competitorAudit?: SinglePageAudit;
  onOpenMatrix?: () => void;
}

type DiffStatus = 'good' | 'warn' | 'bad';

interface DiffMetricCard {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  yoursValue: string;
  yoursNote: string;
  status: DiffStatus;
  theirsValue?: string;
}

export const QuickComparisonStrip: React.FC<QuickComparisonStripProps> = ({
  targetAudit,
  competitorAudit,
  onOpenMatrix,
}) => {
  const yourTitleLen = targetAudit.meta?.titleLength || 0;
  const yourTitleStatus: DiffStatus =
    yourTitleLen === 0 ? 'bad' : yourTitleLen > 60 || targetAudit.meta?.titleTruncated ? 'warn' : 'good';
  const yourTitleNote =
    yourTitleLen === 0
      ? 'Missing title tag'
      : yourTitleLen > 60 || targetAudit.meta?.titleTruncated
      ? 'Truncated (>60 chars)'
      : 'Optimal SERP length';

  const yourH1Count = (targetAudit.headings || []).filter((h) => h.level === 'h1').length;
  const yourH1Status: DiffStatus = yourH1Count === 1 ? 'good' : yourH1Count === 0 ? 'bad' : 'warn';
  const yourH1Note =
    yourH1Count === 1
      ? 'Single clear H1'
      : yourH1Count === 0
      ? 'Missing primary H1'
      : 'Multiple H1 tags';

  const yourTtfb = Math.round(targetAudit.technicalAudit?.ttfbMs || 0);
  const yourSpeedStatus: DiffStatus = yourTtfb <= 400 ? 'good' : yourTtfb <= 800 ? 'warn' : 'bad';
  const yourSpeedNote =
    yourTtfb <= 400 ? 'Fast server response' : yourTtfb <= 800 ? 'Moderate latency' : 'Slow TTFB (>800ms)';

  const yourWords = targetAudit.wordCount || 0;
  const compWords = competitorAudit?.wordCount || 0;
  const wordStatus: DiffStatus =
    compWords > 0
      ? yourWords >= compWords * 0.8
        ? 'good'
        : yourWords >= compWords * 0.5
        ? 'warn'
        : 'bad'
      : yourWords >= 600
      ? 'good'
      : 'warn';
  const wordNote =
    compWords > 0
      ? yourWords >= compWords * 0.8
        ? 'Matches benchmark depth'
        : `${Math.max(0, compWords - yourWords).toLocaleString()} fewer words`
      : yourWords >= 600
      ? 'Solid content depth'
      : 'Thin content (<600w)';

  const compTitleLen = competitorAudit?.meta?.titleLength;
  const compH1Count = competitorAudit
    ? (competitorAudit.headings || []).filter((h) => h.level === 'h1').length
    : undefined;
  const compTtfb = competitorAudit ? Math.round(competitorAudit.technicalAudit?.ttfbMs || 0) : undefined;

  const cards: DiffMetricCard[] = [
    {
      id: 'title',
      label: 'Title Tag',
      icon: FileText,
      yoursValue: yourTitleLen > 0 ? `${yourTitleLen} chars` : 'Missing',
      yoursNote: yourTitleNote,
      status: yourTitleStatus,
      theirsValue: compTitleLen !== undefined ? `${compTitleLen} chars` : undefined,
    },
    {
      id: 'h1',
      label: 'H1 Heading',
      icon: Heading1,
      yoursValue: `${yourH1Count} H1`,
      yoursNote: yourH1Note,
      status: yourH1Status,
      theirsValue: compH1Count !== undefined ? `${compH1Count} H1` : undefined,
    },
    {
      id: 'ttfb',
      label: 'Server Speed',
      icon: Gauge,
      yoursValue: `${yourTtfb}ms`,
      yoursNote: yourSpeedNote,
      status: yourSpeedStatus,
      theirsValue: compTtfb !== undefined ? `${compTtfb}ms` : undefined,
    },
    {
      id: 'words',
      label: 'Word Count',
      icon: AlignLeft,
      yoursValue: `${yourWords.toLocaleString()}w`,
      yoursNote: wordNote,
      status: wordStatus,
      theirsValue: competitorAudit ? `${compWords.toLocaleString()}w` : undefined,
    },
  ];

  let compHost = 'Top Benchmark';
  if (competitorAudit) {
    try {
      compHost = new URL(competitorAudit.url).hostname.replace(/^www\./, '');
    } catch {
      compHost = 'Top Benchmark';
    }
  }

  return (
    <section aria-label="Quick side-by-side comparison" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Quick Snapshot
          </span>
          {competitorAudit && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              vs. <span className="font-mono text-slate-700 dark:text-slate-300">{compHost}</span>
            </span>
          )}
        </div>

        {competitorAudit && onOpenMatrix && (
          <button
            type="button"
            onClick={onOpenMatrix}
            className="px-2.5 py-1 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Full Compare</span>
            <ArrowUpRight className="size-3.5" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((card) => {
          const Icon = card.icon;
          const StatusIcon =
            card.status === 'good'
              ? CheckCircle2
              : card.status === 'warn'
              ? AlertTriangle
              : XCircle;
          const statusColor =
            card.status === 'good'
              ? 'text-emerald-500'
              : card.status === 'warn'
              ? 'text-amber-500'
              : 'text-rose-500';

          return (
            <button
              key={card.id}
              type="button"
              onClick={onOpenMatrix}
              disabled={!onOpenMatrix || !competitorAudit}
              className="text-left p-3.5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/15 transition-colors shadow-2xs space-y-2 cursor-pointer disabled:cursor-default"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Icon className="size-3.5 shrink-0" />
                  <span>{card.label}</span>
                </div>
                <StatusIcon className={`size-4 shrink-0 ${statusColor}`} />
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <div className="text-base font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100">
                  {card.yoursValue}
                </div>
                {card.theirsValue && (
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    vs {card.theirsValue}
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {card.yoursNote}
              </p>
            </button>
          );
        })}
      </div>
    </section>
  );
};
