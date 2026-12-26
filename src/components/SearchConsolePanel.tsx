'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Search,
  Globe,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  MousePointerClick,
  Eye,
  Unlink,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import type {
  GscPerformanceReport,
  GscSiteEntry,
  GscUrlInspectionResult,
} from '@/lib/gsc-client';

interface GscApiResponse {
  connected: boolean;
  sites: GscSiteEntry[];
  selectedSite?: string;
  performance?: GscPerformanceReport | null;
  inspection?: (GscUrlInspectionResult & { error?: string }) | null;
  error?: string;
}

export const SearchConsolePanel: React.FC = () => {
  const [data, setData] = useState<GscApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedSite, setSelectedSite] = useState<string>('');
  const [inspectInput, setInspectInput] = useState('');
  const [inspecting, setInspecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadGsc = useCallback(async (siteOverride?: string, inspectUrl?: string) => {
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
      }
    } catch (err: any) {
      setError(err.message || 'Unable to load Google Search Console data.');
    } finally {
      setLoading(false);
      setInspecting(false);
    }
  }, []);

  useEffect(() => {
    loadGsc();
  }, [loadGsc]);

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
            Pull real clicks, impressions, CTR, striking-distance keywords (positions 7–22), and live Google index coverage directly from your verified Search Console properties.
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

  return (
    <div className="space-y-5">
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
                loadGsc(e.target.value);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200"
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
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
          </div>

          {/* Live URL Index Inspection Bar */}
          <form onSubmit={handleInspectSubmit} className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/10 space-y-2.5">
            <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5 text-emerald-500" />
              <span>Google URL Index Inspection</span>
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
              <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs space-y-1">
                {data.inspection.error ? (
                  <p className="text-rose-600 dark:text-rose-400">{data.inspection.error}</p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-800 dark:text-slate-100">
                        {data.inspection.coverageState}
                      </span>
                      <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                        {data.inspection.verdict}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      Google Canonical: {data.inspection.googleCanonical || 'N/A'} &bull; Crawl: {data.inspection.lastCrawlTime || 'N/A'}
                    </div>
                  </>
                )}
              </div>
            )}
          </form>

          {/* Striking-Distance Queries (Pos 7 - 22) */}
          <div className="space-y-2.5">
            <div>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Striking-Distance Opportunities (Positions 7–22)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pages ranking near Page 1 with high impressions—click Audit &amp; Optimize to boost rankings using your live target keyword.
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
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold"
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
