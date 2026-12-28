'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { InternalLinkTopologyModal } from '@/components/InternalLinkTopologyModal';
import { ProUpgradeModal } from '@/components/ProUpgradeModal';
import { CompactToolDock } from '@/components/CompactToolDock';
import { ToolGuideDivider } from '@/components/ToolGuideDivider';
import { triggerToolExecutionFeedback } from '@/lib/feedback-trigger';
import {
  Network,
  Link2,
  ExternalLink,
  Search,
  Filter,
  Check,
  Copy,
  Sparkles,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Download,
  Key,
  Layers,
  BarChart2,
  ShieldCheck,
  Zap,
  HelpCircle,
  Plus,
  TrendingUp,
  Maximize2,
  ChevronDown,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { LinkItem, SinglePageAudit } from '@/types/seo';
import {
  analyzeLinkTopology,
  DetailedAnchorCategory,
  InternalTargetHub,
  LinkTopologyAnalysisResult,
} from '@/lib/link-topology-engine';
import type { BoundedSiteCrawlReport } from '@/lib/site-crawler';

const SAMPLE_INITIAL_URL = 'https://example.com/blog/technical-seo-guide';

const SAMPLE_LINKS: LinkItem[] = [
  { href: 'https://example.com/features/site-audit', text: 'technical seo audit tool', isExternal: false, isNofollow: false, anchorCategory: 'Keyword-Rich', isAffiliate: false },
  { href: 'https://example.com/features/site-audit', text: 'automated site audit', isExternal: false, isNofollow: false, anchorCategory: 'Keyword-Rich', isAffiliate: false },
  { href: 'https://example.com/features/site-audit', text: 'click here', isExternal: false, isNofollow: false, anchorCategory: 'Generic', isAffiliate: false },
  { href: 'https://example.com/blog/core-web-vitals', text: 'core web vitals optimization guide', isExternal: false, isNofollow: false, anchorCategory: 'Keyword-Rich', isAffiliate: false },
  { href: 'https://example.com/blog/core-web-vitals', text: 'LCP benchmarks', isExternal: false, isNofollow: false, anchorCategory: 'Keyword-Rich', isAffiliate: false },
  { href: 'https://example.com/tools/schema-validator', text: 'schema markup generator', isExternal: false, isNofollow: false, anchorCategory: 'Keyword-Rich', isAffiliate: false },
  { href: 'https://example.com/tools/schema-validator', text: 'JSON-LD structured data', isExternal: false, isNofollow: false, anchorCategory: 'Keyword-Rich', isAffiliate: false },
  { href: 'https://example.com/pricing', text: 'AnalyzeSERP pricing', isExternal: false, isNofollow: false, anchorCategory: 'Branded', isAffiliate: false },
  { href: 'https://example.com/pricing', text: 'view our beta plans', isExternal: false, isNofollow: false, anchorCategory: 'Generic', isAffiliate: false },
  { href: 'https://example.com/blog/internal-linking', text: 'internal link architecture', isExternal: false, isNofollow: false, anchorCategory: 'Keyword-Rich', isAffiliate: false },
  { href: 'https://example.com/blog/internal-linking', text: 'https://example.com/blog/internal-linking', isExternal: false, isNofollow: false, anchorCategory: 'Generic', isAffiliate: false },
  { href: 'https://example.com/about', text: 'AnalyzeSERP', isExternal: false, isNofollow: false, anchorCategory: 'Branded', isAffiliate: false },
  { href: 'https://developers.google.com/search', text: 'Google Search Central Documentation', isExternal: true, isNofollow: false, anchorCategory: 'Branded', isAffiliate: false },
  { href: 'https://w3.org', text: 'W3C Web Standards', isExternal: true, isNofollow: true, anchorCategory: 'Branded', isAffiliate: false },
];

const FAQS = [
  {
    q: 'What is Internal Linking Topology in SEO?',
    a: 'Internal Linking Topology is the structural graph of how pages on a website link to one another. Search engine crawlers (like Googlebot) use this topology to discover new content, determine topical clusters (Hub-and-Spoke model), and distribute PageRank authority to high-converting money pages.',
  },
  {
    q: 'What are the 5 anchor text categories and why do they matter?',
    a: 'We categorize anchors into Exact Match (target keyword), Partial/Semantic Match (keyword variations), Branded (company name), Generic (e.g. "click here", "read more"), and Naked URL. Google algorithms evaluate anchor diversity to spot artificial manipulation. If exact match anchors exceed 35%, pages risk search quality penalties.',
  },
  {
    q: 'What is a Destination Hub in internal link architecture?',
    a: 'A Destination Hub (or Pillar Page) is an important target URL on your domain that receives multiple contextual internal links from supporting subtopic articles (spokes). Concentrating internal links on key hubs signals to Google that the page is an authoritative cornerstone resource.',
  },
  {
    q: 'How does internal link density affect organic rankings?',
    a: 'A healthy internal link density is typically 3 to 8 internal links per 1,000 words. Too few internal links can starve key pages of discovery and internal PageRank flow, while too many links (> 25 per 1,000 words) dilutes the link equity passed to each target page. (Note: this tool inspects all links present on a single scanned page rather than running a full-site crawler.)',
  },
];

export default function InternalLinkMapperPage() {
  const [urlInput, setUrlInput] = useState('');
  const [targetUrl, setTargetUrl] = useState(SAMPLE_INITIAL_URL);
  const [activeLinks, setActiveLinks] = useState<LinkItem[]>(SAMPLE_LINKS);
  const [activeWordCount, setActiveWordCount] = useState<number>(1400);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLiveScan, setIsLiveScan] = useState(false);

  const [keyword, setKeyword] = useState('technical seo audit');
  const [activeMainTab, setActiveMainTab] = useState<'hubs' | 'all-links' | 'crawl'>('hubs');
  const [crawlReport, setCrawlReport] = useState<BoundedSiteCrawlReport | null>(null);
  const [isCrawling, setIsCrawling] = useState(false);
  const [crawlError, setCrawlError] = useState<string | null>(null);
  const [anchorFilter, setAnchorFilter] = useState<'all' | DetailedAnchorCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const handleMapUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;

    let normalized = urlInput.trim();
    if (!/^https?:\/\//i.test(normalized)) {
      normalized = `https://${normalized}`;
      setUrlInput(normalized);
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/technical-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: normalized, keyword: keyword.trim() || undefined }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to map internal links for this URL.');
      }

      const result = data.result;
      if (result && result.status === 'success' && result.linkAudit) {
        setTargetUrl(result.url || normalized);
        setActiveLinks(result.linkAudit.links || []);
        setActiveWordCount(result.wordCount || 1000);
        setIsLiveScan(true);
        triggerToolExecutionFeedback();
      } else {
        throw new Error(result?.errorMessage || data.error || 'Unable to extract internal links from this page.');
      }
    } catch (err: any) {
      setError(err.message || 'An error occurred while mapping links.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRunSiteCrawl = async () => {
    const seed = urlInput.trim() || targetUrl;
    if (!seed) return;
    setIsCrawling(true);
    setCrawlError(null);
    setActiveMainTab('crawl');
    try {
      const res = await fetch('/api/crawl', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: seed, maxPages: 20 }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Site crawl failed.');
      }
      setCrawlReport(json.report || null);
    } catch (err: any) {
      setCrawlError(err.message || 'Failed to run multi-page site crawl.');
    } finally {
      setIsCrawling(false);
    }
  };

  const handleResetSample = () => {
    setUrlInput('');
    setTargetUrl(SAMPLE_INITIAL_URL);
    setActiveLinks(SAMPLE_LINKS);
    setActiveWordCount(1400);
    setIsLiveScan(false);
    setError(null);
  };

  // Compute topology
  const topology: LinkTopologyAnalysisResult = useMemo(() => {
    return analyzeLinkTopology(activeLinks, targetUrl, activeWordCount, keyword);
  }, [activeLinks, targetUrl, activeWordCount, keyword]);

  const filteredLinks = useMemo(() => {
    return topology.detailedLinks.filter((l) => {
      const matchesFilter =
        anchorFilter === 'all' || l.detailedAnchorCategory === anchorFilter;
      const matchesSearch =
        !searchQuery.trim() ||
        l.text.toLowerCase().includes(searchQuery.toLowerCase().trim()) ||
        l.href.toLowerCase().includes(searchQuery.toLowerCase().trim());
      return matchesFilter && matchesSearch;
    });
  }, [topology.detailedLinks, anchorFilter, searchQuery]);

  // SVG circular gauge
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (topology.healthScore.score / 100) * circumference;

  const strokeColor = {
    emerald: '#10b981',
    amber: '#f59e0b',
    rose: '#f43f5e',
  }[topology.healthScore.ratingColor];

  const scoreBadgeColors = {
    emerald: 'text-emerald-500 bg-emerald-500/10 border-emerald-500/30',
    amber: 'text-amber-500 bg-amber-500/10 border-amber-500/30',
    rose: 'text-rose-500 bg-rose-500/10 border-rose-500/30',
  }[topology.healthScore.ratingColor];

  const categoryBadgeClasses: Record<DetailedAnchorCategory, string> = {
    'exact-match': 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/30',
    'partial-match': 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
    'branded': 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30',
    'generic': 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700',
    'naked-url': 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30',
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex flex-col selection:bg-emerald-500/20 selection:text-emerald-800 dark:selection:text-emerald-300">
      <Navbar onOpenProModal={() => setIsProModalOpen(true)} />

      <main className="flex-1 py-10 px-4 sm:px-6 lg:px-8 max-w-7xl 2xl:max-w-[1536px] mx-auto w-full space-y-12">
        {/* Breadcrumbs */}
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Link
            href="/"
            className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
          >
            Home
          </Link>
          <span>/</span>
          <span>Tools</span>
          <span>/</span>
          <span className="text-slate-900 dark:text-slate-100 font-medium">
            Internal Link Topology Mapper
          </span>
        </div>

        {/* Hero Section */}
        <section className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            <Network className="w-3.5 h-3.5" />
            <span>PageRank Flow &amp; Topic Cluster Intelligence &bull; 100% Free</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-slate-800 dark:text-slate-100 tracking-tight text-balance">
            Free Internal Link Checker &amp; Anchor Text Mapper
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
            Scan any live webpage URL to map internal link hubs, check anchor text diversity, detect over-optimization risks, and improve PageRank flow.
          </p>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-sm shadow-emerald-500/20 transition-all hover:-translate-y-0.5 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Launch Full-Screen Topology Studio</span>
            </button>
            <Link
              href="/audit"
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors"
            >
              <span>Run Live Competitor Audit</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>

        {/* Embedded Interactive Workbench */}
        <section className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-950 shadow-xl overflow-hidden">
          {/* Live URL Scan Bar */}
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-slate-900/80 space-y-2.5">
            <form onSubmit={handleMapUrl} className="flex flex-col sm:flex-row items-center gap-2.5">
              <div className="relative flex-1 w-full">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="Enter any webpage URL to map live internal links (e.g. https://yourdomain.com/blog-post)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-mono focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="submit"
                  disabled={isLoading || !urlInput.trim()}
                  className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isLoading ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Mapping...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-3.5 h-3.5" />
                      <span>Map Live URL</span>
                    </>
                  )}
                </button>
                {isLiveScan && (
                  <button
                    type="button"
                    onClick={handleResetSample}
                    className="px-3 py-2.5 rounded-xl bg-slate-200/70 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-medium cursor-pointer shrink-0"
                  >
                    Sample
                  </button>
                )}
              </div>
            </form>

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Top Workbench Header */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-900/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <Network className="w-3.5 h-3.5" />
              </div>
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                {isLiveScan ? `Live Map: ${targetUrl}` : 'Sample Topology Workbench'}
              </span>
            </div>

            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 px-3 py-1 rounded-lg text-xs">
              <span className="text-slate-500 flex items-center gap-1 font-medium">
                <Key className="w-3 h-3 text-emerald-500" /> Focus Keyword:
              </span>
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none w-36 sm:w-48"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Full Screen</span>
              </button>
            </div>
          </div>

          {/* Workbench Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-slate-900/30 text-xs">
            <div className="p-3.5 sm:px-6 border-r border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Internal Links</div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {topology.internalCount}
                <span className="text-xs text-slate-400 font-normal ml-1">
                  ({Math.round((topology.internalCount / (topology.totalLinks || 1)) * 100)}%)
                </span>
              </div>
            </div>

            <div className="p-3.5 sm:px-6 border-r border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Destination Hubs</div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {topology.targetHubs.length}
                <span className="text-xs text-slate-400 font-normal ml-1">clusters</span>
              </div>
            </div>

            <div className="p-3.5 sm:px-6 border-r border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Link Density</div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {topology.internalDensityPer1kWords}
                <span className="text-xs text-slate-400 font-normal ml-1">/ 1k words</span>
              </div>
            </div>

            <div className="p-3.5 sm:px-6">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Dofollow Equity</div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                {(() => {
                  const total = topology.detailedLinks.length;
                  if (total === 0) return '0%';
                  const dofollow = topology.detailedLinks.filter((l) => !l.isNofollow).length;
                  return `${Math.round((dofollow / total) * 100)}%`;
                })()}
                <span className="text-xs text-slate-400 font-normal ml-1">pass equity</span>
              </div>
            </div>
          </div>

          {/* Workbench Columns */}
          <div className="flex flex-col lg:flex-row h-[600px]">
            
            {/* Main Tabs Column */}
            <div className="flex-1 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-white/10 min-w-0">
              <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 px-4 sm:px-6 bg-slate-50/50 dark:bg-slate-900/30">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveMainTab('hubs')}
                    className={`py-3 px-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 ${
                      activeMainTab === 'hubs'
                        ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                        : 'border-transparent text-slate-500'
                    }`}
                  >
                    <Network className="w-3.5 h-3.5" />
                    <span>Destination Hubs ({topology.targetHubs.length})</span>
                  </button>

                  <button
                    onClick={() => setActiveMainTab('all-links')}
                    className={`py-3 px-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                      activeMainTab === 'all-links'
                        ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400'
                        : 'border-transparent text-slate-500'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>All Internal Links ({topology.internalCount})</span>
                  </button>

                  <button
                    onClick={() => setActiveMainTab('crawl')}
                    className={`py-3 px-2 text-xs font-semibold border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer ${
                      activeMainTab === 'crawl'
                        ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400'
                        : 'border-transparent text-slate-500'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Site Crawl (Up to 20 Pages)</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleRunSiteCrawl}
                  disabled={isCrawling}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isCrawling ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                  <span>{isCrawling ? 'Crawling Site...' : 'Crawl Site'}</span>
                </button>
              </div>

              {/* Tab 1: Hubs */}
              {activeMainTab === 'hubs' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-500 uppercase">
                        <th className="py-2 px-3">Target Path</th>
                        <th className="py-2 px-3">Links</th>
                        <th className="py-2 px-3">Share</th>
                        <th className="py-2 px-3">Sample Anchors</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {topology.targetHubs.map((hub, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                          <td className="py-2.5 px-3 font-mono text-slate-800 dark:text-slate-200 truncate max-w-xs font-medium">
                            {hub.cleanPath}
                          </td>
                          <td className="py-2.5 px-3 font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                            {hub.linkCount}x
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-500">
                            {hub.pctOfTotalInternal}%
                          </td>
                          <td className="py-2.5 px-3 max-w-xs">
                            <div className="flex flex-wrap gap-1">
                              {hub.uniqueAnchors.slice(0, 2).map((a, i) => (
                                <span key={i} className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-300 truncate max-w-[120px]">
                                  &quot;{a}&quot;
                                </span>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 2: All Links */}
              {activeMainTab === 'all-links' && (
                <div className="flex-1 flex flex-col p-4 min-h-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto text-[10px]">
                      <button
                        onClick={() => setAnchorFilter('all')}
                        className={`px-2 py-0.5 rounded-full cursor-pointer ${anchorFilter === 'all' ? 'bg-slate-800 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}
                      >
                        All ({topology.detailedLinks.length})
                      </button>
                      <button
                        onClick={() => setAnchorFilter('exact-match')}
                        className={`px-2 py-0.5 rounded-full cursor-pointer ${anchorFilter === 'exact-match' ? 'bg-purple-600 text-white' : 'bg-purple-500/10 text-purple-600'}`}
                      >
                        Exact ({topology.anchorBreakdown.exactCount})
                      </button>
                      <button
                        onClick={() => setAnchorFilter('partial-match')}
                        className={`px-2 py-0.5 rounded-full cursor-pointer ${anchorFilter === 'partial-match' ? 'bg-emerald-600 text-white' : 'bg-emerald-500/10 text-emerald-600'}`}
                      >
                        Partial ({topology.anchorBreakdown.partialCount})
                      </button>
                      <button
                        onClick={() => setAnchorFilter('branded')}
                        className={`px-2 py-0.5 rounded-full cursor-pointer ${anchorFilter === 'branded' ? 'bg-blue-600 text-white' : 'bg-blue-500/10 text-blue-600'}`}
                      >
                        Branded ({topology.anchorBreakdown.brandedCount})
                      </button>
                      <button
                        onClick={() => setAnchorFilter('generic')}
                        className={`px-2 py-0.5 rounded-full cursor-pointer ${anchorFilter === 'generic' ? 'bg-slate-600 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}
                      >
                        Generic ({topology.anchorBreakdown.genericCount})
                      </button>
                      <button
                        onClick={() => setAnchorFilter('naked-url')}
                        className={`px-2 py-0.5 rounded-full cursor-pointer font-medium ${anchorFilter === 'naked-url' ? 'bg-amber-500 text-slate-950 font-semibold' : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'}`}
                      >
                        Naked ({topology.anchorBreakdown.nakedCount})
                      </button>
                    </div>
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter anchor or URL..."
                      className="px-2.5 py-1 rounded-lg text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 outline-none focus:border-emerald-500 w-44"
                    />
                  </div>

                  <div className="flex-1 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-500 uppercase">
                          <th className="py-2 px-3">Anchor Text</th>
                          <th className="py-2 px-3">Classification</th>
                          <th className="py-2 px-3">Target Path</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {filteredLinks.map((l, i) => (
                          <tr key={i} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                            <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100 truncate max-w-xs">
                              &quot;{l.text}&quot;
                            </td>
                            <td className="py-2.5 px-3">
                              <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold border ${categoryBadgeClasses[l.detailedAnchorCategory]}`}>
                                {l.detailedAnchorCategory}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 truncate max-w-xs">
                              {l.cleanDestinationPath}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tab 3: Bounded Site Crawl (True Orphan Pages, Duplicates & Crawl Depth) */}
              {activeMainTab === 'crawl' && (
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {crawlError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
                      {crawlError}
                    </div>
                  )}

                  {isCrawling ? (
                    <div className="py-16 text-center space-y-2">
                      <RefreshCw className="w-6 h-6 text-emerald-500 animate-spin mx-auto" />
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Running bounded multi-page BFS crawl &amp; sitemap cross-check...
                      </p>
                    </div>
                  ) : !crawlReport ? (
                    <div className="py-12 text-center space-y-3 max-w-md mx-auto">
                      <Globe className="w-8 h-8 text-emerald-500 mx-auto" />
                      <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        Run a Multi-Page Site Crawl (Up to 20 URLs)
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Follows internal links from the seed URL, parses sitemap.xml, detects true orphan sitemap pages, duplicate titles/H1s, broken 4xx/5xx URLs, and crawl depth.
                      </p>
                      <button
                        type="button"
                        onClick={handleRunSiteCrawl}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                      >
                        Start 20-Page Crawl Now
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4 text-xs">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                          <div className="text-[11px] text-slate-500">Pages Crawled</div>
                          <div className="text-lg font-bold font-mono text-slate-800 dark:text-slate-100">
                            {crawlReport.pagesCrawled}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                          <div className="text-[11px] text-slate-500">Broken (4xx/5xx)</div>
                          <div className={`text-lg font-bold font-mono ${crawlReport.brokenPages.length > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {crawlReport.brokenPages.length}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                          <div className="text-[11px] text-slate-500">Orphan Sitemap URLs</div>
                          <div className={`text-lg font-bold font-mono ${crawlReport.orphanSitemapUrls.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {crawlReport.orphanSitemapUrls.length}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                          <div className="text-[11px] text-slate-500">Duplicate Meta/H1</div>
                          <div className="text-lg font-bold font-mono text-slate-800 dark:text-slate-100">
                            {crawlReport.duplicateTitles.length + crawlReport.duplicateDescriptions.length + crawlReport.duplicateH1s.length}
                          </div>
                        </div>
                      </div>

                      {crawlReport.orphanSitemapUrls.length > 0 && (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
                          <div className="font-semibold text-amber-800 dark:text-amber-300">
                            Sitemap URLs Without Discovered Internal Links ({crawlReport.orphanSitemapUrls.length})
                          </div>
                          <div className="space-y-1 max-h-28 overflow-y-auto font-mono text-[11px]">
                            {crawlReport.orphanSitemapUrls.slice(0, 15).map((u, idx) => (
                              <div key={idx} className="truncate text-slate-700 dark:text-slate-300">
                                {u}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-[11px] font-semibold text-slate-500 uppercase">
                              <th className="py-2 px-3">Crawled URL</th>
                              <th className="py-2 px-3 text-center">Status</th>
                              <th className="py-2 px-3 text-center">Depth</th>
                              <th className="py-2 px-3 text-center">Inlinks</th>
                              <th className="py-2 px-3 text-center">Outlinks</th>
                              <th className="py-2 px-3">Title</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                            {crawlReport.pages.map((p, idx) => (
                              <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                <td className="py-2 px-3 font-mono truncate max-w-[200px]" title={p.url}>
                                  {p.url.replace(/^https?:\/\/[^/]+/, '') || '/'}
                                </td>
                                <td className="py-2 px-3 text-center font-mono">
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${p.statusCode >= 200 && p.statusCode < 300 ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/15 text-rose-700 dark:text-rose-400'}`}>
                                    {p.statusCode || 'ERR'}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-center font-mono">{p.depth}</td>
                                <td className="py-2 px-3 text-center font-mono">{p.inlinksCount}</td>
                                <td className="py-2 px-3 text-center font-mono">{p.outlinksCount}</td>
                                <td className="py-2 px-3 truncate max-w-[220px] text-slate-700 dark:text-slate-300">
                                  {p.title || p.error || <span className="italic text-rose-500">Missing Title</span>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Gauge and Anchor Distribution Column */}
            <div className="w-full lg:w-[380px] xl:w-[420px] flex flex-col bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-4 overflow-y-auto">
              {/* Score card */}
              <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-slate-900/80 flex items-center gap-4">
                <div className="relative flex items-center justify-center shrink-0">
                  <svg className="w-20 h-20 transform -rotate-90">
                    <circle
                      cx="40"
                      cy="40"
                      r={radius}
                      stroke="currentColor"
                      strokeWidth="6"
                      fill="transparent"
                      className="text-slate-200 dark:text-slate-800"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r={radius}
                      stroke={strokeColor}
                      strokeWidth="6"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      fill="transparent"
                      className="transition-all duration-500 ease-out"
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center">
                    <span className="text-xl font-black text-slate-900 dark:text-slate-100 tabular-nums">
                      {topology.healthScore.score}
                    </span>
                    <span className="text-[8px] font-semibold text-slate-400 uppercase -mt-0.5">Health</span>
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold border mb-1 ${scoreBadgeColors}`}>
                    {topology.healthScore.ratingLabel}
                  </span>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {topology.healthScore.isOverOptimized
                      ? 'High exact match risk detected.'
                      : 'Internal links are naturally balanced.'}
                  </p>
                </div>
              </div>

              {/* Stacked bar */}
              <div className="p-4 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-slate-900/80 space-y-2 text-xs">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
                  Anchor Distribution
                </span>

                <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 flex overflow-hidden">
                  <div className="bg-purple-500" style={{ width: `${topology.anchorBreakdown.exactPct}%` }} />
                  <div className="bg-emerald-500" style={{ width: `${topology.anchorBreakdown.partialPct}%` }} />
                  <div className="bg-blue-500" style={{ width: `${topology.anchorBreakdown.brandedPct}%` }} />
                  <div className="bg-slate-400" style={{ width: `${topology.anchorBreakdown.genericPct}%` }} />
                  <div className="bg-amber-500" style={{ width: `${topology.anchorBreakdown.nakedPct}%` }} />
                </div>

                <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-500 pt-1">
                  <div>Exact: {topology.anchorBreakdown.exactPct}%</div>
                  <div>Partial: {topology.anchorBreakdown.partialPct}%</div>
                  <div>Branded: {topology.anchorBreakdown.brandedPct}%</div>
                  <div>Generic: {topology.anchorBreakdown.genericPct}%</div>
                </div>
              </div>

              {/* Dynamic Hub & Descriptive Anchor Suggestions */}
              <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-500/[0.04] space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Anchor Recommendations
                </span>
                {(() => {
                  const genericOrNaked = topology.detailedLinks.filter(
                    (l) => l.detailedAnchorCategory === 'generic' || l.detailedAnchorCategory === 'naked-url'
                  );
                  const descriptiveSamples = topology.targetHubs
                    .flatMap((h) => h.uniqueAnchors)
                    .filter((a) => a.length > 4 && !/^https?:\/\//i.test(a) && !/click here|read more|learn more/i.test(a))
                    .slice(0, 3);
                  return (
                    <>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {genericOrNaked.length > 0
                          ? `Replace ${genericOrNaked.length} generic/naked-URL link(s) on this page with descriptive phrases like:`
                          : 'Strong descriptive anchors detected across your top internal destination hubs:'}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {(descriptiveSamples.length > 0
                          ? descriptiveSamples
                          : [keyword.trim() ? `${keyword.trim()} guide` : 'descriptive topic anchor']
                        ).map((sample, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[10px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-[180px]"
                          >
                            &quot;{sample}&quot;
                          </span>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>
        </section>

        <ToolGuideDivider />

        <div className="max-w-5xl mx-auto w-full space-y-16 rounded-3xl bg-slate-100/60 dark:bg-white/[0.015] border border-slate-200/70 dark:border-white/[0.06] px-5 sm:px-8 py-10">
        {/* 3 Steps Workflow */}
        <section className="space-y-6 pt-4">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              How to Master Internal Linking in 3 Steps
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Architect an authoritative topic cluster that passes equity directly to your money pages.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm space-y-3">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-sm">
                1
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Identify Target Destination Hubs
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Determine which product, feature, or cornerstone pages should receive the majority of your internal link equity.
              </p>
            </div>

            <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm space-y-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-sm">
                2
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Audit Anchor Text Diversity
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Keep Exact Match anchors under 20% to prevent over-optimization flags. Balance with Partial Match descriptive phrases.
              </p>
            </div>

            <div className="p-5 rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 shadow-sm space-y-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-sm">
                3
              </div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Benchmark Against SERP Competitors
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Compare internal link density and target hubs against top-ranking pages to discover missing anchor opportunities.
              </p>
            </div>
          </div>
        </section>

        {/* 4 Pillars Bento Grid */}
        <section className="space-y-6 pt-4">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Why Internal Link Topology Matters
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Internal linking is Google&apos;s #1 on-page mechanism for understanding site hierarchy.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/50 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                <Network className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Hub &amp; Silo Discovery</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Automatically maps which destination URLs receive the most link equity from your content cluster.
              </p>
            </div>

            <div className="p-5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/50 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <Layers className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">5-Tier Anchor Classification</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Segment exact match, partial descriptive, branded, generic, and naked URLs with precision.
              </p>
            </div>

            <div className="p-5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/50 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">Over-Optimization Guard</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Detects unnatural anchor text repetition and flags penalty risks before search engines do.
              </p>
            </div>

            <div className="p-5 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/50 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-500 flex items-center justify-center">
                <Zap className="w-4 h-4" />
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">PageRank Flow Control</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Direct PageRank efficiently to conversion assets instead of wasting crawl budget on thin pages.
              </p>
            </div>
          </div>
        </section>

        {/* FAQs Accordion */}
        <section className="space-y-6 pt-4 max-w-3xl mx-auto">
          <div className="text-center space-y-2">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Everything you need to know about internal link topology and anchor distribution.
            </p>
          </div>

          <div className="space-y-3">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/60 overflow-hidden transition-colors"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-4"
                  >
                    <span>{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform duration-200 shrink-0 ${
                        isOpen ? 'rotate-180 text-indigo-500' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-white/5 pt-3">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <CompactToolDock currentTool="internal-link-mapper" />
        </div>
      </main>

      <Footer />

      {isModalOpen && (
        <InternalLinkTopologyModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          initialUrl={targetUrl}
          initialKeyword={keyword}
          links={activeLinks}
          wordCount={activeWordCount}
        />
      )}

      <ProUpgradeModal
        isOpen={isProModalOpen}
        onClose={() => setIsProModalOpen(false)}
      />
    </div>
  );
}
