'use client';

import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { SinglePageAudit, AuditWorkspaceMode, SerpPaaItem } from '@/types/seo';
import { analyzeSerpAlignment } from '@/lib/serp-decision-engine';
import { SerpHeroHeader } from './SerpHeroHeader';
import { SerpConsensusBlueprint } from './SerpConsensusBlueprint';
import { TechnicalHygieneCard } from './TechnicalHygieneCard';
import { ActionMatrixRoadmap } from './ActionMatrixRoadmap';
import { DontTouchStrengthsCard } from './DontTouchStrengthsCard';
import { KeywordGapMatrix } from './KeywordGapMatrix';
import { ComparisonMatrix } from './ComparisonMatrix';
import dynamic from 'next/dynamic';
import { SingleAuditCard } from './SingleAuditCard';
import { ExportDropdown } from './ExportDropdown';
import { Tooltip } from './Tooltip';
import { QuickComparisonStrip } from './QuickComparisonStrip';
import { SEOExplanationTooltip } from './SEOExplanationTooltip';
import { urlsMatch } from '@/lib/url-utils';

const ContentBriefGenerator = dynamic(
  () => import('./ContentBriefGenerator').then((mod) => mod.ContentBriefGenerator),
  { ssr: false }
);
const WhiteLabelPdfModal = dynamic(
  () => import('./WhiteLabelPdfModal').then((mod) => mod.WhiteLabelPdfModal),
  { ssr: false }
);
const AuditDiffModal = dynamic(
  () => import('./AuditDiffModal').then((mod) => mod.AuditDiffModal),
  { ssr: false }
);
const InternalLinkTopologyModal = dynamic(
  () => import('./InternalLinkTopologyModal').then((mod) => mod.InternalLinkTopologyModal),
  { ssr: false }
);
const ShareAuditModal = dynamic(
  () => import('./ShareAuditModal').then((mod) => mod.ShareAuditModal),
  { ssr: false }
);
const AuthModal = dynamic(
  () => import('./AuthModal').then((mod) => mod.AuthModal),
  { ssr: false }
);
import {
  Activity,
  Target,
  Layers,
  Search,
  FileText,
  Download,
  Copy,
  Check,
  RotateCcw,
  ExternalLink,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Award,
  Share2,
  SlidersHorizontal,
  FileCode,
  GitCompare,
  Network,
  AlertTriangle,
  AlertCircle,
  Cloud,
  MoreHorizontal,
  Trophy,
  RefreshCw,
  HelpCircle,
  FileEdit,
  TrendingUp,
} from 'lucide-react';

export type WorkspaceTab = 'overview' | 'keywords' | 'matrix' | 'inspector' | 'brief';

interface CompetitorWorkspaceProps {
  results: SinglePageAudit[];
  targetUrl?: string;
  targetKeyword?: string;
  urls?: string[];
  auditMode?: AuditWorkspaceMode;
  peopleAlsoAsk?: SerpPaaItem[];
  initialOpenDiff?: boolean;
  onStartNewAudit?: () => void;
  onEditUrls?: () => void;
  onReRunAudit?: () => void;
}

export const CompetitorWorkspace: React.FC<CompetitorWorkspaceProps> = ({
  results,
  targetUrl,
  targetKeyword,
  urls = [],
  auditMode = 'compare',
  peopleAlsoAsk = [],
  initialOpenDiff = false,
  onStartNewAudit,
  onEditUrls,
  onReRunAudit,
}) => {
  const { data: session } = useSession();
  const isBlueprint = auditMode === 'blueprint';
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => {
    if (auditMode === 'blueprint') return 'brief';
    if (typeof window === 'undefined') return 'overview';
    try {
      const saved = sessionStorage.getItem('analyzeserp_active_tab') as WorkspaceTab | null;
      if (saved && ['overview', 'keywords', 'matrix', 'inspector', 'brief'].includes(saved)) {
        return saved;
      }
    } catch {}
    return 'overview';
  });

  useEffect(() => {
    if (auditMode === 'blueprint') {
      setActiveTab('brief');
    }
  }, [auditMode]);
  const [activeUrlIndex, setActiveUrlIndex] = useState<number>(0);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isDiffModalOpen, setIsDiffModalOpen] = useState(initialOpenDiff);
  const [isTopologyModalOpen, setIsTopologyModalOpen] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isMoreMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setIsMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMoreMenuOpen]);

  // Filter valid successful results vs failed results
  const validResults = useMemo(() => {
    return (results || []).filter((r) => r.status === 'success');
  }, [results]);

  const failedResults = useMemo(() => {
    return (results || []).filter((r) => r.status === 'error');
  }, [results]);

  // Compute SERP alignment report
  const report = useMemo(() => {
    if (validResults.length === 0) return null;
    return analyzeSerpAlignment(validResults, targetUrl, targetKeyword, {
      mode: auditMode,
      peopleAlsoAsk,
    });
  }, [validResults, targetUrl, targetKeyword, auditMode, peopleAlsoAsk]);

  const availableTabs: WorkspaceTab[] = useMemo(() => {
    if (isBlueprint) {
      const tabs: WorkspaceTab[] = ['brief'];
      if (validResults.length >= 2) tabs.push('keywords', 'matrix');
      tabs.push('inspector');
      return tabs;
    }
    const tabs: WorkspaceTab[] = ['overview'];
    if (validResults.length >= 2) tabs.push('keywords', 'matrix');
    tabs.push('inspector', 'brief');
    return tabs;
  }, [validResults.length, isBlueprint]);

  if (!results || results.length === 0) {
    return null;
  }

  // Gracefully handle edge-case where ALL audited URLs failed (e.g. offline, DNS failure, 404)
  if (validResults.length === 0) {
    return (
      <div className="p-6 sm:p-8 rounded-2xl glass-panel border border-rose-300 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 text-center space-y-4 max-w-2xl mx-auto my-8 animate-in fade-in">
        <div className="size-12 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 flex items-center justify-center mx-auto">
          <AlertCircle className="size-6" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Unable to Benchmark Audited URLs
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            The target and competitor servers could not be crawled due to DNS resolution failures, offline hosts, or connection timeouts.
          </p>
        </div>
        <div className="space-y-2 text-left max-w-lg mx-auto pt-2">
          {failedResults.map((f, i) => (
            <div key={i} className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/40 text-xs flex items-start gap-2.5">
              <AlertTriangle className="size-4 text-rose-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-mono font-bold text-slate-800 dark:text-slate-200 truncate block">
                  {f.url}
                </span>
                <span className="text-[11px] text-rose-600 dark:text-rose-400 leading-relaxed block">
                  {f.errorMessage || 'Failed to fetch webpage.'}
                </span>
              </div>
            </div>
          ))}
        </div>
        {onEditUrls && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onEditUrls}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-bold transition-colors shadow-xs cursor-pointer inline-flex items-center gap-2"
            >
              <SlidersHorizontal className="size-3.5" />
              <span>Adjust Competitor URLs</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!report) {
    return null;
  }

  const matchedTargetAudit = isBlueprint
    ? undefined
    : targetUrl
    ? validResults.find((r) => urlsMatch(r.url, targetUrl))
    : validResults[0];
  const effectiveTargetUrl = isBlueprint
    ? ''
    : matchedTargetAudit?.url || targetUrl || '';
  const targetAudit = matchedTargetAudit;
  const competitorAudits = isBlueprint
    ? validResults
    : matchedTargetAudit
    ? validResults.filter((r) => !urlsMatch(r.url, matchedTargetAudit.url))
    : validResults;
  const competitorUrls = competitorAudits.map((r) => r.url);
  const competitorCount = competitorUrls.length;
  const avgCompetitorWords =
    validResults.length > 0
      ? Math.round(validResults.reduce((acc, r) => acc + (r.wordCount || 0), 0) / validResults.length)
      : 1200;
  const blueprintTargetWords = report.wordCountBenchmark?.median
    ? Math.round(report.wordCountBenchmark.median * 1.05)
    : Math.round(avgCompetitorWords * 1.15);
  const bestCompetitor = competitorAudits.length > 0
    ? competitorAudits.reduce((best, curr) => {
        const scoreAudit = (a: SinglePageAudit) => {
          const tech = a.technicalAudit?.technicalScore || 0;
          const schema = a.meta?.hasJsonLdSchema ? 15 : 0;
          const h1 = a.headings?.some((h) => h.level === 'h1') ? 10 : 0;
          const depth = Math.min(20, Math.round((a.wordCount || 0) / 100));
          return tech + schema + h1 + depth;
        };
        return scoreAudit(curr) > scoreAudit(best) ? curr : best;
      }, competitorAudits[0])
    : undefined;

  const handleTabSwitch = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    try {
      sessionStorage.setItem('analyzeserp_active_tab', tab);
    } catch {}
    const el = document.getElementById('workspace-tabs-bar');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleTabsKeyDown = (e: React.KeyboardEvent) => {
    const currentIndex = availableTabs.indexOf(activeTab);
    if (currentIndex === -1) return;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const nextTab = availableTabs[(currentIndex + 1) % availableTabs.length];
      handleTabSwitch(nextTab);
      document.getElementById(`tab-${nextTab}`)?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prevTab = availableTabs[(currentIndex - 1 + availableTabs.length) % availableTabs.length];
      handleTabSwitch(prevTab);
      document.getElementById(`tab-${prevTab}`)?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      handleTabSwitch(availableTabs[0]);
      document.getElementById(`tab-${availableTabs[0]}`)?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      const lastTab = availableTabs[availableTabs.length - 1];
      handleTabSwitch(lastTab);
      document.getElementById(`tab-${lastTab}`)?.focus();
    }
  };

  const handleGoToActionPlan = () => {
    const el = document.getElementById('action-plan-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopySummary = () => {
    const summaryText = [
      `AnalyzeSERP Competitor Audit Summary`,
      `Target URL: ${effectiveTargetUrl}`,
      targetKeyword ? `Target Keyword: ${targetKeyword}` : '',
      `Competitors Benchmarked: ${competitorCount}`,
      `SERP Alignment Score: ${report.alignmentScore}%`,
      `Verdict: ${report.verdictHeadline}`,
      `Top Opportunities: ${report.opportunityCount} identified`,
    ]
      .filter(Boolean)
      .join('\n');

    navigator.clipboard.writeText(summaryText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleShareLink = () => {
    if (typeof window === 'undefined') return;
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  };

  return (
    <div id="competitor-workspace" className="space-y-8 sm:space-y-10 animate-in fade-in duration-300">
      
      {/* Competitor Offline / Error Alert Banner */}
      {failedResults.length > 0 && (
        <div className="p-3.5 sm:p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-950 dark:text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0">
              <AlertTriangle className="size-4" />
            </div>
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {failedResults.length === 1 ? '1 Competitor URL Unreachable' : `${failedResults.length} Competitor URLs Unreachable`}:
              </span>{' '}
              <span className="text-slate-700 dark:text-slate-300">
                {failedResults.map((f) => {
                  try {
                    return new URL(f.url).hostname;
                  } catch {
                    return f.url;
                  }
                }).join(', ')}{' '}
                — {failedResults[0].errorMessage || 'Connection timeout or offline host'}. (Excluded from benchmark matrix).
              </span>
            </div>
          </div>
          {onEditUrls && (
            <button
              type="button"
              onClick={onEditUrls}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-900 dark:text-amber-200 font-bold text-xs shrink-0 self-start sm:self-auto transition-colors cursor-pointer border border-amber-500/30"
            >
              Replace URL
            </button>
          )}
        </div>
      )}

      {/* 1. EXECUTIVE SERP PARITY COCKPIT */}
      <div className="rounded-3xl p-6 sm:p-7 bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-sm relative z-40">
        
        {/* Tier 1: Top Context Strip & Command Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-white/[0.06]">
          {/* Left Context: Status & Focus Keyword */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Live Audit
            </span>
            {targetKeyword && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-300">
                <Target className="size-3.5 text-emerald-500" />
                <span className="text-slate-500 dark:text-slate-400">Keyword:</span>
                <strong className="font-semibold text-slate-900 dark:text-slate-100">&ldquo;{targetKeyword}&rdquo;</strong>
              </span>
            )}
          </div>

          {/* Right: Minimal Action Group */}
          <div className="flex flex-wrap items-center gap-1.5">
            {onReRunAudit && (
              <button
                type="button"
                onClick={onReRunAudit}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1.5 border border-slate-200/60 dark:border-white/[0.06] transition-colors cursor-pointer"
                aria-label="Re-run this audit"
                title="Re-run comparison with current URLs"
              >
                <RefreshCw className="size-3.5 text-emerald-500" />
                <span>Re-Audit</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsShareModalOpen(true)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1.5 border border-slate-200/60 dark:border-white/[0.06] transition-colors cursor-pointer"
              aria-label="Share audit report"
            >
              <Share2 className="size-3.5 text-slate-500 dark:text-slate-400" />
              <span>Share</span>
            </button>

            <ExportDropdown
              report={report}
              validResults={validResults}
              targetUrl={effectiveTargetUrl}
              onOpenPdfModal={() => setIsPdfModalOpen(true)}
            />

            {/* More Tools Dropdown */}
            <div className="relative" ref={moreMenuRef}>
              <button
                type="button"
                onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                aria-expanded={isMoreMenuOpen}
                aria-label="More audit tools"
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300 text-xs font-medium flex items-center gap-1 border border-slate-200/60 dark:border-white/[0.06] transition-colors cursor-pointer"
              >
                <MoreHorizontal className="size-3.5" />
                <span className="hidden sm:inline">More</span>
              </button>

              {isMoreMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-lg py-1.5 z-50 text-xs animate-in fade-in duration-150">
                  {session?.user?.email ? (
                    <div className="px-3 py-2 text-emerald-600 dark:text-emerald-400 flex items-center gap-2 font-medium">
                      <Cloud className="size-3.5 shrink-0" />
                      <span>Saved to Cloud</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        setShowAuthModal(true);
                      }}
                      className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                    >
                      <Cloud className="size-3.5 text-slate-400 shrink-0" />
                      <span>Save to Cloud</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      handleCopySummary();
                      setIsMoreMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                  >
                    {copied ? <Check className="size-3.5 text-emerald-500 shrink-0" /> : <Copy className="size-3.5 text-slate-400 shrink-0" />}
                    <span>{copied ? 'Summary Copied!' : 'Copy Summary'}</span>
                  </button>

                  {!isBlueprint && targetAudit && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setIsDiffModalOpen(true);
                    }}
                    className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                  >
                    <GitCompare className="size-3.5 text-slate-400 shrink-0" />
                    <span>Compare Before &amp; After</span>
                  </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setIsMoreMenuOpen(false);
                      setIsTopologyModalOpen(true);
                    }}
                    className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                  >
                    <Network className="size-3.5 text-slate-400 shrink-0" />
                    <span>Internal Link Map</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Tier 2: Balanced 2-Column Cockpit Body */}
        {isBlueprint ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-stretch">
            {/* Left Column (7 Cols): Blueprint Context & Benchmarked Rivals */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-5 min-w-0">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 inline-flex items-center gap-1.5">
                    <FileEdit className="size-3.5" />
                    <span>Content Blueprint &amp; Starter Draft</span>
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    &bull; No target URL entered yet
                  </span>
                </div>

                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  {targetKeyword
                    ? `Ranking Blueprint for “${targetKeyword}”`
                    : 'SERP Content Blueprint & Starter Draft'}
                </h2>
                <p className="text-[13px] sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Built from {competitorCount} top-ranking competitor{competitorCount > 1 ? 's' : ''}. Use the starter draft, subheadings, and People Also Ask questions below to write a page engineered to rank.
                </p>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                  Benchmarked {competitorCount} ranking page{competitorCount > 1 ? 's' : ''}:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {competitorUrls.map((cUrl, cIdx) => {
                    let host = '';
                    try {
                      host = new URL(cUrl).hostname.replace(/^www\./, '');
                    } catch {
                      host = cUrl;
                    }
                    const compAudit = validResults.find((r) => urlsMatch(r.url, cUrl));
                    return (
                      <a
                        key={cIdx}
                        href={cUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 font-mono text-xs flex items-center gap-2 transition-colors group max-w-[290px]"
                        title={cUrl}
                      >
                        <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <span className="truncate font-medium">{host}</span>
                        {compAudit?.wordCount ? (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            ({compAudit.wordCount.toLocaleString()}w)
                          </span>
                        ) : null}
                        {compAudit?.domainAuthority ? (
                          <span
                            className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold"
                            title={`Open PageRank: ${compAudit.domainAuthority.pageRank}/10${
                              typeof compAudit.domainAuthority.referringDomains === 'number'
                                ? ` • ${compAudit.domainAuthority.referringDomains.toLocaleString()} referring ${
                                    compAudit.domainAuthority.isSubdomainScore ? 'hosts' : 'domains'
                                  }`
                                : ''
                            }${
                              typeof compAudit.domainAuthority.momentum6m === 'number'
                                ? ` • 6m trend: ${compAudit.domainAuthority.momentum6m >= 0 ? '+' : ''}${compAudit.domainAuthority.momentum6m}`
                                : ''
                            }`}
                          >
                            &bull; Auth {compAudit.domainAuthority.pageRank}
                          </span>
                        ) : null}
                        <ExternalLink className="size-3 text-slate-400 group-hover:text-emerald-500 shrink-0 transition-colors" />
                      </a>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column (5 Cols): Blueprint Targets */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-4 lg:border-l lg:border-slate-200/70 dark:lg:border-white/10 lg:pl-6 pt-4 lg:pt-0">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                    Target Length (Median)
                  </span>
                  <span className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 block">
                    ~{blueprintTargetWords.toLocaleString()}w
                  </span>
                  {report.wordCountBenchmark && (
                    <span
                      className="text-xs text-slate-500 dark:text-slate-400 block font-mono"
                      title="Middle 50% (IQR) competitor word-count range — excludes extreme outliers"
                    >
                      Typical: {report.wordCountBenchmark.q1.toLocaleString()}–{report.wordCountBenchmark.q3.toLocaleString()}w
                    </span>
                  )}
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                    SERP PAA Questions
                  </span>
                  <span className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 block">
                    {peopleAlsoAsk.length > 0 ? `${peopleAlsoAsk.length} captured` : 'From headings'}
                  </span>
                </div>
                {report.authorityComparison && (
                  <>
                    <div
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-1"
                      title="Median Open PageRank (0–10 domain strength scale)"
                    >
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                        Median Authority
                      </span>
                      <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100 block">
                        {report.authorityComparison.competitorMedianPageRank}/10
                      </span>
                    </div>
                    {typeof report.authorityComparison.competitorMedianReferringDomains === 'number' && (
                      <div
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-1"
                        title="Median authority-weighted linking domains"
                      >
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                          Median Linking Sites
                        </span>
                        <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100 block">
                          {report.authorityComparison.competitorMedianReferringDomains.toLocaleString()}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
              {report.authorityComparison?.risingCompetitors?.[0] && (
                <div
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-700 dark:text-emerald-400 self-start"
                  title="Competitor gaining authority over the last 6 months"
                >
                  <TrendingUp className="size-3.5 shrink-0" />
                  <span>
                    Rising: {report.authorityComparison.risingCompetitors[0].domain} (+
                    {report.authorityComparison.risingCompetitors[0].momentum6m} in 6m)
                  </span>
                </div>
              )}

              {onEditUrls && (
                <button
                  type="button"
                  onClick={onEditUrls}
                  className="text-xs sm:text-[13px] font-medium text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 inline-flex items-center gap-1.5 transition-colors self-start cursor-pointer group"
                >
                  <span>Have your own URL? Add it to compare</span>
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
            </div>
          </div>
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-stretch">
          
          {/* Left Column (7 Cols): Benchmark Arena (Target Page vs Competitors) */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-5 min-w-0">
            {/* Target Page Details */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 px-2.5 py-0.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 shrink-0">
                  Your Page
                </span>
                {targetAudit?.wordCount ? (
                  <span className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                    &bull; {targetAudit.wordCount.toLocaleString()} words
                  </span>
                ) : !targetAudit ? (
                  <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                    &bull; Could not crawl your page (showing competitor benchmarks)
                  </span>
                ) : null}
              </div>

              <div className="flex items-center gap-2 text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                <a
                  href={effectiveTargetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors flex items-center gap-1.5 max-w-full group"
                  title={effectiveTargetUrl}
                >
                  <span className="truncate">{effectiveTargetUrl}</span>
                  <ExternalLink className="size-3.5 shrink-0 text-slate-400 group-hover:text-emerald-500 transition-colors" />
                </a>
              </div>

              {targetAudit?.meta?.title && (
                <p className="text-[13px] text-slate-600 dark:text-slate-400 truncate max-w-xl" title={targetAudit.meta.title}>
                  {targetAudit.meta.title}
                </p>
              )}
            </div>

            {/* Competitor Domain Row without heavy line clutter */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
                Compared with {competitorCount} competitor{competitorCount > 1 ? 's' : ''}:
              </span>

              <div className="flex flex-wrap items-center gap-2">
                {competitorUrls.length > 0 ? (
                  competitorUrls.map((cUrl, cIdx) => {
                    let host = '';
                    try {
                      host = new URL(cUrl).hostname.replace(/^www\./, '');
                    } catch {
                      host = cUrl;
                    }
                    const compAudit = validResults.find((r) => urlsMatch(r.url, cUrl));
                    return (
                      <a
                        key={cIdx}
                        href={cUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] hover:bg-slate-100 dark:hover:bg-white/[0.07] border border-slate-200/80 dark:border-white/[0.08] text-slate-700 dark:text-slate-200 font-mono text-xs flex items-center gap-2 transition-colors group max-w-[290px]"
                        title={cUrl}
                      >
                        <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                        {cUrl === bestCompetitor?.url && competitorUrls.length > 1 && (
                          <span title="Top Benchmark Competitor" className="inline-flex items-center">
                            <Trophy className="size-3.5 text-amber-500 shrink-0" />
                          </span>
                        )}
                        <span className="truncate font-medium">{host}</span>
                        {compAudit?.wordCount ? (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            ({compAudit.wordCount.toLocaleString()}w)
                          </span>
                        ) : null}
                        {compAudit?.domainAuthority ? (
                          <span
                            className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold"
                            title={`Open PageRank: ${compAudit.domainAuthority.pageRank}/10${
                              typeof compAudit.domainAuthority.referringDomains === 'number'
                                ? ` • ${compAudit.domainAuthority.referringDomains.toLocaleString()} referring ${
                                    compAudit.domainAuthority.isSubdomainScore ? 'hosts' : 'domains'
                                  }`
                                : ''
                            }${
                              typeof compAudit.domainAuthority.momentum6m === 'number'
                                ? ` • 6m trend: ${compAudit.domainAuthority.momentum6m >= 0 ? '+' : ''}${compAudit.domainAuthority.momentum6m}`
                                : ''
                            }`}
                          >
                            &bull; Auth {compAudit.domainAuthority.pageRank}
                          </span>
                        ) : null}
                        {compAudit?.technicalAudit?.ttfbMs ? (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            &bull; {(compAudit.technicalAudit.ttfbMs / 1000).toFixed(1)}s
                          </span>
                        ) : null}
                        <ExternalLink className="size-3 text-slate-400 group-hover:text-emerald-500 shrink-0 transition-colors" />
                      </a>
                    );
                  })
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">Single-page check (no competitors added)</span>
                )}
              </div>
            </div>
          </div>

          {/* Right Column (5 Cols): Clean Executive Parity Scorecard */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-4 lg:border-l lg:border-slate-200/70 dark:lg:border-white/10 lg:pl-6 pt-4 lg:pt-0">
            
            {/* Score & Gauge Row */}
            {(() => {
              const score = Math.min(100, Math.max(0, Math.round(report.alignmentScore ?? 0)));
              const circumference = 2 * Math.PI * 23; // ~144.513
              const dashOffset = circumference - (circumference * score) / 100;
              return (
                <div className="flex items-center gap-4">
                  <div className="relative size-16 shrink-0">
                    <svg viewBox="0 0 56 56" className="size-full -rotate-90 block">
                      <circle
                        cx="28"
                        cy="28"
                        r="23"
                        stroke="currentColor"
                        strokeWidth="3.5"
                        className="text-slate-200 dark:text-slate-800"
                        fill="transparent"
                      />
                      <circle
                        cx="28"
                        cy="28"
                        r="23"
                        stroke="currentColor"
                        strokeWidth="3.5"
                        className={
                          score >= 80
                            ? 'text-emerald-500'
                            : score >= 60
                            ? 'text-amber-500'
                            : 'text-rose-500'
                        }
                        strokeDasharray={circumference}
                        strokeDashoffset={dashOffset}
                        strokeLinecap="round"
                        fill="transparent"
                      />
                    </svg>
                    <span
                      className={`absolute inset-0 flex items-center justify-center leading-none font-mono font-bold text-base tabular-nums ${
                        score >= 80
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : score >= 60
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {score}%
                    </span>
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      SERP Match Score
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`inline-block size-2 rounded-full ${
                          score >= 80
                            ? 'bg-emerald-500'
                            : score >= 60
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                      />
                      <span>
                        {score >= 80
                          ? 'Strong Match'
                          : score >= 60
                          ? 'Room to Improve'
                          : 'Needs Work'}
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                        &bull; {report.opportunityCount ?? 0} things to fix
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Verdict Takeaway */}
            <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2" title={report.verdictHeadline}>
              {report.verdictHeadline || 'Your page has been compared against top-ranking competitors.'}
            </p>

            {/* Tier 1 Authority & Word-Count Benchmark Stat Tiles */}
            {(report.authorityComparison || report.wordCountBenchmark) && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {report.wordCountBenchmark && (
                    <div
                      className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-0.5"
                      title="Middle 50% (IQR) competitor word-count range — excludes extreme outliers"
                    >
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">
                        SERP Median Length
                      </span>
                      <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100">
                        {report.wordCountBenchmark.median.toLocaleString()}w{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          (Typical {report.wordCountBenchmark.q1.toLocaleString()}–{report.wordCountBenchmark.q3.toLocaleString()}w)
                        </span>
                      </div>
                    </div>
                  )}
                  {report.authorityComparison && (
                    <div
                      className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-0.5"
                      title="Open PageRank (0–10 domain strength scale) and authority-weighted linking domains"
                    >
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">
                        Authority &amp; Links
                      </span>
                      <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100">
                        {report.authorityComparison.targetPageRank ?? '—'} vs {report.authorityComparison.competitorMedianPageRank}/10
                        {typeof report.authorityComparison.competitorMedianReferringDomains === 'number' && (
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            {' '}
                            &bull;{' '}
                            {typeof report.authorityComparison.targetReferringDomains === 'number'
                              ? `${report.authorityComparison.targetReferringDomains.toLocaleString()} vs `
                              : ''}
                            {report.authorityComparison.competitorMedianReferringDomains.toLocaleString()} sites
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {report.authorityComparison?.risingCompetitors?.[0] && (
                  <div
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-xs font-mono text-emerald-700 dark:text-emerald-400"
                    title="Competitor gaining authority over the last 6 months"
                  >
                    <TrendingUp className="size-3.5 shrink-0" />
                    <span>
                      Rising: {report.authorityComparison.risingCompetitors[0].domain} (+
                      {report.authorityComparison.risingCompetitors[0].momentum6m} in 6m)
                    </span>
                  </div>
                )}

                {report.authorityComparison?.hasSignificantAuthorityGap && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 leading-snug">
                    Lower authority than SERP rivals — prioritize People Also Ask &amp; deeper subtopics.
                  </p>
                )}
              </div>
            )}

            {/* Interactive Jump to Roadmap */}
            <button
              type="button"
              onClick={handleGoToActionPlan}
              className="text-xs sm:text-[13px] font-semibold text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 inline-flex items-center gap-1.5 transition-colors self-start cursor-pointer group"
            >
              <span>See What to Fix First</span>
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>

          </div>

        </div>
        )}

      </div>

      {/* Topic / Category Mismatch Guard Banner */}
      {report.topicCompatibility && !report.topicCompatibility.isAligned && (
        <div
          role="status"
          className="rounded-xl p-3.5 bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-slate-800 dark:text-slate-100"
        >
          <AlertTriangle className="size-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-amber-800 dark:text-amber-300">
              Topic or Category Mismatch Detected
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {report.topicCompatibility.warningMessage}
            </p>
          </div>
        </div>
      )}

      {/* 2. STICKY SEGMENTED WORKSPACE NAVIGATION DOCK */}
      <div
        id="workspace-tabs-bar"
        role="tablist"
        aria-label="Competitor audit workspace sections"
        onKeyDown={handleTabsKeyDown}
        className="sticky top-[var(--navbar-height,4rem)] z-30 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 backdrop-blur-xl flex items-center gap-1.5 overflow-x-auto scrollbar-none shadow-xs"
      >
        {/* Tab 1: Overview (hidden in Blueprint mode where Content Blueprint & Draft leads) */}
        {!isBlueprint && (
        <Tooltip content="Summary & What to Fix" side="bottom">
          <button
            id="tab-overview"
            role="tab"
            aria-selected={activeTab === 'overview'}
            aria-controls="panel-overview"
            tabIndex={activeTab === 'overview' ? 0 : -1}
            type="button"
            onClick={() => handleTabSwitch('overview')}
            className={`px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              activeTab === 'overview'
                ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-2xs font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/5 font-medium border border-transparent'
            }`}
          >
            <Activity className="size-3.5" />
            <span>Overview</span>
          </button>
        </Tooltip>
        )}

        {/* Blueprint Tab first in Blueprint Mode */}
        {isBlueprint && (
          <Tooltip content="Starter Draft, Headings & People Also Ask" side="bottom">
            <button
              id="tab-brief"
              role="tab"
              aria-selected={activeTab === 'brief'}
              aria-controls="panel-brief"
              tabIndex={activeTab === 'brief' ? 0 : -1}
              type="button"
              onClick={() => handleTabSwitch('brief')}
              className={`px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                activeTab === 'brief'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-2xs font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/5 font-medium border border-transparent'
              }`}
            >
              <FileText className="size-3.5" />
              <span>Blueprint &amp; Draft</span>
            </button>
          </Tooltip>
        )}

        {/* Tab 2: Keywords */}
        {validResults.length >= 2 && (
          <Tooltip content="Keywords competitors use that you don't" side="bottom">
            <button
              id="tab-keywords"
              role="tab"
              aria-selected={activeTab === 'keywords'}
              aria-controls="panel-keywords"
              tabIndex={activeTab === 'keywords' ? 0 : -1}
              type="button"
              onClick={() => handleTabSwitch('keywords')}
              className={`px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                activeTab === 'keywords'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-2xs font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/5 font-medium border border-transparent'
              }`}
            >
              <Target className="size-3.5" />
              <span>Keywords</span>
            </button>
          </Tooltip>
        )}

        {/* Tab 3: Comparison Matrix */}
        {validResults.length >= 2 && (
          <Tooltip content={`Compare all ${validResults.length} pages side by side`} side="bottom">
            <button
              id="tab-matrix"
              role="tab"
              aria-selected={activeTab === 'matrix'}
              aria-controls="panel-matrix"
              tabIndex={activeTab === 'matrix' ? 0 : -1}
              type="button"
              onClick={() => handleTabSwitch('matrix')}
              className={`px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                activeTab === 'matrix'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-2xs font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/5 font-medium border border-transparent'
              }`}
            >
              <Layers className="size-3.5" />
              <span>Compare</span>
              <span className="text-[10px] font-mono opacity-70">({validResults.length})</span>
            </button>
          </Tooltip>
        )}

        {/* Tab 4: Single URL Inspector */}
        <Tooltip content="Inspect headings, links, and tags for any page" side="bottom">
          <button
            id="tab-inspector"
            role="tab"
            aria-selected={activeTab === 'inspector'}
            aria-controls="panel-inspector"
            tabIndex={activeTab === 'inspector' ? 0 : -1}
            type="button"
            onClick={() => handleTabSwitch('inspector')}
            className={`px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              activeTab === 'inspector'
                ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-2xs font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/5 font-medium border border-transparent'
            }`}
          >
            <Search className="size-3.5" />
            <span>Page Details</span>
          </button>
        </Tooltip>

        {/* Tab 5: Content Brief (Compare Mode) */}
        {!isBlueprint && (
        <Tooltip content="Ready-to-write article outline" side="bottom">
          <button
            id="tab-brief"
            role="tab"
            aria-selected={activeTab === 'brief'}
            aria-controls="panel-brief"
            tabIndex={activeTab === 'brief' ? 0 : -1}
            type="button"
            onClick={() => handleTabSwitch('brief')}
            className={`px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5 transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              activeTab === 'brief'
                ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-2xs font-semibold border border-slate-200/50 dark:border-white/[0.06]'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/50 dark:hover:bg-white/5 font-medium border border-transparent'
            }`}
          >
            <FileText className="size-3.5" />
            <span>Content Outline</span>
          </button>
        </Tooltip>
        )}
      </div>

      {/* 3. TAB WORKSPACE CONTENTS */}
      <div className="space-y-8">
        
        {/* ========================================== */}
        {/* TAB 1: OVERVIEW & ROADMAP                  */}
        {/* ========================================== */}
        {activeTab === 'overview' && (
          <div
            id="panel-overview"
            role="tabpanel"
            aria-labelledby="tab-overview"
            tabIndex={0}
            className="space-y-8 animate-in fade-in duration-200 outline-none"
          >
            {/* Quick Side-by-Side Diff Strip */}
            {targetAudit && (
              <QuickComparisonStrip
                targetAudit={targetAudit}
                competitorAudit={bestCompetitor}
                onOpenMatrix={validResults.length >= 2 ? () => handleTabSwitch('matrix') : undefined}
              />
            )}

            {/* Executive Verdict Header Card */}
            <div id="decision-hero-section">
              <SerpHeroHeader
                report={report}
                results={validResults}
                onScrollToActionPlan={handleGoToActionPlan}
              />
            </div>

            {/* Winning SERP Consensus Blueprint */}
            {report.serpConsensusPatterns && report.serpConsensusPatterns.length > 0 && (
              <div id="consensus-blueprint-section">
                <SerpConsensusBlueprint patterns={report.serpConsensusPatterns} />
              </div>
            )}

            {/* Live Google People Also Ask Questions */}
            {peopleAlsoAsk.length > 0 && (
              <div className="rounded-2xl p-6 sm:p-7 bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/[0.06]">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="size-4 text-emerald-500 shrink-0" />
                    <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      Google People Also Ask Questions
                    </h4>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {peopleAlsoAsk.length} live questions
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {peopleAlsoAsk.map((paa, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-1.5"
                    >
                      <p className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                        {paa.question}
                      </p>
                      {paa.snippet && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                          {paa.snippet}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Impact x Effort Action Roadmap */}
            {report.evidenceActions && report.evidenceActions.length > 0 && (
              <div id="action-plan-section">
                <ActionMatrixRoadmap
                  actions={report.evidenceActions}
                  targetUrl={effectiveTargetUrl}
                  targetTitle={targetAudit?.meta?.title}
                  targetKeyword={targetKeyword}
                  competitorUrls={competitorUrls}
                />
              </div>
            )}

            {/* CHAPTER 03: FOUNDATIONS & COMPETITIVE SAFEGUARDS (2-COLUMN BALANCED DECK) */}
            {(report.technicalHygiene || (report.dontTouchStrengths && report.dontTouchStrengths.length > 0)) && (
              <div id="foundations-safeguards-section" className="space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Page Health &amp; Strengths
                  </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
                  {report.technicalHygiene && (
                    <div id="technical-hygiene-section" className="flex flex-col">
                      <TechnicalHygieneCard technicalHygiene={report.technicalHygiene} />
                    </div>
                  )}
                  {report.dontTouchStrengths && report.dontTouchStrengths.length > 0 && (
                    <div id="strengths-section" className="flex flex-col">
                      <DontTouchStrengthsCard strengths={report.dontTouchStrengths} />
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Next Phase Quick Navigation Bridge */}
            {validResults.length >= 2 && (
              <div className="p-6 sm:p-7 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 block">
                    Next Step
                  </span>
                  <h4 className="text-base font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                    See which keywords your competitors use that you&apos;re missing
                  </h4>
                  <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl font-normal">
                    Find common topics and phrases across top-ranking pages so you can add them naturally to your content.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleTabSwitch('keywords')}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer active:scale-98 transition-all"
                >
                  <span>View Missing Keywords</span>
                  <ArrowRight className="size-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 2: KEYWORD & TOPIC GAPS               */}
        {/* ========================================== */}
        {activeTab === 'keywords' && validResults.length >= 2 && (
          <div
            id="panel-keywords"
            role="tabpanel"
            aria-labelledby="tab-keywords"
            tabIndex={0}
            className="space-y-4 animate-in fade-in duration-200 outline-none"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-white/[0.08]">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>Missing Keywords &amp; Topics</span>
                <SEOExplanationTooltip text="Words and phrases your competitors rank with that are missing from your page." />
              </h3>
            </div>
            <KeywordGapMatrix
              results={validResults}
              targetUrl={effectiveTargetUrl}
              targetKeyword={targetKeyword}
              auditMode={auditMode}
            />
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 3: MULTI-URL BENCHMARK MATRIX          */}
        {/* ========================================== */}
        {activeTab === 'matrix' && validResults.length >= 2 && (
          <div
            id="panel-matrix"
            role="tabpanel"
            aria-labelledby="tab-matrix"
            tabIndex={0}
            className="space-y-4 animate-in fade-in duration-200 outline-none"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-white/[0.08]">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>Side-by-Side Page Comparison</span>
                <SEOExplanationTooltip text="Compare word count, speed, authority, headings, and links across every page in one table." />
              </h3>
            </div>
            <ComparisonMatrix
              results={validResults}
              targetUrl={effectiveTargetUrl}
              targetKeyword={targetKeyword}
              auditMode={auditMode}
            />
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 4: INTERACTIVE SINGLE URL INSPECTOR    */}
        {/* ========================================== */}
        {activeTab === 'inspector' && (
          <div
            id="panel-inspector"
            role="tabpanel"
            aria-labelledby="tab-inspector"
            tabIndex={0}
            className="space-y-5 animate-in fade-in duration-200 outline-none"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-slate-200/80 dark:border-white/[0.08]">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>Page Details</span>
                <SEOExplanationTooltip text="Pick any page below to inspect its headings, Google preview, links, and meta tags." />
              </h3>

              <span className="text-xs text-slate-700 dark:text-slate-300 font-medium px-3 py-1 rounded-xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 self-start sm:self-auto shrink-0">
                {validResults.length} of {results.length} pages loaded
              </span>
            </div>

            {/* Interactive URL Switcher Dock */}
            <div className="p-2 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/95 shadow-xs">
              <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-0.5">
                {results.map((audit, idx) => {
                  const isTarget = !isBlueprint && Boolean(targetAudit && urlsMatch(audit.url, targetAudit.url));
                  const isSelected = activeUrlIndex === idx;
                  const isFailed = audit.status === 'error';
                  let host = '';
                  try {
                    const parsed = new URL(audit.url);
                    host = parsed.hostname.replace(/^www\./, '') + (parsed.pathname !== '/' ? parsed.pathname.slice(0, 16) + '...' : '');
                  } catch {
                    host = audit.url.slice(0, 24);
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setActiveUrlIndex(idx)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors shrink-0 cursor-pointer ${
                        isSelected
                          ? isFailed
                            ? 'bg-rose-600 text-white shadow-xs font-bold'
                            : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs font-bold'
                          : isFailed
                          ? 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 border border-rose-200 dark:border-rose-900/50'
                          : 'text-slate-700 dark:text-slate-300 hover:text-slate-800 dark:hover:text-slate-100 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/10'
                      }`}
                    >
                      {isFailed ? (
                        <>
                          <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                          <span className="font-mono text-xs font-bold mr-0.5">
                            Offline:
                          </span>
                          <span className="truncate max-w-[180px] font-medium">{host}</span>
                        </>
                      ) : isTarget ? (
                        <>
                          <span className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-emerald-400 dark:bg-emerald-600' : 'bg-emerald-500'}`} />
                          <span className={`font-mono text-xs font-bold mr-0.5 ${isSelected ? 'text-emerald-300 dark:text-emerald-700' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            You:
                          </span>
                          <span className="truncate max-w-[180px] font-bold">{host}</span>
                        </>
                      ) : (
                        <>
                          <span className={`w-2 h-2 rounded-full shrink-0 ${isSelected ? 'bg-slate-400 dark:bg-slate-600' : 'bg-slate-400'}`} />
                          <span className={`font-mono text-xs font-bold mr-0.5 ${isSelected ? 'text-slate-300 dark:text-slate-600' : 'text-slate-500 dark:text-slate-400'}`}>
                            #{isBlueprint || !targetAudit ? idx + 1 : idx}:
                          </span>
                          <span className="truncate max-w-[180px] font-medium">{host}</span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Single Page Audit Card */}
            {results[activeUrlIndex] && (
              <div className="animate-in fade-in duration-200">
                <SingleAuditCard audit={results[activeUrlIndex]} targetKeyword={targetKeyword} />
              </div>
            )}
          </div>
        )}

        {/* ========================================== */}
        {/* TAB 5: STRATEGIC CONTENT BRIEF             */}
        {/* ========================================== */}
        {activeTab === 'brief' && (
          <div
            id="panel-brief"
            role="tabpanel"
            aria-labelledby="tab-brief"
            tabIndex={0}
            className="space-y-4 animate-in fade-in duration-200 outline-none"
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-white/[0.08]">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <span>{isBlueprint ? 'Content Blueprint & Starter Draft' : 'Content Outline'}</span>
                <SEOExplanationTooltip
                  text={
                    isBlueprint
                      ? 'A ready-to-edit starter draft, heading structure, and keyword checklist built from top-ranking competitors.'
                      : 'A ready-to-use heading structure and word-count guide based on what ranks best.'
                  }
                />
              </h3>
            </div>
            <ContentBriefGenerator
              results={validResults}
              targetUrl={effectiveTargetUrl}
              targetKeyword={targetKeyword}
              auditMode={auditMode}
              peopleAlsoAsk={peopleAlsoAsk}
            />
          </div>
        )}

      </div>

      {/* Branded White-Label PDF Export Modal */}
      {isPdfModalOpen && (targetAudit || validResults[0]) && (
        <WhiteLabelPdfModal
          isOpen={isPdfModalOpen}
          onClose={() => setIsPdfModalOpen(false)}
          audit={targetAudit || validResults[0]}
          targetKeyword={targetKeyword}
        />
      )}

      {/* Before vs After Audit Progress Tracker Modal */}
      {isDiffModalOpen && targetAudit && (
        <AuditDiffModal
          isOpen={isDiffModalOpen}
          onClose={() => setIsDiffModalOpen(false)}
          currentAudit={targetAudit}
          targetKeyword={targetKeyword}
        />
      )}

      {/* Competitor Internal Linking Topology Modal */}
      {isTopologyModalOpen && (
        <InternalLinkTopologyModal
          isOpen={isTopologyModalOpen}
          onClose={() => setIsTopologyModalOpen(false)}
          initialUrl={effectiveTargetUrl}
          initialKeyword={targetKeyword}
          links={targetAudit?.linkAudit?.links || validResults[0]?.linkAudit?.links || []}
          wordCount={targetAudit?.wordCount || validResults[0]?.wordCount || 1000}
          competitorAudits={validResults}
          pageTitle={targetAudit?.meta?.title || validResults[0]?.meta?.title || ''}
          headings={(targetAudit?.headings || validResults[0]?.headings || []).map((h) => ({ level: h.level, text: h.text }))}
        />
      )}

      {/* Share Audit Modal */}
      {isShareModalOpen && (
        <ShareAuditModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          targetUrl={effectiveTargetUrl || validResults[0]?.url || ''}
          alignmentScore={report.alignmentScore}
          targetKeyword={targetKeyword}
          verdictHeadline={report.verdictHeadline}
        />
      )}

      {/* Cloud Workspace Auth Modal */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        featureTitle="Cloud Audit Saving"
      />

    </div>
  );
};
