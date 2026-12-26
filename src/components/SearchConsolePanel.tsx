'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Search,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  TrendingUp,
  MousePointerClick,
  Eye,
  Unlink,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  FileWarning,
  Copy,
  Check,
  X,
  ListChecks,
  Wrench,
  FileSearch,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  GscCoverageScanReport,
  GscPerformanceReport,
  GscSitemapSummary,
  GscSiteEntry,
  GscUrlInspectionResult,
} from '@/lib/gsc-client';
import type {
  IndexingDiagnosisLiveTelemetry,
  IndexingDiagnosisResult,
} from '@/lib/gemini';
import { broadcastCreditUpdate } from '@/lib/credit-events';

interface GscApiResponse {
  connected: boolean;
  sites: GscSiteEntry[];
  selectedSite?: string;
  performance?: GscPerformanceReport | null;
  sitemaps?: GscSitemapSummary[];
  inspection?: (GscUrlInspectionResult & { error?: string }) | null;
  error?: string;
}

type CoverageFilterTab = 'not_indexed' | 'all' | 'indexed';

interface ActiveAiDiagnosisState {
  url: string;
  coverageState?: string;
  loading: boolean;
  error?: string;
  result?: IndexingDiagnosisResult;
  liveAuditSnapshot?: IndexingDiagnosisLiveTelemetry;
  remainingCredits?: number;
}

export const SearchConsolePanel: React.FC = () => {
  const [data, setData] = useState<GscApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSite, setSelectedSite] = useState<string>('');
  const [inspectInput, setInspectInput] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Index Coverage & Not Indexed Discovery State
  const [coverageReport, setCoverageReport] = useState<GscCoverageScanReport | null>(null);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [coverageError, setCoverageError] = useState<string | null>(null);
  const [coverageFilter, setCoverageFilter] = useState<CoverageFilterTab>('not_indexed');
  const [showCustomBatch, setShowCustomBatch] = useState(false);
  const [customBatchUrls, setCustomBatchUrls] = useState('');
  const coverageCacheRef = useRef<Record<string, GscCoverageScanReport>>({});

  // AI Indexing Diagnosis State
  const [aiDiagnosis, setAiDiagnosis] = useState<ActiveAiDiagnosisState | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const runCoverageScan = useCallback(
    async (
      siteUrl: string,
      options?: {
        customUrls?: string[];
        pagesWithImpressions?: string[];
        force?: boolean;
      }
    ) => {
      if (!siteUrl) return;

      const hasCustom = Boolean(options?.customUrls && options.customUrls.length > 0);
      if (!options?.force && !hasCustom && coverageCacheRef.current[siteUrl]) {
        setCoverageReport(coverageCacheRef.current[siteUrl]);
        return;
      }

      setCoverageLoading(true);
      setCoverageError(null);
      try {
        const res = await fetch('/api/gsc/coverage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            siteUrl,
            customUrls: options?.customUrls,
            pagesWithImpressions: options?.pagesWithImpressions,
            limit: hasCustom ? 15 : 10,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.report) {
          throw new Error(json.error || 'Failed to scan Search Console index coverage.');
        }

        const report: GscCoverageScanReport = json.report;
        if (!hasCustom) {
          coverageCacheRef.current[siteUrl] = report;
        }
        setCoverageReport(report);

        // Default to Not Indexed if any found, otherwise show All Scanned so table isn't hidden
        if (report.notIndexedCount + report.errorCount > 0) {
          setCoverageFilter('not_indexed');
        } else {
          setCoverageFilter('all');
        }
      } catch (err: any) {
        setCoverageError(err?.message || 'Unable to scan index coverage.');
      } finally {
        setCoverageLoading(false);
      }
    },
    []
  );

  const loadGsc = useCallback(
    async (siteOverride?: string, inspectUrl?: string) => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (siteOverride) qs.set('siteUrl', siteOverride);
        if (inspectUrl) qs.set('inspectUrl', inspectUrl);

        const res = await fetch(`/api/gsc/metrics?${qs.toString()}`, {
          credentials: 'include',
        });
        const json: GscApiResponse = await res.json().catch(() => ({ connected: false, sites: [] }));
        if (!res.ok) {
          throw new Error(json.error || 'Failed to load Search Console data.');
        }
        setData(json);
        if (json.selectedSite) {
          setSelectedSite(json.selectedSite);
          if (!inspectUrl) {
            runCoverageScan(json.selectedSite, {
              pagesWithImpressions: json.performance?.pagesWithImpressions,
            });
          }
        }
      } catch (err: any) {
        setError(err.message || 'Unable to load Google Search Console data.');
      } finally {
        setLoading(false);
        setInspecting(false);
      }
    },
    [runCoverageScan]
  );

  useEffect(() => {
    loadGsc();
  }, [loadGsc]);

  useEffect(() => {
    if (!aiDiagnosis) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAiDiagnosis(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [aiDiagnosis]);

  const handleDisconnect = async () => {
    setDisconnecting(true);
    try {
      const res = await fetch('/api/gsc/metrics', {
        method: 'DELETE',
        credentials: 'include',
      });
      if (res.ok) {
        setData({ connected: false, sites: [] });
        setSelectedSite('');
        setCoverageReport(null);
        setAiDiagnosis(null);
        coverageCacheRef.current = {};
      }
    } finally {
      setDisconnecting(false);
    }
  };

  const handleInspectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectInput.trim() || !selectedSite) return;
    setInspecting(true);
    await loadGsc(selectedSite, inspectInput.trim());
  };

  const handleCustomBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSite) return;
    const urls = customBatchUrls
      .split(/\r?\n|,/)
      .map((u) => u.trim())
      .filter(Boolean)
      .slice(0, 15);
    if (urls.length === 0) return;
    await runCoverageScan(selectedSite, {
      customUrls: urls,
      pagesWithImpressions: data?.performance?.pagesWithImpressions,
      force: true,
    });
  };

  const handleDiagnoseWithAi = async (item: GscUrlInspectionResult) => {
    setAiDiagnosis({
      url: item.inspectionUrl,
      coverageState: item.coverageState,
      loading: true,
    });

    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          type: 'indexing-diagnosis',
          inspectionUrl: item.inspectionUrl,
          siteUrl: selectedSite,
          gscInspection: {
            verdict: item.verdict,
            coverageState: item.coverageState,
            indexingState: item.indexingState,
            robotsTxtState: item.robotsTxtState,
            pageFetchState: item.pageFetchState,
            googleCanonical: item.googleCanonical,
            userCanonical: item.userCanonical,
            lastCrawlTime: item.lastCrawlTime,
            crawledAs: item.crawledAs,
            referringUrls: item.referringUrls,
          },
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || `AI indexing diagnosis failed (HTTP ${res.status}).`);
      }

      if (typeof json.credits?.remaining === 'number') {
        broadcastCreditUpdate({
          remaining: json.credits.remaining,
          limit: json.credits.limit,
        });
      }

      setAiDiagnosis({
        url: item.inspectionUrl,
        coverageState: item.coverageState,
        loading: false,
        result: json.data as IndexingDiagnosisResult,
        liveAuditSnapshot: json.liveAuditSnapshot as IndexingDiagnosisLiveTelemetry | undefined,
        remainingCredits: json.credits?.remaining,
      });
    } catch (err: any) {
      setAiDiagnosis({
        url: item.inspectionUrl,
        coverageState: item.coverageState,
        loading: false,
        error: err?.message || 'Unable to generate AI indexing diagnosis.',
      });
    }
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
  };

  if (loading && !data) {
    return (
      <div className="py-12 text-center space-y-2">
        <RefreshCw className="w-6 h-6 text-emerald-500 animate-spin mx-auto" />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Loading Google Search Console properties...
        </p>
      </div>
    );
  }

  if (!data?.connected) {
    return (
      <div className="p-6 sm:p-8 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/10 text-center space-y-4 max-w-2xl mx-auto">
        <div className="size-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
          <TrendingUp className="size-6" />
        </div>
        <div className="space-y-1.5">
          <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
            Connect Google Search Console (Read-Only)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg mx-auto">
            Pull real clicks, impressions, CTR, striking-distance keywords (positions 7–22), non-indexed URLs, and AI indexing fixes directly from your verified Search Console properties.
          </p>
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
          <a
            href="/api/gsc/connect"
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs inline-flex items-center gap-2 shadow-xs transition-colors"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Connect Google Search Console</span>
          </a>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          Requests read-only scope (<code className="font-mono">webmasters.readonly</code>). Tokens are encrypted with AES-256-GCM at rest.
        </p>
      </div>
    );
  }

  const perf = data.performance;
  const sitemaps = coverageReport?.sitemaps || data.sitemaps || [];
  const totalSitemapSubmitted = sitemaps.reduce((s, sm) => s + sm.submittedCount, 0);
  const totalSitemapIndexed = sitemaps.reduce((s, sm) => s + sm.indexedCount, 0);

  const inspectedItems = coverageReport?.inspected || [];
  const filteredCoverageRows = inspectedItems.filter((item) => {
    if (coverageFilter === 'not_indexed') return item.statusCategory !== 'indexed';
    if (coverageFilter === 'indexed') return item.statusCategory === 'indexed';
    return true;
  });

  const nonIndexedTotal = (coverageReport?.notIndexedCount || 0) + (coverageReport?.errorCount || 0);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/10">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            <span>GSC Connected</span>
          </span>

          {data.sites.length > 0 && (
            <select
              aria-label="Select Search Console property"
              value={selectedSite}
              onChange={(e) => {
                setSelectedSite(e.target.value);
                setAiDiagnosis(null);
                loadGsc(e.target.value);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100"
            >
              {data.sites.map((s) => (
                <option key={s.siteUrl} value={s.siteUrl}>
                  {s.siteUrl} ({s.permissionLevel})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadGsc(selectedSite)}
            disabled={loading}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleDisconnect}
            disabled={disconnecting}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Unlink className="w-3.5 h-3.5" />
            <span>Disconnect</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {data.sites.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          No verified properties found on this Google account yet. Verify a domain or URL prefix in Google Search Console first.
        </div>
      ) : perf ? (
        <>
          {/* 28-Day Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <MousePointerClick className="w-3.5 h-3.5 text-emerald-500" />
                <span>28d Clicks</span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-1">
                {perf.totals.clicks.toLocaleString()}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-sky-500" />
                <span>28d Impressions</span>
              </div>
              <div className="text-xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-1">
                {perf.totals.impressions.toLocaleString()}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Average CTR</div>
              <div className="text-xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-1">
                {perf.totals.avgCtr}%
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Average Position</div>
              <div className="text-xl font-bold font-mono text-slate-800 dark:text-slate-100 mt-1">
                #{perf.totals.avgPosition}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 col-span-2 lg:col-span-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <FileSearch className="w-3.5 h-3.5 text-amber-500" />
                <span>GSC Sitemaps</span>
              </div>
              <div className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100 mt-1.5">
                {sitemaps.length > 0
                  ? `${totalSitemapIndexed.toLocaleString()} / ${totalSitemapSubmitted.toLocaleString()} indexed`
                  : 'No GSC sitemap data'}
              </div>
            </div>
          </div>

          {/* Index Coverage & Non-Indexed Pages Discovery */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <FileWarning className="w-4 h-4 text-amber-500" />
                    <span>Index Coverage &amp; Non-Indexed Pages</span>
                  </h4>
                  {coverageReport && (
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                        nonIndexedTotal > 0
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                      }`}
                    >
                      {nonIndexedTotal > 0
                        ? `${nonIndexedTotal} Not Indexed / Issue${nonIndexedTotal > 1 ? 's' : ''}`
                        : `All ${coverageReport.scannedCount} Checked Indexed`}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {coverageReport?.sourceNote ||
                    'Discovers zero-impression URLs from your XML sitemaps and checks live Google index status via URL Inspection API.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomBatch((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Check Custom URLs</span>
                  {showCustomBatch ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    runCoverageScan(selectedSite, {
                      pagesWithImpressions: perf.pagesWithImpressions,
                      force: true,
                    })
                  }
                  disabled={coverageLoading}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-slate-950 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${coverageLoading ? 'animate-spin' : ''}`} />
                  <span>{coverageLoading ? 'Scanning URLs...' : 'Rescan Coverage'}</span>
                </button>
              </div>
            </div>

            {/* Custom Batch URL Check Box */}
            {showCustomBatch && (
              <form
                onSubmit={handleCustomBatchSubmit}
                className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10 space-y-2"
              >
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Paste up to 15 URLs (one per line or comma-separated) from <span className="font-mono">{selectedSite}</span> to check index status &amp; diagnose blockers:
                </label>
                <textarea
                  rows={3}
                  value={customBatchUrls}
                  onChange={(e) => setCustomBatchUrls(e.target.value)}
                  placeholder={`https://example.com/blog/post-1\nhttps://example.com/pricing`}
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={coverageLoading || !customBatchUrls.trim()}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 dark:bg-emerald-500 text-white dark:text-slate-950 hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    Inspect Batch URLs
                  </button>
                </div>
              </form>
            )}

            {coverageError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{coverageError}</span>
              </div>
            )}

            {coverageLoading && !coverageReport ? (
              <div className="py-8 text-center space-y-2">
                <RefreshCw className="w-5 h-5 text-emerald-500 animate-spin mx-auto" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Scanning XML sitemap &amp; inspecting zero-impression URLs in Google Search Console...
                </p>
              </div>
            ) : coverageReport ? (
              <>
                {/* Coverage Filter Tabs & Reason Pills */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 gap-1 self-start">
                    <button
                      type="button"
                      onClick={() => setCoverageFilter('not_indexed')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        coverageFilter === 'not_indexed'
                          ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Not Indexed / Issues ({nonIndexedTotal})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverageFilter('all')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        coverageFilter === 'all'
                          ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      All Scanned ({coverageReport.scannedCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverageFilter('indexed')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                        coverageFilter === 'indexed'
                          ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      Indexed ({coverageReport.indexedCount})
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(coverageReport.byCoverageState).map(([state, count]) => (
                      <span
                        key={state}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 font-medium"
                      >
                        {state}: <span className="font-mono font-bold">{count}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Coverage Table */}
                {filteredCoverageRows.length === 0 ? (
                  <div className="p-5 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/10 text-center space-y-1">
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {coverageFilter === 'not_indexed'
                        ? 'No Not Indexed pages detected in this sample batch.'
                        : 'No URLs match this filter.'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {coverageReport.totalSitemapUrls > coverageReport.scannedCount
                        ? `Scanned ${coverageReport.scannedCount} of ${coverageReport.totalSitemapUrls} sitemap URLs. Use "Check Custom URLs" above to inspect specific unindexed pages.`
                        : 'Switch to "All Scanned" or paste any specific URL below to run live inspection & AI diagnosis.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-[11px] font-semibold text-slate-500 uppercase">
                          <th className="py-2 px-3">Page URL</th>
                          <th className="py-2 px-3">Google Coverage Status</th>
                          <th className="py-2 px-3">Fetch &amp; Canonical</th>
                          <th className="py-2 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                        {filteredCoverageRows.map((row) => {
                          const canonicalMismatch =
                            row.userCanonical &&
                            row.googleCanonical &&
                            row.userCanonical !== row.googleCanonical;
                          const isBeingDiagnosed =
                            aiDiagnosis?.loading && aiDiagnosis.url === row.inspectionUrl;

                          return (
                            <tr
                              key={row.inspectionUrl}
                              className="hover:bg-slate-50 dark:hover:bg-white/[0.02]"
                            >
                              <td className="py-2.5 px-3 max-w-[280px]">
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={row.inspectionUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="font-mono text-[11px] text-slate-800 dark:text-slate-100 hover:underline truncate"
                                    title={row.inspectionUrl}
                                  >
                                    {row.inspectionUrl}
                                  </a>
                                  <ExternalLink className="w-3 h-3 text-slate-400 shrink-0" />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  {row.hasZeroImpressions && (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 font-medium">
                                      0 Impr (28d)
                                    </span>
                                  )}
                                  {row.lastCrawlTime && (
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                                      Crawled: {new Date(row.lastCrawlTime).toLocaleDateString()}
                                    </span>
                                  )}
                                </div>
                              </td>

                              <td className="py-2.5 px-3">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                    row.statusCategory === 'indexed'
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                                      : row.statusCategory === 'error'
                                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20'
                                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                                  }`}
                                >
                                  {row.statusCategory === 'indexed' ? (
                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  ) : row.statusCategory === 'error' ? (
                                    <AlertCircle className="w-3 h-3 shrink-0" />
                                  ) : (
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                  )}
                                  <span>{row.coverageState}</span>
                                </span>
                                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                                  Verdict: {row.verdict}
                                  {row.indexingState ? ` · ${row.indexingState}` : ''}
                                </div>
                              </td>

                              <td className="py-2.5 px-3 text-[11px] space-y-0.5 max-w-[220px]">
                                {row.error ? (
                                  <span className="text-rose-600 dark:text-rose-400">{row.error}</span>
                                ) : (
                                  <>
                                    <div className="text-slate-700 dark:text-slate-200 font-mono">
                                      Fetch: {row.pageFetchState || 'N/A'} · Robots: {row.robotsTxtState || 'N/A'}
                                    </div>
                                    {canonicalMismatch ? (
                                      <div className="text-amber-700 dark:text-amber-300 truncate" title={`Google: ${row.googleCanonical} | User: ${row.userCanonical}`}>
                                        Canonical mismatch: {row.googleCanonical}
                                      </div>
                                    ) : (
                                      <div className="text-slate-500 dark:text-slate-400 truncate" title={row.googleCanonical || ''}>
                                        Canonical: {row.googleCanonical || 'None declared'}
                                      </div>
                                    )}
                                  </>
                                )}
                              </td>

                              <td className="py-2.5 px-3 text-right">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <Link
                                    href={`/audit?urls=${encodeURIComponent(row.inspectionUrl)}`}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1"
                                    title="Run full SEO page audit"
                                  >
                                    <span>Audit</span>
                                    <ArrowRight className="w-3 h-3" />
                                  </Link>

                                  <button
                                    type="button"
                                    onClick={() => handleDiagnoseWithAi(row)}
                                    disabled={isBeingDiagnosed}
                                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                    title="Diagnose with AI why this page is not indexed and get exact fixes"
                                  >
                                    {isBeingDiagnosed ? (
                                      <RefreshCw className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Sparkles className="w-3 h-3" />
                                    )}
                                    <span>{isBeingDiagnosed ? 'Analyzing...' : 'AI Index Fix'}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            ) : null}
          </div>

          {/* Live Single URL Index Inspection Bar */}
          <form
            onSubmit={handleInspectSubmit}
            className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/10 space-y-3"
          >
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-emerald-500" />
              <span>Single URL Google Index Inspection</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={inspectInput}
                onChange={(e) => setInspectInput(e.target.value)}
                placeholder={`Enter exact URL under ${selectedSite}...`}
                className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={inspecting || !inspectInput.trim()}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-600 text-slate-950 cursor-pointer disabled:opacity-50"
              >
                {inspecting ? 'Inspecting...' : 'Inspect Index Status'}
              </button>
            </div>

            {data.inspection && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs space-y-2">
                {data.inspection.error ? (
                  <p className="text-rose-600 dark:text-rose-400">{data.inspection.error}</p>
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {data.inspection.coverageState}
                        </span>
                        <span
                          className={`font-mono text-[11px] px-2 py-0.5 rounded ${
                            data.inspection.statusCategory === 'indexed'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : data.inspection.statusCategory === 'error'
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {data.inspection.verdict}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/audit?urls=${encodeURIComponent(data.inspection.inspectionUrl)}`}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 inline-flex items-center gap-1"
                        >
                          <span>Audit Page</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => data.inspection && !data.inspection.error && handleDiagnoseWithAi(data.inspection)}
                          disabled={aiDiagnosis?.loading && aiDiagnosis.url === data.inspection.inspectionUrl}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Diagnose &amp; Fix with AI</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 font-mono">
                      <div>Google Canonical: {data.inspection.googleCanonical || 'N/A'}</div>
                      <div>User Canonical: {data.inspection.userCanonical || 'N/A'}</div>
                      <div>
                        Fetch: {data.inspection.pageFetchState || 'N/A'} · Robots: {data.inspection.robotsTxtState || 'N/A'}
                      </div>
                      <div>
                        Last Crawl: {data.inspection.lastCrawlTime || 'Never'} {data.inspection.crawledAs ? `(${data.inspection.crawledAs})` : ''}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </form>

          {/* AI Indexability Diagnosis & Action Blueprint Modal */}
          {aiDiagnosis && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="AI Indexability Diagnosis and Fix Blueprint"
              onClick={(e) => {
                if (e.target === e.currentTarget) setAiDiagnosis(null);
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
            >
              <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/30 shadow-2xl">
                <div className="sticky top-0 z-10 flex items-start justify-between gap-3 p-4 sm:p-5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-white/10">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <Sparkles className="w-4 h-4 shrink-0" />
                        <span>AI Indexability Diagnosis &amp; Fix Blueprint</span>
                      </span>
                      {aiDiagnosis.coverageState && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                          {aiDiagnosis.coverageState}
                        </span>
                      )}
                      {typeof aiDiagnosis.remainingCredits === 'number' && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          ({aiDiagnosis.remainingCredits} AI credits left today)
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono text-slate-600 dark:text-slate-300 break-all">
                      {aiDiagnosis.url}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAiDiagnosis(null)}
                    aria-label="Close AI Diagnosis"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
              {aiDiagnosis.loading ? (
                <div className="py-10 text-center space-y-2.5">
                  <RefreshCw className="w-6 h-6 text-emerald-500 animate-spin mx-auto" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Crawling live HTTP headers, robots.txt, canonical tags &amp; content depth to pinpoint why Google skipped this URL...
                  </p>
                </div>
              ) : aiDiagnosis.error ? (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-2">
                    <p className="font-semibold">Unable to complete AI Indexability Diagnosis</p>
                    <p>{aiDiagnosis.error}</p>
                  </div>
                </div>
              ) : aiDiagnosis.result ? (
                <div className="space-y-4">
                  {/* Headline & Root Cause */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h5 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        {aiDiagnosis.result.statusHeadline}
                      </h5>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                        {aiDiagnosis.result.likelihoodOfIndexing}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                      {aiDiagnosis.result.rootCauseExplanation}
                    </p>
                  </div>

                  {/* Live Server & Page Crawl Snapshot */}
                  {aiDiagnosis.liveAuditSnapshot && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                        <div className="text-[10px] uppercase text-slate-500">HTTP Status</div>
                        <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                          {aiDiagnosis.liveAuditSnapshot.statusCode ?? (aiDiagnosis.liveAuditSnapshot.fetchSucceeded ? 200 : 'Error')}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                        <div className="text-[10px] uppercase text-slate-500">Word Count</div>
                        <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                          {aiDiagnosis.liveAuditSnapshot.wordCount ?? 0} words
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                        <div className="text-[10px] uppercase text-slate-500">Robots / Meta</div>
                        <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5 truncate" title={aiDiagnosis.liveAuditSnapshot.metaRobots || aiDiagnosis.liveAuditSnapshot.xRobotsTag || 'Indexable'}>
                          {aiDiagnosis.liveAuditSnapshot.metaRobots || aiDiagnosis.liveAuditSnapshot.xRobotsTag || aiDiagnosis.liveAuditSnapshot.robotsTxtStatus || 'OK'}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                        <div className="text-[10px] uppercase text-slate-500">Internal Links</div>
                        <div className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 mt-0.5">
                          {aiDiagnosis.liveAuditSnapshot.internalLinksCount ?? 0} links
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Technical Signals Detected */}
                  {aiDiagnosis.result.technicalSignalsDetected?.length > 0 && (
                    <div className="space-y-2">
                      <h6 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        Observed Technical &amp; Quality Signals
                      </h6>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {aiDiagnosis.result.technicalSignalsDetected.map((sig, i) => (
                          <div
                            key={i}
                            className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 flex items-start gap-2"
                          >
                            {sig.status === 'blocker' ? (
                              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                            ) : sig.status === 'warning' ? (
                              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                {sig.signal}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                {sig.detail}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Step-by-Step Code & SEO Fixes */}
                  {aiDiagnosis.result.stepByStepFixes?.length > 0 && (
                    <div className="space-y-2">
                      <h6 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Required Changes to Get Indexed</span>
                      </h6>
                      <div className="space-y-2.5">
                        {aiDiagnosis.result.stepByStepFixes.map((fix, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-2"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${
                                  fix.priority === 'Critical'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : fix.priority === 'High'
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                }`}
                              >
                                {fix.priority}
                              </span>
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                {fix.title}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                              {fix.whatToChange}
                            </p>
                            {fix.codeOrExample && (
                              <div className="relative rounded-lg bg-slate-900 text-slate-100 p-2.5 font-mono text-[11px] overflow-x-auto">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(`fix-${idx}`, fix.codeOrExample!)}
                                  className="absolute top-2 right-2 p-1 rounded bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                                  title="Copy snippet"
                                >
                                  {copiedKey === `fix-${idx}` ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <pre className="pr-8 whitespace-pre-wrap break-all">{fix.codeOrExample}</pre>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Content, Internal Linking & Reindex Checklist */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {aiDiagnosis.result.contentAndInternalLinkingAdvice?.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-2">
                        <h6 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                          Content &amp; Internal Linking Plan
                        </h6>
                        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                          {aiDiagnosis.result.contentAndInternalLinkingAdvice.map((tip, i) => (
                            <li key={i}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {aiDiagnosis.result.reindexingChecklist?.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-white/10 space-y-2">
                        <h6 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                          <ListChecks className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Before Requesting Re-Indexing</span>
                        </h6>
                        <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                          {aiDiagnosis.result.reindexingChecklist.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                        <div className="pt-1">
                          <Link
                            href={`/audit?urls=${encodeURIComponent(aiDiagnosis.url)}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-semibold"
                          >
                            <span>Run Full Deep Page Audit</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
                </div>
              </div>
            </div>
          )}

          {/* Striking-Distance Queries (Pos 7 - 22) */}
          <div className="space-y-2.5">
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Striking-Distance Opportunities (Positions 7–22)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pages ranking near Page 1 with high impressions—click Audit to boost rankings using your live target keyword.
              </p>
            </div>

            {perf.strikingDistance.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No striking-distance queries detected in the last 28 days for top 50 rows.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-white/10">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-[11px] font-semibold text-slate-500 uppercase">
                      <th className="py-2 px-3">Query</th>
                      <th className="py-2 px-3">Page</th>
                      <th className="py-2 px-3 text-right">Pos</th>
                      <th className="py-2 px-3 text-right">Impr</th>
                      <th className="py-2 px-3 text-right">Clicks</th>
                      <th className="py-2 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {perf.strikingDistance.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-100">
                          {row.query}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 truncate max-w-[200px]" title={row.page}>
                          {row.page}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                          #{row.position}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{row.impressions.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{row.clicks.toLocaleString()}</td>
                        <td className="py-2.5 px-3 text-right">
                          <Link
                            href={`/audit?urls=${encodeURIComponent(row.page)}&keyword=${encodeURIComponent(row.query)}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-medium"
                          >
                            <span>Audit</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};
