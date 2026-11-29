'use client';

import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Heading1,
  GitFork,
  Sparkles,
  XCircle,
} from 'lucide-react';

interface SampleComparisonPreviewProps {
  onTrySample?: () => void;
}

interface ComparisonRow {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  yoursValue: string;
  yoursNote: string;
  yoursStatus: 'error' | 'warning';
  theirsValue: string;
  theirsNote: string;
}

const SAMPLE_ROWS: ComparisonRow[] = [
  {
    id: 'title',
    label: 'Title Tag',
    icon: FileText,
    yoursValue: '71 characters',
    yoursNote: 'Truncated in search (>60 chars)',
    yoursStatus: 'warning',
    theirsValue: '58 characters',
    theirsNote: 'Fits cleanly in SERP',
  },
  {
    id: 'h1',
    label: 'H1 Heading',
    icon: Heading1,
    yoursValue: 'No H1 found (0)',
    yoursNote: 'Missing primary page heading',
    yoursStatus: 'error',
    theirsValue: '1 H1 found',
    theirsNote: 'Clear topic signal',
  },
  {
    id: 'redirect',
    label: 'Redirects',
    icon: GitFork,
    yoursValue: '3-hop redirect',
    yoursNote: 'Adds latency before 200 OK',
    yoursStatus: 'warning',
    theirsValue: 'Direct (200 OK)',
    theirsNote: '0 redirect hops',
  },
];

export const SampleComparisonPreview: React.FC<SampleComparisonPreviewProps> = ({
  onTrySample,
}) => {
  return (
    <section
      aria-label="Sample comparison report preview"
      className="max-w-[760px] mx-auto w-full"
    >
      <div className="glass-panel rounded-2xl border border-slate-200/90 dark:border-white/10 p-4 sm:p-5 shadow-xs space-y-3.5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              Sample Report
            </span>
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              What you&rsquo;ll see in ~30s
            </span>
          </div>

          {onTrySample && (
            <button
              type="button"
              onClick={onTrySample}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Run this sample</span>
            </button>
          )}
        </div>

        {/* Column Labels */}
        <div className="grid grid-cols-12 gap-3 px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <div className="col-span-12 sm:col-span-3">Signal</div>
          <div className="hidden sm:block sm:col-span-4">Your Page</div>
          <div className="hidden sm:block sm:col-span-5">Competitor #1</div>
        </div>

        {/* Comparison Rows */}
        <div className="space-y-2">
          {SAMPLE_ROWS.map((row) => {
            const RowIcon = row.icon;
            const isError = row.yoursStatus === 'error';

            return (
              <div
                key={row.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center rounded-xl border border-slate-200/70 dark:border-white/[0.07] bg-white/50 dark:bg-white/[0.02] px-3 py-2.5"
              >
                {/* Signal Label */}
                <div className="sm:col-span-3 flex items-center gap-2">
                  <RowIcon className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {row.label}
                  </span>
                </div>

                {/* Your Page */}
                <div className="sm:col-span-4 flex items-start gap-2">
                  {isError ? (
                    <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      <span className="sm:hidden text-slate-500 dark:text-slate-400 font-normal mr-1">
                        Yours:
                      </span>
                      {row.yoursValue}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {row.yoursNote}
                    </p>
                  </div>
                </div>

                {/* Competitor */}
                <div className="sm:col-span-5 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                      <span className="sm:hidden text-slate-500 dark:text-slate-400 font-normal mr-1">
                        Theirs:
                      </span>
                      {row.theirsValue}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {row.theirsNote}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
