'use client';

import React, { useState } from 'react';
import { SerpAlignmentReport, SinglePageAudit } from '@/types/seo';
import { Target, Sparkles, ArrowRight, ShieldCheck, AlertCircle, CheckCircle2, XCircle, Award, Copy, Check } from 'lucide-react';
import { Tooltip } from './Tooltip';

interface SerpHeroHeaderProps {
  report: SerpAlignmentReport;
  results?: SinglePageAudit[];
  onScrollToActionPlan?: () => void;
}

export const SerpHeroHeader: React.FC<SerpHeroHeaderProps> = ({ report, results = [], onScrollToActionPlan }) => {
  const {
    alignmentScore,
    opportunityCount,
    verdictHeadline,
    verdictSubtext,
    highImpactCount,
    improvementsCount,
    strengthsCount,
    targetUrl,
    targetKeywordBreakdown,
    competitorKeywordCoverage,
    top3Opportunities,
  } = report;

  const [isCopied, setIsCopied] = useState(false);

  const handleCopyTopOutline = () => {
    if (!results || results.length === 0) return;
    const validResults = results.filter((r) => r.status === 'success');
    if (validResults.length === 0) return;

    // Filter out targetUrl if multiple competitors exist
    let competitors = validResults;
    if (validResults.length > 1 && targetUrl) {
      const filtered = validResults.filter((r) => r.url !== targetUrl);
      if (filtered.length > 0) competitors = filtered;
    }

    // Pick top winner with richest heading structure
    const winner = competitors.reduce((best, current) => {
      const currentHeadings = current.headings?.length || 0;
      const bestHeadings = best.headings?.length || 0;
      return currentHeadings > bestHeadings ? current : best;
    }, competitors[0]);

    if (!winner) return;

    const headings = winner.headings || [];
    let domain = winner.url;
    try {
      domain = new URL(winner.url).hostname;
    } catch {}

    let md = `# Competitor Outline: ${winner.meta?.title || domain}\n`;
    md += `> Source URL: ${winner.url}\n\n`;

    if (headings.length === 0) {
      md += `*No H1-H6 headings detected on this competitor page.*\n`;
    } else {
      headings.forEach((h: { level: string; text: string }) => {
        const lvl = h.level.toLowerCase();
        if (lvl === 'h1') md += `# ${h.text}\n`;
        else if (lvl === 'h2') md += `## ${h.text}\n`;
        else if (lvl === 'h3') md += `### ${h.text}\n`;
        else if (lvl === 'h4') md += `#### ${h.text}\n`;
        else md += `- ${h.text}\n`;
      });
    }

    navigator.clipboard.writeText(md);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2500);
  };

  // Determine status indicators based on score
  let scoreDotClass = 'bg-emerald-500';
  let scoreBarClass = 'bg-emerald-500';
  let scoreLabel = 'Strong Parity';

  if (alignmentScore < 60) {
    scoreDotClass = 'bg-red-500';
    scoreBarClass = 'bg-red-500';
    scoreLabel = 'Major Gaps';
  } else if (alignmentScore < 80) {
    scoreDotClass = 'bg-amber-500';
    scoreBarClass = 'bg-amber-500';
    scoreLabel = 'Moderate Opportunities';
  }

  let host = targetUrl;
  try {
    host = new URL(targetUrl).hostname;
  } catch {}

  const competitorCount = results.filter((r) => r.status === 'success').length - (targetUrl ? 1 : 0);

  return (
    <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-xs space-y-5 relative">
      {/* Header & Copy Outline Utility */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-slate-100 dark:border-white/[0.06]">
        <div>
          <h3 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            At a Glance
          </h3>
          <p className="text-[13px] text-slate-600 dark:text-slate-300 mt-0.5">
            A quick breakdown of what to fix first and what is already working well.
          </p>
        </div>

        {/* 1-Click Copy Winner Heading Outline */}
        {results && results.length > 0 && (
          <Tooltip
            content={isCopied ? 'Outline Copied!' : 'Copy Top Competitor Outline'}
            side="top"
          >
            <button
              type="button"
              onClick={handleCopyTopOutline}
              aria-label="Copy Top Competitor Outline"
              className="px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border border-slate-200/60 dark:border-white/[0.06] text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            >
              {isCopied ? (
                <>
                  <Check className="size-3.5 text-emerald-500" />
                  <span>Copied Outline</span>
                </>
              ) : (
                <>
                  <Copy className="size-3.5 text-slate-400" />
                  <span>Copy Competitor Outline</span>
                </>
              )}
            </button>
          </Tooltip>
        )}
      </div>

      {/* 3 Telemetry Summary Columns - Clean Borderless Stat Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-white/5">
        {/* Metric 1: High Impact */}
        <button
          type="button"
          onClick={onScrollToActionPlan}
          className="py-2 sm:py-0 sm:px-4 first:pl-0 last:pr-0 cursor-pointer group text-left w-full"
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="size-2 rounded-full bg-rose-500 shrink-0" />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Quick Wins
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-800 dark:text-slate-100 tabular-nums">
              {highImpactCount}
            </span>
            <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">High Impact</span>
          </div>
          <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            Easy changes that can improve rankings fast.
          </p>
        </button>

        {/* Metric 2: Improvements */}
        <button
          type="button"
          onClick={onScrollToActionPlan}
          className="py-2 sm:py-0 sm:px-4 cursor-pointer group text-left w-full"
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="size-2 rounded-full bg-amber-500 shrink-0" />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Improvements
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-800 dark:text-slate-100 tabular-nums">
              {improvementsCount}
            </span>
            <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">Worth Planning</span>
          </div>
          <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            Updates to headings, content depth, and page structure.
          </p>
        </button>

        {/* Metric 3: Strengths */}
        <button
          type="button"
          onClick={() => {
            const el = document.getElementById('foundations-safeguards-section') || document.getElementById('strengths-section');
            if (el) {
              el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }}
          className="py-2 sm:py-0 sm:px-4 last:pr-0 cursor-pointer group text-left w-full"
        >
          <div className="flex items-center gap-2 mb-1">
            <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Already Working
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-800 dark:text-slate-100 tabular-nums">
              {strengthsCount}
            </span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Strengths</span>
          </div>
          <p className="text-[13px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
            Areas where your page already matches or beats competitors.
          </p>
        </button>
      </div>

      {/* Target Keyword Coverage Strip */}
      {targetKeywordBreakdown && (
        <div className="pt-4 border-t border-slate-100 dark:border-white/[0.04] space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <Target className="size-3.5 text-emerald-500" />
                <span>Target Keyword Check: &ldquo;{targetKeywordBreakdown.keyword}&rdquo;</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold border ${
                  targetKeywordBreakdown.keywordScore >= 75
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
                    : targetKeywordBreakdown.keywordScore >= 45
                    ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20'
                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/20'
                }`}
              >
                {targetKeywordBreakdown.keywordScore}/100 ({targetKeywordBreakdown.status})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
              <span>
                {targetKeywordBreakdown.bodyCount} mentions ({targetKeywordBreakdown.bodyDensity}%)
              </span>
              {competitorKeywordCoverage && competitorCount > 0 && (
                <>
                  <span>&bull;</span>
                  <span>
                    SERP avg {competitorKeywordCoverage.avgCompetitorScore}/100 ({competitorKeywordCoverage.avgCompetitorDensity}%)
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { label: 'Title Tag', ok: targetKeywordBreakdown.inTitle },
              { label: 'H1 Heading', ok: targetKeywordBreakdown.inH1 },
              { label: 'First 100 Words', ok: targetKeywordBreakdown.inOpeningText },
              { label: 'H2/H3 Headings', ok: targetKeywordBreakdown.inSubheadings },
              { label: 'Meta Description', ok: targetKeywordBreakdown.inMetaDescription },
              {
                label: targetKeywordBreakdown.isRootUrl ? 'Root URL' : 'URL Slug',
                ok: targetKeywordBreakdown.isRootUrl ? true : targetKeywordBreakdown.inUrlSlug,
              },
            ].map((sig) => (
              <span
                key={sig.label}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                  sig.ok
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200/70 dark:border-emerald-800/50'
                    : 'bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200/70 dark:border-rose-800/50'
                }`}
              >
                {sig.ok ? (
                  <CheckCircle2 className="size-3 text-emerald-500 shrink-0" />
                ) : (
                  <XCircle className="size-3 text-rose-500 shrink-0" />
                )}
                <span>{sig.label}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
