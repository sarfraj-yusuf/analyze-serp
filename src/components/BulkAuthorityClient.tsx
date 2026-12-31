'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Award,
  Search,
  RefreshCw,
  AlertCircle,
  Globe,
  TrendingUp,
  TrendingDown,
  Minus,
  Download,
  Copy,
  Check,
  ArrowRight,
  Trash2,
  ShieldCheck,
  ExternalLink,
  Layers,
  Filter,
} from 'lucide-react';
import {
  BulkDomainAuthorityItem,
  BulkDomainAuthorityResponse,
  DomainAuthorityPoint,
} from '@/types/seo';
import { SEOExplanationTooltip } from '@/components/SEOExplanationTooltip';
import { triggerToolExecutionFeedback } from '@/lib/feedback-trigger';

type SortField = 'pageRank' | 'referringDomains' | 'momentum6m' | 'globalRank';
type TrendFilter = 'all' | 'rising' | 'declining';

const SAMPLE_YOUR_DOMAIN = 'analyzeserp.com';
const SAMPLE_COMPETITORS = [
  'ahrefs.com',
  'semrush.com',
  'moz.com',
  'backlinko.com',
  'mangools.com',
].join('\n');

function countDetectedTokens(raw: string): number {
  const tokens = raw
    .split(/[\r\n,\s]+/)
    .map((s) => s.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0].toLowerCase())
    .filter(Boolean);
  return new Set(tokens).size;
}

function getStrengthTier(pageRank: number, found: boolean): {
  label: string;
  barClass: string;
  badgeClass: string;
} {
  if (!found || pageRank <= 0) {
    return {
      label: 'Unranked',
      barClass: 'bg-slate-300 dark:bg-slate-700',
      badgeClass:
        'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10',
    };
  }
  if (pageRank >= 6.0) {
    return {
      label: 'High',
      barClass: 'bg-emerald-500',
      badgeClass:
        'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    };
  }
  if (pageRank >= 3.5) {
    return {
      label: 'Moderate',
      barClass: 'bg-sky-500',
      badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    };
  }
  return {
    label: 'Emerging',
    barClass: 'bg-amber-500',
    badgeClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  };
}

function AuthoritySparkline({
  points,
  trend,
}: {
  points?: DomainAuthorityPoint[];
  trend?: 'rising' | 'stable' | 'declining';
}) {
  if (!points || points.length < 2) {
    return (
      <span className="text-xs text-slate-400 dark:text-slate-500 font-mono">No history</span>
    );
  }

  const width = 84;
  const height = 24;
  const padX = 3;
  const padY = 4;

  const scores = points.map((p) => p.score);
  const minVal = Math.min(...scores);
  const maxVal = Math.max(...scores);
  const span = Math.max(0.2, maxVal - minVal);

  const coords = points.map((pt, idx) => {
    const x =
      padX + (idx / Math.max(1, points.length - 1)) * (width - padX * 2);
    const y =
      height - padY - ((pt.score - minVal) / span) * (height - padY * 2);
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), pt };
  });

  const polylinePoints = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const last = coords[coords.length - 1];

  const strokeColor =
    trend === 'rising'
      ? '#10b981'
      : trend === 'declining'
      ? '#f59e0b'
      : '#64748b';

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="shrink-0 overflow-visible"
      aria-label={`Authority trend from ${points[0].score} to ${points[points.length - 1].score}`}
    >
      <polyline
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={polylinePoints}
      />
      <circle cx={last.x} cy={last.y} r="2.5" fill={strokeColor} />
    </svg>
  );
}

export function BulkAuthorityClient() {
  const router = useRouter();
  const [yourDomain, setYourDomain] = useState('');
  const [domainsText, setDomainsText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<BulkDomainAuthorityResponse | null>(null);

  const [searchFilter, setSearchFilter] = useState('');
  const [trendFilter, setTrendFilter] = useState<TrendFilter>('all');
  const [sortField, setSortField] = useState<SortField>('pageRank');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [selectedHosts, setSelectedHosts] = useState<string[]>([]);
  const [copiedMd, setCopiedMd] = useState(false);

  const detectedCount = useMemo(() => {
    const combined = yourDomain.trim() ? `${yourDomain.trim()}\n${domainsText}` : domainsText;
    return countDetectedTokens(combined);
  }, [yourDomain, domainsText]);

  const executeCheck = async (
    rawDomains: string,
    rawYourDomain: string,
    forceRefresh: boolean = false
  ) => {
    if (!rawDomains.trim() && !rawYourDomain.trim()) {
      setError('Enter at least 1 domain name or URL to inspect.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/domain-authority', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domains: rawDomains,
          yourDomain: rawYourDomain.trim() || undefined,
          forceRefresh,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to inspect domain authority.');
      }

      const payload = data as BulkDomainAuthorityResponse;
      setReport(payload);

      // Auto-select top 2-4 ranked competitors for immediate /audit handoff
      const autoRivals = payload.results
        .filter((item) => item.found && !item.isYourDomain)
        .sort((a, b) => b.authority.pageRank - a.authority.pageRank)
        .slice(0, 3)
        .map((item) => item.inputHost);
      setSelectedHosts(autoRivals);
      triggerToolExecutionFeedback();
    } catch (err: any) {
      setError(err?.message || 'Unable to check domain authority right now.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeCheck(domainsText, yourDomain, false);
  };

  const handleTrySample = async () => {
    setYourDomain(SAMPLE_YOUR_DOMAIN);
    setDomainsText(SAMPLE_COMPETITORS);
    await executeCheck(SAMPLE_COMPETITORS, SAMPLE_YOUR_DOMAIN, false);
  };

  const handleClear = () => {
    setYourDomain('');
    setDomainsText('');
    setError(null);
    setReport(null);
    setSelectedHosts([]);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'globalRank' ? 'asc' : 'desc');
    }
  };

  const toggleSelectHost = (host: string) => {
    setSelectedHosts((prev) => {
      if (prev.includes(host)) {
        return prev.filter((h) => h !== host);
      }
      if (prev.length >= 4) {
        return prev;
      }
      return [...prev, host];
    });
  };

  const filteredAndSortedRows = useMemo(() => {
    if (!report) return [];
    const q = searchFilter.trim().toLowerCase();

    const filtered = report.results.filter((item) => {
      if (q && !item.inputHost.toLowerCase().includes(q)) {
        return false;
      }
      if (trendFilter === 'rising' && item.authority.trendDirection !== 'rising') {
        return false;
      }
      if (trendFilter === 'declining' && item.authority.trendDirection !== 'declining') {
        return false;
      }
      return true;
    });

    const getNumericVal = (item: BulkDomainAuthorityItem): number | null => {
      if (!item.found) return null;
      if (sortField === 'pageRank') return item.authority.pageRank;
      if (sortField === 'referringDomains') {
        return typeof item.authority.referringDomains === 'number'
          ? item.authority.referringDomains
          : null;
      }
      if (sortField === 'momentum6m') {
        return typeof item.authority.momentum6m === 'number'
          ? item.authority.momentum6m
          : null;
      }
      return typeof item.authority.globalRank === 'number'
        ? item.authority.globalRank
        : null;
    };

    return [...filtered].sort((a, b) => {
      const valA = getNumericVal(a);
      const valB = getNumericVal(b);
      if (valA === null && valB === null) return 0;
      if (valA === null) return 1;
      if (valB === null) return -1;
      return sortDir === 'desc' ? valB - valA : valA - valB;
    });
  }, [report, searchFilter, trendFilter, sortField, sortDir]);

  const handleExportCsv = () => {
    if (!report || filteredAndSortedRows.length === 0) return;
    const headers = [
      'Domain',
      'Evaluated Host',
      'Status',
      'PageRank (0-10)',
      '6m Trend',
      '12m Trend',
      'Referring Domains',
      'Global Rank',
      'Source',
    ];
    const rows = filteredAndSortedRows.map((item) => [
      item.inputHost,
      item.authority.evaluatedHost || item.inputHost,
      item.found ? 'Ranked' : 'Unranked',
      item.found ? item.authority.pageRank.toFixed(2) : '',
      typeof item.authority.momentum6m === 'number'
        ? item.authority.momentum6m.toFixed(2)
        : '',
      typeof item.authority.momentum12m === 'number'
        ? item.authority.momentum12m.toFixed(2)
        : '',
      typeof item.authority.referringDomains === 'number'
        ? String(item.authority.referringDomains)
        : '',
      typeof item.authority.globalRank === 'number'
        ? String(item.authority.globalRank)
        : '',
      item.cached ? '7d Cache' : 'Fresh API',
    ]);

    const csv = [headers, ...rows]
      .map((line) =>
        line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `analyzeserp-domain-authority-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMarkdown = async () => {
    if (!report || filteredAndSortedRows.length === 0) return;
    const lines = [
      '| Domain | PageRank (0-10) | 6m Trend | Referring Domains | Global Rank |',
      '| --- | ---: | ---: | ---: | ---: |',
      ...filteredAndSortedRows.map((item) => {
        const pr = item.found ? item.authority.pageRank.toFixed(2) : 'Unranked';
        const m6 =
          typeof item.authority.momentum6m === 'number'
            ? `${item.authority.momentum6m >= 0 ? '+' : ''}${item.authority.momentum6m.toFixed(2)}`
            : '—';
        const refs =
          typeof item.authority.referringDomains === 'number'
            ? item.authority.referringDomains.toLocaleString()
            : '—';
        const gRank =
          typeof item.authority.globalRank === 'number'
            ? `#${item.authority.globalRank.toLocaleString()}`
            : '—';
        const label = item.isYourDomain ? `**${item.inputHost}** (You)` : item.inputHost;
        return `| ${label} | ${pr} | ${m6} | ${refs} | ${gRank} |`;
      }),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleLaunchAudit = () => {
    if (selectedHosts.length === 0 && !report?.summary.yourHost) return;
    const rivals = selectedHosts.filter((h) => h !== report?.summary.yourHost).slice(0, 4);

    if (report?.summary.yourHost) {
      const urlList = [report.summary.yourHost, ...rivals].map((h) => `https://${h}`);
      router.push(`/audit?urls=${encodeURIComponent(urlList.join(','))}`);
    } else {
      const urlList = rivals.slice(0, 4).map((h) => `https://${h}`);
      router.push(`/audit?urls=${encodeURIComponent(urlList.join(','))}&mode=blueprint`);
    }
  };

  return (
    <section aria-label="Bulk Domain Authority Checker" className="max-w-5xl mx-auto space-y-6">
      {/* Top-Fold Input Dock */}
      <div className="rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-sm p-5 sm:p-6 space-y-4">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-4 space-y-1.5">
              <label
                htmlFor="your-domain-input"
                className="flex items-center text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <span>Your Domain (Optional)</span>
                <SEOExplanationTooltip text="Pin your own domain to measure exact PageRank gaps and get a Favorable, Competitive, or Authority-Heavy benchmark verdict." />
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="your-domain-input"
                  type="text"
                  placeholder="yoursite.com"
                  value={yourDomain}
                  onChange={(e) => setYourDomain(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/90 dark:border-white/10 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 font-mono"
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Leave blank to benchmark competitors neutrally.
              </p>
            </div>

            <div className="md:col-span-8 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="bulk-domains-textarea"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Competitor Domains or URLs (up to 25)
                </label>
                <span
                  className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-md border ${
                    detectedCount > 25
                      ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
                      : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10'
                  }`}
                >
                  {detectedCount} / 25 domains
                </span>
              </div>

              <textarea
                id="bulk-domains-textarea"
                rows={4}
                placeholder={'ahrefs.com\nsemrush.com\nmoz.com\nhttps://blog.hubspot.com/marketing'}
                value={domainsText}
                onChange={(e) => setDomainsText(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/90 dark:border-white/10 text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 font-mono leading-relaxed resize-y"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Open PageRank (0–10) + 12-Month Trend</span>
              </span>
              {report && (
                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-slate-300">
                  {report.quota.uncachedRemainingToday} / {report.quota.dailyUncachedLimit} fresh checks left today
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleTrySample}
                disabled={isLoading}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/20 transition-colors cursor-pointer disabled:opacity-50"
              >
                Try Sample
              </button>
              {(domainsText || yourDomain || report) && (
                <button
                  type="button"
                  onClick={handleClear}
                  disabled={isLoading}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              )}
              <button
                type="submit"
                disabled={isLoading || detectedCount > 25}
                className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-50 active:scale-[0.98]"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Checking Authority...</span>
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    <span>Check Authority</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {report && report.invalidInputs.length > 0 && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Skipped {report.invalidInputs.length} invalid entr
              {report.invalidInputs.length === 1 ? 'y' : 'ies'}:{' '}
              <span className="font-mono">{report.invalidInputs.join(', ')}</span>
            </span>
          </div>
        )}
      </div>

      {/* Results Dashboard */}
      {report && (
        <div className="space-y-5 animate-in fade-in duration-200">
          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 p-4 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span>Domains Analyzed</span>
                <Award className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl font-bold text-slate-800 dark:text-slate-100 font-mono">
                {report.summary.foundCount} / {report.summary.totalValid}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {report.summary.cachedCount} from 7d cache, {report.summary.freshCount} live
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 p-4 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span className="inline-flex items-center">
                  Median PageRank
                  <SEOExplanationTooltip text="Logarithmic 0-10 spam-filtered authority score across ranked domains in this batch." />
                </span>
                <Layers className="w-4 h-4 text-sky-500" />
              </div>
              <div className="text-xl font-bold text-slate-800 dark:text-slate-100 font-mono">
                {report.summary.medianPageRank !== null
                  ? `${report.summary.medianPageRank.toFixed(2)} / 10`
                  : '—'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Avg ref domains:{' '}
                {report.summary.avgReferringDomains !== null
                  ? report.summary.avgReferringDomains.toLocaleString()
                  : '—'}
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 p-4 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span className="inline-flex items-center">
                  6m Momentum
                  <SEOExplanationTooltip text="Tracks domains gaining +0.15 or more PageRank points over the past 6 months vs declining domains (-0.15 or lower)." />
                </span>
                <TrendingUp className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl font-bold text-slate-800 dark:text-slate-100 font-mono">
                {report.summary.risingCount} rising
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {report.summary.decliningCount} declining in last 6 months
              </p>
            </div>

            <div className="rounded-xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 p-4 shadow-xs space-y-1">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
                <span className="inline-flex items-center">
                  {report.summary.verdict ? 'Authority Verdict' : 'Strongest Domain'}
                  <SEOExplanationTooltip text="Compares your domain against the median competitor authority to show whether ranking depends primarily on content depth or domain link equity." />
                </span>
                <ShieldCheck className="w-4 h-4 text-violet-500" />
              </div>
              {report.summary.verdict ? (
                <>
                  <div className="text-xl font-bold text-slate-800 dark:text-slate-100">
                    {report.summary.verdict}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {report.summary.gapVsMedian !== null
                      ? `${report.summary.gapVsMedian >= 0 ? '+' : ''}${report.summary.gapVsMedian.toFixed(2)} vs rival median`
                      : 'Compared to rivals'}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-base font-bold text-slate-800 dark:text-slate-100 truncate font-mono">
                    {report.summary.strongestHost || '—'}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {report.summary.strongestPageRank !== null
                      ? `Top score: ${report.summary.strongestPageRank.toFixed(2)} / 10`
                      : 'No ranked scores'}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Sortable Results Table Card */}
          <div className="rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-sm overflow-hidden">
            {/* Toolbar */}
            <div className="p-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter domains..."
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/90 dark:border-white/10 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 w-44 sm:w-52"
                  />
                </div>

                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-white/[0.04] p-0.5 border border-slate-200/80 dark:border-white/10">
                  {(['all', 'rising', 'declining'] as TrendFilter[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTrendFilter(mode)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                        trendFilter === mode
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copiedMd ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Copied Markdown</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Markdown</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.02] text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <th className="py-3 pl-4 pr-2 w-10">Pick</th>
                    <th className="py-3 px-3">Domain / Host</th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('pageRank')}
                        className="inline-flex items-center gap-1 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <span>PageRank (0–10)</span>
                        {sortField === 'pageRank' && (
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            {sortDir === 'desc' ? '↓' : '↑'}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('momentum6m')}
                        className="inline-flex items-center gap-1 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <span>12m Trend</span>
                        {sortField === 'momentum6m' && (
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            {sortDir === 'desc' ? '↓' : '↑'}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('referringDomains')}
                        className="inline-flex items-center gap-1 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <span>Referring Domains</span>
                        {sortField === 'referringDomains' && (
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            {sortDir === 'desc' ? '↓' : '↑'}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('globalRank')}
                        className="inline-flex items-center gap-1 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <span>Global Rank</span>
                        {sortField === 'globalRank' && (
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            {sortDir === 'desc' ? '↓' : '↑'}
                          </span>
                        )}
                      </button>
                    </th>
                    <th className="py-3 pl-3 pr-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] text-xs">
                  {filteredAndSortedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        No domains match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredAndSortedRows.map((item) => {
                      const tier = getStrengthTier(item.authority.pageRank, item.found);
                      const isSelected = selectedHosts.includes(item.inputHost);
                      const disablePick =
                        !item.isYourDomain && !isSelected && selectedHosts.length >= 4;
                      const m6 = item.authority.momentum6m;

                      return (
                        <tr
                          key={item.inputHost}
                          className={`transition-colors ${
                            item.isYourDomain
                              ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08]'
                              : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                          }`}
                        >
                          <td className="py-3 pl-4 pr-2">
                            {item.isYourDomain ? (
                              <span className="inline-flex items-center justify-center w-4 h-4 text-emerald-600 dark:text-emerald-400 font-bold">
                                <Check className="w-4 h-4" />
                              </span>
                            ) : (
                              <input
                                type="checkbox"
                                checked={isSelected}
                                disabled={disablePick}
                                onChange={() => toggleSelectHost(item.inputHost)}
                                aria-label={`Select ${item.inputHost} for competitor audit`}
                                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-emerald-500 focus:ring-emerald-500/40 cursor-pointer disabled:opacity-40"
                              />
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                                {item.inputHost}
                              </span>
                              {item.isYourDomain && (
                                <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                  You
                                </span>
                              )}
                              {item.authority.isSubdomainScore && (
                                <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                                  Subdomain
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            {item.found ? (
                              <div className="flex items-center gap-2.5 min-w-[155px]">
                                <span className="font-mono font-bold text-slate-800 dark:text-slate-100 w-10">
                                  {item.authority.pageRank.toFixed(2)}
                                </span>
                                <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden max-w-[72px]">
                                  <div
                                    className={`h-full rounded-full ${tier.barClass}`}
                                    style={{
                                      width: `${Math.min(100, Math.max(4, item.authority.pageRank * 10))}%`,
                                    }}
                                  />
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-xs font-medium border ${tier.badgeClass}`}
                                >
                                  {tier.label}
                                </span>
                              </div>
                            ) : (
                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-medium border ${tier.badgeClass}`}
                              >
                                Unranked
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <AuthoritySparkline
                                points={item.authority.historyPoints}
                                trend={item.authority.trendDirection}
                              />
                              {typeof m6 === 'number' ? (
                                <span
                                  className={`inline-flex items-center gap-0.5 font-mono font-semibold text-xs ${
                                    item.authority.trendDirection === 'rising'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : item.authority.trendDirection === 'declining'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {item.authority.trendDirection === 'rising' ? (
                                    <TrendingUp className="w-3.5 h-3.5" />
                                  ) : item.authority.trendDirection === 'declining' ? (
                                    <TrendingDown className="w-3.5 h-3.5" />
                                  ) : (
                                    <Minus className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {m6 >= 0 ? '+' : ''}
                                    {m6.toFixed(2)}
                                  </span>
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400 font-mono">—</span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 font-mono text-slate-700 dark:text-slate-200">
                            {typeof item.authority.referringDomains === 'number'
                              ? item.authority.referringDomains.toLocaleString()
                              : '—'}
                          </td>

                          <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-300">
                            {typeof item.authority.globalRank === 'number'
                              ? `#${item.authority.globalRank.toLocaleString()}`
                              : '—'}
                          </td>

                          <td className="py-3 pl-3 pr-4 text-right">
                            <Link
                              href={
                                report.summary.yourHost && !item.isYourDomain
                                  ? `/audit?urls=${encodeURIComponent(
                                      `https://${report.summary.yourHost},https://${item.inputHost}`
                                    )}`
                                  : `/audit?urls=${encodeURIComponent(
                                      `https://${item.inputHost}`
                                    )}&mode=blueprint`
                              }
                              className="px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 bg-slate-100 hover:bg-emerald-500/15 dark:bg-white/[0.05] dark:hover:bg-emerald-500/20 text-slate-700 hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-300 border border-slate-200/80 dark:border-white/10 transition-colors"
                            >
                              <span>Audit</span>
                              <ExternalLink className="w-3 h-3" />
                            </Link>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Product-Led Growth Bridge to /audit */}
            <div className="p-4 bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] border-t border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {selectedHosts.length > 0
                    ? `${selectedHosts.length} competitor${selectedHosts.length === 1 ? '' : 's'} selected for content & keyword gap audit`
                    : 'Select up to 4 competitor domains above to audit their content strategy'}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {report.summary.yourHost
                    ? `Benchmarks ${report.summary.yourHost} against selected rivals in AnalyzeSERP's side-by-side workspace.`
                    : 'Inspects H1/H2 outlines, keyword density, and SERP ranking factors in Blueprint mode.'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleLaunchAudit}
                disabled={selectedHosts.length === 0}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-all shadow-xs cursor-pointer shrink-0 disabled:opacity-50"
              >
                <span>
                  {report.summary.yourHost
                    ? `Compare Content & Keyword Gaps (${selectedHosts.length})`
                    : `Build Content Blueprint (${selectedHosts.length})`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
