'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { SinglePageAudit, KeywordGapItem, AuditWorkspaceMode } from '@/types/seo';
import { analyzeKeywordGaps } from '@/lib/keyword-gap';
import {
  Target,
  Copy,
  Check,
  Sparkles,
  AlertTriangle,
  Layers,
  FileSpreadsheet,
  FileText,
  Search,
  X,
  ExternalLink,
  SlidersHorizontal,
  Download,
  ChevronDown,
} from 'lucide-react';
import { SEOExplanationTooltip } from '@/components/SEOExplanationTooltip';
import { AiSectionWriterModal } from './AiSectionWriterModal';
import { AiTopicalGapModal } from './AiTopicalGapModal';
import { Tooltip } from './Tooltip';
import { urlsMatch } from '@/lib/url-utils';

interface KeywordGapMatrixProps {
  results: SinglePageAudit[];
  targetUrl?: string;
  targetKeyword?: string;
  auditMode?: AuditWorkspaceMode;
}

type GapStatusTab = 'yourGaps' | 'common' | 'allGaps' | 'all';
type NGramFilter = 'all' | '1-gram' | '2-gram' | '3-gram';

export const KeywordGapMatrix: React.FC<KeywordGapMatrixProps> = ({
  results,
  targetUrl: initialTargetUrl,
  targetKeyword,
  auditMode = 'compare',
}) => {
  const validResults = useMemo(
    () => (results || []).filter((r) => r.status === 'success'),
    [results]
  );

  const isBlueprint = auditMode === 'blueprint';

  const [targetUrl, setTargetUrl] = useState<string>(
    isBlueprint ? '' : initialTargetUrl || validResults[0]?.url || ''
  );
  const [activeTab, setActiveTab] = useState<GapStatusTab>(
    isBlueprint ? 'common' : 'yourGaps'
  );

  useEffect(() => {
    if (isBlueprint) {
      setTargetUrl('');
      setActiveTab((prev) => (prev === 'yourGaps' ? 'common' : prev));
    } else {
      const nextTarget = initialTargetUrl || validResults[0]?.url || '';
      setTargetUrl(nextTarget);
    }
  }, [isBlueprint, initialTargetUrl, validResults]);
  const [activeGram, setActiveGram] = useState<NGramFilter>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [copiedWords, setCopiedWords] = useState(false);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isExportDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        exportDropdownRef.current &&
        !exportDropdownRef.current.contains(event.target as Node)
      ) {
        setIsExportDropdownOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsExportDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isExportDropdownOpen]);

  // AI Section Writer & Topical Blueprint States
  const [isAiWriterOpen, setIsAiWriterOpen] = useState(false);
  const [isTopicalBlueprintOpen, setIsTopicalBlueprintOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiTargetKeyword, setAiTargetKeyword] = useState('');
  const [aiContext, setAiContext] = useState('');

  const matchedTargetAudit = useMemo(() => {
    if (isBlueprint) return undefined;
    if (targetUrl) {
      return validResults.find((r) => urlsMatch(r.url, targetUrl));
    }
    return initialTargetUrl ? undefined : validResults[0];
  }, [isBlueprint, validResults, targetUrl, initialTargetUrl]);

  const hasUserTarget = Boolean(matchedTargetAudit);
  const effectiveActiveTab: GapStatusTab =
    !hasUserTarget && activeTab === 'yourGaps' ? 'common' : activeTab;

  const currentTargetUrl = matchedTargetAudit?.url || validResults[0]?.url || '';
  const targetAudit = matchedTargetAudit;

  const competitorAudits = useMemo(
    () =>
      matchedTargetAudit
        ? validResults.filter((r) => !urlsMatch(r.url, matchedTargetAudit.url))
        : validResults,
    [validResults, matchedTargetAudit]
  );

  const gapAnalysis = useMemo(
    () => analyzeKeywordGaps(validResults, currentTargetUrl, targetKeyword),
    [validResults, currentTargetUrl, targetKeyword]
  );

  const {
    totalUniqueKeywords,
    targetKeywordSummary,
    yourPageMissingGaps = [],
    commonCoreKeywords,
    keywordGaps,
    allItems,
  } = gapAnalysis;

  // Primary list selection by status
  const baseList = useMemo(() => {
    switch (effectiveActiveTab) {
      case 'yourGaps':
        return yourPageMissingGaps;
      case 'common':
        return commonCoreKeywords;
      case 'allGaps':
        return keywordGaps;
      case 'all':
      default:
        return allItems;
    }
  }, [effectiveActiveTab, yourPageMissingGaps, commonCoreKeywords, keywordGaps, allItems]);

  // Secondary filtering by N-Gram length & search term
  const filteredList = useMemo(() => {
    return baseList.filter((item) => {
      if (activeGram !== 'all' && item.nGramType !== activeGram) {
        return false;
      }
      if (
        searchTerm.trim() &&
        !item.phrase.toLowerCase().includes(searchTerm.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [baseList, activeGram, searchTerm]);

  if (validResults.length < 2) return null;

  // Copy plain words list
  const handleCopyWords = () => {
    const words = filteredList.map((item) => item.phrase).join('\n');
    navigator.clipboard.writeText(words);
    setCopiedWords(true);
    setTimeout(() => setCopiedWords(false), 2000);
  };

  // Copy Markdown Table for Notion/Docs
  const handleCopyMarkdown = () => {
    const headers = ['| Keyword Term | Type | Your Target Density | Max Competitor Density | Status |'];
    const divider = ['| :--- | :--- | :--- | :--- | :--- |'];
    const rows = filteredList.slice(0, 100).map((item) => {
      const status = item.isTargetPageMissing
        ? 'Missing (0%)'
        : item.isTargetPageUnderOptimized
        ? 'Low Density'
        : item.isCommonCore
        ? 'Common Core Covered'
        : 'Covered';
      return `| ${item.phrase} | ${item.nGramType} | ${item.targetPageDensity}% | ${item.maxDensity}% | ${status} |`;
    });

    const markdown = [
      `### Keyword Gap Analysis (${filteredList.length} Terms)`,
      `Target URL: ${currentTargetUrl}`,
      '',
      ...headers,
      ...divider,
      ...rows,
    ].join('\n');

    navigator.clipboard.writeText(markdown);
    setCopiedMarkdown(true);
    setTimeout(() => setCopiedMarkdown(false), 2000);
  };

  // Export CSV download
  const handleExportCsv = () => {
    const headers = ['Keyword Phrase,N-Gram Type,Your Target Density (%),Max Competitor Density (%),Gap Status'];
    const rows = filteredList.map((item) => {
      const status = item.isTargetPageMissing
        ? 'Missing'
        : item.isTargetPageUnderOptimized
        ? 'Low Density'
        : item.isCommonCore
        ? 'Common Core'
        : 'Covered';
      return `"${item.phrase.replace(/"/g, '""')}",${item.nGramType},${item.targetPageDensity},${item.maxDensity},"${status}"`;
    });

    const csvContent = '\uFEFF' + [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `keyword_gaps_${activeTab}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // AI Draft Section from Target Keyword & Missing Keyword Gaps
  const handleDraftWithAi = (specificPhrase?: string) => {
    const primaryTerm =
      specificPhrase ||
      targetKeyword?.trim() ||
      yourPageMissingGaps[0]?.phrase ||
      filteredList[0]?.phrase ||
      'SEO Content Strategy';
    const topGapsList = yourPageMissingGaps.slice(0, 8).map((g) => g.phrase);

    setAiTargetKeyword(primaryTerm);
    setAiTopic(`Strategic Guide: ${primaryTerm}`);
    setAiContext(
      `Primary target keyword: "${primaryTerm}". High-priority missing competitor keyword gaps to cover in subheadings and body paragraphs: ${topGapsList.join(', ')}`
    );
    setIsAiWriterOpen(true);
  };

  const getHostname = (url: string) => {
    try {
      return new URL(url).hostname;
    } catch {
      return url;
    }
  };

  const targetHost = getHostname(currentTargetUrl);

  return (
    <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/95 shadow-xs p-6 sm:p-7 space-y-5">
      {/* 1. Control & Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-white/[0.06]">
        <div className="space-y-1">
          <h4 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Target className="size-4 text-emerald-600 dark:text-emerald-400" />
            <span>Missing Keywords</span>
          </h4>
          <p className="text-[13px] text-slate-600 dark:text-slate-300">
            {hasUserTarget
              ? `Comparing ${targetHost} against ${validResults.length - 1} competitor${validResults.length - 1 > 1 ? 's' : ''}`
              : !isBlueprint && initialTargetUrl
              ? `Your page (${getHostname(initialTargetUrl)}) could not be crawled — comparing ${validResults.length} competitor${validResults.length > 1 ? 's' : ''}`
              : `Comparing shared & niche keywords across ${validResults.length} top Google competitors`}
          </p>
        </div>

        {/* 1-Click Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap shrink-0">
          <Tooltip content="Generate unified AI content blueprint for all missing competitor entities" side="top">
            <button
              type="button"
              onClick={() => setIsTopicalBlueprintOpen(true)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center gap-1.5 shadow-2xs transition-all active:scale-98 cursor-pointer"
              aria-label="Generate AI Topical Gap Blueprint"
            >
              <Sparkles className="size-3.5" />
              <span>Topical Gap Blueprint</span>
              <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-emerald-950/15 text-slate-950 font-bold">
                1 Credit
              </span>
            </button>
          </Tooltip>

          <div className="h-4 w-px bg-slate-200/60 dark:bg-white/10 mx-0.5 hidden sm:block" />

          {/* Unified Export Gaps Dropdown */}
          <div className="relative shrink-0" ref={exportDropdownRef}>
            <Tooltip content="Export Keywords" side="top">
              <button
                type="button"
                onClick={() => setIsExportDropdownOpen(!isExportDropdownOpen)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-50 dark:bg-white/[0.02] hover:bg-slate-100 dark:hover:bg-white/[0.05] border border-slate-200/50 dark:border-white/[0.05] text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="size-3.5 text-slate-400" />
                <span>Export</span>
                <ChevronDown
                  className={`size-3 text-slate-400 transition-transform duration-200 ${
                    isExportDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            </Tooltip>

            {isExportDropdownOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-48 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/10 shadow-xl p-1 z-30 space-y-0.5 animate-in fade-in zoom-in-95 duration-150">
                {/* 1. Export CSV */}
                <button
                  type="button"
                  onClick={() => {
                    handleExportCsv();
                    setIsExportDropdownOpen(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-center justify-between text-slate-700 dark:text-slate-200 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="font-medium">Export CSV</span>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40">
                    CSV
                  </span>
                </button>

                {/* 2. Copy Markdown */}
                <button
                  type="button"
                  onClick={() => {
                    handleCopyMarkdown();
                    setTimeout(() => setIsExportDropdownOpen(false), 800);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-center justify-between text-slate-700 dark:text-slate-200 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2">
                    {copiedMarkdown ? (
                      <Check className="size-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <FileText className="size-3.5 text-cyan-600 dark:text-cyan-400 shrink-0" />
                    )}
                    <span className={copiedMarkdown ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'font-medium'}>
                      {copiedMarkdown ? 'Copied Table!' : 'Copy Markdown'}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-400 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/5">
                    MD
                  </span>
                </button>

                {/* 3. Copy Phrases */}
                <button
                  type="button"
                  onClick={() => {
                    handleCopyWords();
                    setTimeout(() => setIsExportDropdownOpen(false), 800);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs flex items-center justify-between text-slate-700 dark:text-slate-200 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2">
                    {copiedWords ? (
                      <Check className="size-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <Copy className="size-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                    )}
                    <span className={copiedWords ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'font-medium'}>
                      {copiedWords ? 'Copied Phrases!' : 'Copy Phrases Only'}
                    </span>
                  </div>
                  <span className="text-xs font-mono font-bold text-purple-700 dark:text-purple-300 px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/40">
                    TXT
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 1.5 Primary Target Keyword Benchmark Strip */}
      {targetKeywordSummary && (
        <div className="p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Target className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Primary Target Keyword: &ldquo;{targetKeywordSummary.keyword}&rdquo;</span>
            </div>
            <p className="text-[13px] text-slate-600 dark:text-slate-300">
              {hasUserTarget ? (
                <>
                  Your page: <strong className="font-mono text-slate-900 dark:text-slate-100">{targetKeywordSummary.targetPageCount}</strong> mentions ({targetKeywordSummary.targetPageDensity}% density) &bull; Competitors avg <strong className="font-mono text-slate-900 dark:text-slate-100">{targetKeywordSummary.competitorAvgDensity}%</strong> (max {targetKeywordSummary.competitorMaxDensity}%).
                </>
              ) : (
                <>
                  Top competitors avg <strong className="font-mono text-slate-900 dark:text-slate-100">{targetKeywordSummary.competitorAvgDensity}%</strong> density (max {targetKeywordSummary.competitorMaxDensity}%).
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleDraftWithAi(targetKeywordSummary.keyword)}
            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-emerald-300/60 dark:border-emerald-700/60 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer transition-colors"
          >
            <Sparkles className="size-3.5" />
            <span>Draft Section for Keyword</span>
          </button>
        </div>
      )}

      {/* 2. Quiet Overview KPI Cards */}
      <div className={`grid grid-cols-1 ${hasUserTarget ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
        {/* Missing Gaps Card (only when a valid user page is part of the audit) */}
        {hasUserTarget && (
        <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/50 dark:border-white/[0.05] flex flex-col justify-between space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span>Missing on Your Page</span>
              <SEOExplanationTooltip text="Keywords and phrases used repeatedly by competitors that don't appear on your page yet." />
            </div>
            <span className="size-2 rounded-full bg-rose-500 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {yourPageMissingGaps.length}
            </span>
            <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              keywords to add
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Good opportunities to work into your headings and paragraphs.
          </p>
        </div>
        )}

        {/* Common Core Topics Card */}
        <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/50 dark:border-white/[0.05] flex flex-col justify-between space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span>Shared Topics</span>
              <SEOExplanationTooltip text="Core words and phrases that both your page and competitors already cover." />
            </div>
            <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {commonCoreKeywords.length}
            </span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              already covered
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Topics you already cover well—keep these in your content.
          </p>
        </div>

        {/* Total Discovered Vocabulary Card */}
        <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/50 dark:border-white/[0.05] flex flex-col justify-between space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="text-[13px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span>All Keywords Found</span>
              <SEOExplanationTooltip text="All 1-word, 2-word, and 3-word phrases found across all compared pages." />
            </div>
            <span className="size-2 rounded-full bg-slate-400 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums">
              {totalUniqueKeywords}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              total phrases
            </span>
          </div>
          <p className="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Includes single words, 2-word phrases, and 3-word phrases.
          </p>
        </div>
      </div>

      {/* 3. Dual-Axis Filter Controls (Status + N-Gram Length) & Search */}
      <div className="space-y-3 pt-1">
        {/* Primary Status Segmented Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-slate-900/90 border border-slate-200/60 dark:border-white/[0.06] overflow-x-auto scrollbar-none">
            {hasUserTarget && (
            <button
              onClick={() => setActiveTab('yourGaps')}
              className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                effectiveActiveTab === 'yourGaps'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span className="size-1.5 rounded-full bg-rose-500 shrink-0" />
              <span>Missing on Your Page ({yourPageMissingGaps.length})</span>
            </button>
            )}

            <button
              onClick={() => setActiveTab('common')}
              className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                effectiveActiveTab === 'common'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
              <span>Shared Topics ({commonCoreKeywords.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('allGaps')}
              className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                effectiveActiveTab === 'allGaps'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>All Gaps ({keywordGaps.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                effectiveActiveTab === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <span>All Keywords ({allItems.length})</span>
            </button>
          </div>

          {/* Search Input with Result Count Badge */}
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="size-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search phrases..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs border border-slate-200/60 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                title="Clear search"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>


        {/* Secondary N-Gram Length Filter Chips */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-white/5 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
              Words:
            </span>
            <button
              onClick={() => setActiveGram('all')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                activeGram === 'all'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setActiveGram('1-gram')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                activeGram === '1-gram'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20'
              }`}
            >
              1 Word
            </button>
            <button
              onClick={() => setActiveGram('2-gram')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                activeGram === '2-gram'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20'
              }`}
            >
              2 Words
            </button>
            <button
              onClick={() => setActiveGram('3-gram')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                activeGram === '3-gram'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20'
              }`}
            >
              3 Words
            </button>
          </div>

          <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            Showing <strong>{Math.min(filteredList.length, 60)}</strong> of{' '}
            <strong>{filteredList.length}</strong> terms
          </div>
        </div>
      </div>

      {/* Mobile Horizontal Scroll Indicator Cue */}
      <div className="flex md:hidden items-center justify-between px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-400">
        <span className="flex items-center gap-1.5 font-medium">
          <SlidersHorizontal className="size-3.5 text-emerald-500" />
          <span>Swipe horizontally to view competitor frequencies</span>
        </span>
        <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
          {results.length} URLs &rarr;
        </span>
      </div>

      {/* 4. Ergonomic Cross-Comparison Table with Sticky Column */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900 max-h-[520px] overflow-y-auto modal-scroll shadow-xs">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-20 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-white/10">
            <tr>
              {/* Sticky Left Column Header */}
              <th
                scope="col"
                className="py-3 px-4 w-60 min-w-[220px] shrink-0 sticky left-0 z-30 bg-slate-100 dark:bg-slate-900 border-r border-slate-200 dark:border-white/10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]"
              >
                <div className="font-semibold text-slate-800 dark:text-slate-100 text-xs">
                  Keyword or Phrase
                </div>
              </th>

              {/* N-Gram Length Tag */}
              <th scope="col" className="py-3 px-3 text-center w-20 shrink-0 font-semibold text-slate-600 dark:text-slate-300 text-xs border-r border-slate-200/80 dark:border-white/5">
                Words
              </th>

              {/* URL Columns */}
              {(() => {
                let compCounter = 0;
                return validResults.map((r, idx) => {
                  const isUserUrl = hasUserTarget && urlsMatch(r.url, currentTargetUrl);
                  const isBaselinePreview = !hasUserTarget && false;
                  if (!isUserUrl) compCounter += 1;
                  const hostname = getHostname(r.url);
                  return (
                    <th
                      key={idx}
                      scope="col"
                      className={`py-3 px-3 text-center w-44 min-w-[150px] max-w-[180px] border-r border-slate-200/80 dark:border-white/5 ${
                        isUserUrl ? 'bg-emerald-50/60 dark:bg-emerald-950/20' : ''
                      }`}
                    >
                      <div
                        className={`w-full py-1 px-2 rounded-lg flex flex-col items-center gap-0.5 ${
                          isUserUrl
                            ? 'bg-emerald-500/10 border border-emerald-500/30'
                            : isBaselinePreview
                            ? 'bg-slate-100 dark:bg-white/10'
                            : ''
                        }`}
                      >
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider ${
                            isUserUrl
                              ? 'bg-emerald-500 text-slate-950 flex items-center gap-1'
                              : 'text-slate-600 dark:text-slate-400 bg-slate-200/70 dark:bg-white/10'
                          }`}
                        >
                          {isUserUrl ? (
                            <>
                              <Target className="w-3 h-3" />
                              <span>Your Page</span>
                            </>
                          ) : (
                            `Competitor #${compCounter}`
                          )}
                        </span>
                        <div className="truncate max-w-[130px] text-slate-800 dark:text-slate-100 font-bold text-xs mt-0.5">
                          {hostname}
                        </div>
                      </div>
                    </th>
                  );
                });
              })()}

              {/* Status Indicator Header */}
              <th scope="col" className="py-3 px-4 text-center w-36 shrink-0 font-semibold text-slate-600 dark:text-slate-300 text-xs">
                Status
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 dark:divide-white/5 text-slate-800 dark:text-slate-200">
            {filteredList.length === 0 ? (
              <tr>
                <td
                  colSpan={validResults.length + 3}
                  className="py-12 text-center text-slate-500 dark:text-slate-400 text-xs"
                >
                  <div className="flex flex-col items-center justify-center gap-2">
                    <Search className="w-6 h-6 text-slate-500 dark:text-slate-400" />
                    <span className="font-semibold">No keywords match this filter.</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Try selecting &quot;All Keywords&quot; or clearing your search.
                    </span>
                  </div>
                </td>
              </tr>
            ) : (
              filteredList.slice(0, 80).map((item, idx) => (
                <tr
                  key={idx}
                  className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
                >
                  {/* Sticky Left Column: Keyword Term */}
                  <td className="py-2.5 px-4 font-medium text-[13px] text-slate-800 dark:text-slate-100 max-w-xs sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-white/10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.06)]">
                    <span className="font-semibold truncate block" title={item.phrase}>
                      {item.phrase}
                    </span>
                  </td>

                  {/* N-Gram Length */}
                  <td className="py-2.5 px-3 text-center text-xs text-slate-500 dark:text-slate-400 border-r border-slate-200/60 dark:border-white/5">
                    {item.nGramType === '1-gram' ? '1w' : item.nGramType === '2-gram' ? '2w' : '3w'}
                  </td>

                  {/* Competitor & Target Densities */}
                  {validResults.map((r, rIdx) => {
                    const data = item.presenceMap[r.url];
                    const density = data ? data.density : 0;
                    const count = data ? data.count : 0;
                    const isTarget = hasUserTarget && urlsMatch(r.url, currentTargetUrl);

                    return (
                      <td
                        key={rIdx}
                        className={`py-2 px-3 text-center border-r border-slate-200/60 dark:border-white/5 ${
                          isTarget ? 'bg-emerald-50/30 dark:bg-emerald-950/10' : ''
                        }`}
                      >
                        {density > 0 ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span
                              className={`font-mono text-xs tabular-nums ${
                                isTarget
                                  ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                                  : 'text-slate-800 dark:text-slate-100 font-medium'
                              }`}
                            >
                              {density.toFixed(2)}%{' '}
                              <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                                ({count}x)
                              </span>
                            </span>
                            <div className="w-14 h-1 bg-slate-100 dark:bg-white/10 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  isTarget ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-cyan-500'
                                }`}
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.round((density / Math.max(item.maxDensity || 1, 0.1)) * 100)
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400 text-xs font-mono">
                            0%
                          </span>
                        )}
                      </td>
                    );
                  })}

                  {/* Target Status Indicator */}
                  <td className="py-2.5 px-4 text-center">
                    {!hasUserTarget ? (
                      item.isCommonCore ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                          <span>Shared</span>
                        </span>
                      ) : item.missingInUrls.length > 0 ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                          <span>Gap ({item.missingInUrls.length} miss)</span>
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Covered
                        </span>
                      )
                    ) : item.isTargetPageMissing ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-300 dark:border-rose-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                        <span>Missing (0%)</span>
                      </span>
                    ) : item.isTargetPageUnderOptimized ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                        <span>Used Less</span>
                      </span>
                    ) : item.isCommonCore ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <span>Shared</span>
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Covered
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* AI Section Writer Modal */}
      <AiSectionWriterModal
        isOpen={isAiWriterOpen}
        onClose={() => setIsAiWriterOpen(false)}
        topic={aiTopic}
        targetKeyword={aiTargetKeyword}
        sectionHeading={aiTopic}
        context={aiContext}
      />

      {/* AI Topical Authority Blueprint Modal */}
      <AiTopicalGapModal
        isOpen={isTopicalBlueprintOpen}
        onClose={() => setIsTopicalBlueprintOpen(false)}
        targetUrl={currentTargetUrl}
        targetTitle={targetAudit?.meta?.title}
        targetDescription={targetAudit?.meta?.description}
        targetHeadings={targetAudit?.headings?.map((h) => h.text)}
        competitorUrls={competitorAudits.map((c) => c.url)}
        missingKeywords={yourPageMissingGaps.map((g) => g.phrase)}
        searchIntent={targetAudit?.searchIntent?.primaryIntent}
      />
    </div>
  );
};
