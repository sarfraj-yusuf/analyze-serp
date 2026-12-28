'use client';

import React, { useState } from 'react';
import { LinkAudit } from '@/types/seo';
import type { LinkCheckResult } from '@/lib/broken-link-checker';
import {
  Link2,
  ExternalLink,
  ShieldAlert,
  ShoppingBag,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldCheck,
} from 'lucide-react';

interface LinkInspectorCardProps {
  linkAudit: LinkAudit;
}

export const LinkInspectorCard: React.FC<LinkInspectorCardProps> = ({ linkAudit }) => {
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'affiliate' | 'untagged' | 'keyword' | 'branded' | 'generic'
  >('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [linkStatuses, setLinkStatuses] = useState<Record<string, LinkCheckResult>>({});
  const [linkCheckSummary, setLinkCheckSummary] = useState<{
    checked: number;
    broken: number;
    redirects: number;
  } | null>(null);
  const [linkCheckError, setLinkCheckError] = useState<string | null>(null);

  const handleCheckBrokenLinks = async () => {
    const urlsToCheck = Array.from(
      new Set(links.map((l) => l.href).filter((u) => /^https?:\/\//i.test(u)))
    ).slice(0, 35);
    if (urlsToCheck.length === 0) return;

    setIsCheckingStatus(true);
    setLinkCheckError(null);
    try {
      const res = await fetch('/api/link-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls: urlsToCheck }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || 'Failed to verify link HTTP status codes.');
      }
      const nextMap: Record<string, LinkCheckResult> = {};
      for (const r of json.report?.results || []) {
        nextMap[r.url] = r;
      }
      setLinkStatuses(nextMap);
      setLinkCheckSummary({
        checked: json.report?.checkedCount || 0,
        broken: json.report?.brokenCount || 0,
        redirects: json.report?.redirectCount || 0,
      });
    } catch (err: any) {
      setLinkCheckError(err.message || 'HTTP link check failed.');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const {
    totalLinks,
    internalCount,
    externalCount,
    nofollowCount,
    sponsoredCount = 0,
    untaggedAffiliateCount = 0,
    affiliateCount,
    anchorBreakdown,
    affiliateNetworksDetected,
    links,
  } = linkAudit;

  const computedUntaggedCount =
    untaggedAffiliateCount > 0
      ? untaggedAffiliateCount
      : links.filter((l) => l.isAffiliate && !l.isSponsored && !l.isNofollow).length;

  const currentList = links.filter((l) => {
    if (activeFilter === 'affiliate') return l.isAffiliate;
    if (activeFilter === 'untagged') return l.isAffiliate && !l.isSponsored && !l.isNofollow;
    if (activeFilter === 'keyword') return l.anchorCategory === 'Keyword-Rich';
    if (activeFilter === 'branded') return l.anchorCategory === 'Branded';
    if (activeFilter === 'generic') return l.anchorCategory === 'Generic';
    return true;
  });

  const filteredList = currentList.filter(
    (l) =>
      l.href.toLowerCase().includes(searchTerm.toLowerCase()) ||
      l.text.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const intPct = totalLinks > 0 ? Math.round((internalCount / totalLinks) * 100) : 0;
  const extPct = totalLinks > 0 ? 100 - intPct : 0;

  return (
    <div className="space-y-6">
      {/* Visual Segmented Link Ratio Bar (Internal + External = 100%) */}
      {totalLinks > 0 && (
        <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.08] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-slate-800 dark:text-gray-200 flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-emerald-500" />
              Link Ratio Distribution
            </span>
            <div className="flex items-center gap-3 text-[10px] font-mono">
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Internal ({intPct}%)
              </span>
              <span className="flex items-center gap-1 text-cyan-600 dark:text-cyan-400 font-semibold">
                <span className="w-2 h-2 rounded-full bg-cyan-500" />
                External ({extPct}%)
              </span>
              {affiliateCount > 0 && (
                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                  <ShoppingBag className="w-3 h-3" />
                  {affiliateCount} Affiliate
                </span>
              )}
            </div>
          </div>
          <div className="h-2.5 w-full bg-slate-200 dark:bg-white/10 rounded-full overflow-hidden flex">
            <div
              className="h-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${intPct}%` }}
              title={`Internal: ${internalCount} (${intPct}%)`}
            />
            <div
              className="h-full bg-cyan-500 transition-all duration-500"
              style={{ width: `${extPct}%` }}
              title={`External: ${externalCount} (${extPct}%)`}
            />
          </div>
        </div>
      )}

      {/* Google rel="sponsored" Compliance Banner */}
      {affiliateCount > 0 && (
        <div
          className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            computedUntaggedCount > 0
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-900 dark:text-rose-200'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
          }`}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            {computedUntaggedCount > 0 ? (
              <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <span>
              {computedUntaggedCount > 0 ? (
                <>
                  <strong>Compliance Warning:</strong> {computedUntaggedCount} of {affiliateCount} affiliate{' '}
                  {affiliateCount === 1 ? 'link is' : 'links are'} missing{' '}
                  <code className="font-mono font-semibold">rel=&quot;sponsored&quot;</code> or{' '}
                  <code className="font-mono font-semibold">rel=&quot;nofollow&quot;</code>.
                </>
              ) : (
                <>
                  <strong>Compliant:</strong> All {affiliateCount} detected affiliate links carry{' '}
                  <code className="font-mono font-semibold">rel=&quot;sponsored&quot;</code> or{' '}
                  <code className="font-mono font-semibold">rel=&quot;nofollow&quot;</code>.
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] shrink-0">
            <span className="px-2 py-0.5 rounded bg-white/70 dark:bg-black/20 border border-current/15">
              sponsored: {sponsoredCount}
            </span>
            <span className="px-2 py-0.5 rounded bg-white/70 dark:bg-black/20 border border-current/15">
              nofollow: {nofollowCount}
            </span>
          </div>
        </div>
      )}

      {/* Metric Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400">Total Links</div>
          <div className="text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-1 tabular-nums">{totalLinks}</div>
          <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono tabular-nums">
            {internalCount} Internal / {externalCount} External
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1">
            <ShoppingBag className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Affiliate Links</span>
          </div>
          <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">{affiliateCount}</div>
          <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono tabular-nums">
            {affiliateNetworksDetected.length} networks &bull; {computedUntaggedCount} untagged
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400">Keyword-Rich Anchors</div>
          <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {anchorBreakdown.keywordRichCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono tabular-nums">
            {totalLinks > 0 ? Math.round((anchorBreakdown.keywordRichCount / totalLinks) * 100) : 0}% of total
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400">Generic Anchors</div>
          <div className="text-xl font-extrabold text-cyan-600 dark:text-cyan-400 mt-1 tabular-nums">
            {anchorBreakdown.genericCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono tabular-nums">
            {anchorBreakdown.brandedCount} Branded Anchors
          </div>
        </div>
      </div>

      {/* Detected Affiliate Networks Badges */}
      {affiliateNetworksDetected.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <div className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <ShoppingBag className="w-4 h-4" />
            <span>Monetization Footprint: Detected {affiliateNetworksDetected.length} Affiliate Network(s)</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            {affiliateNetworksDetected.map((net, idx) => (
              <span
                key={idx}
                className="px-3 py-1 rounded-lg bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>{net}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Filter Tabs & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto">
          <button
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'all'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm shadow-emerald-500/20'
                : 'bg-white dark:bg-white/5 text-slate-700 dark:text-gray-300'
            }`}
          >
            All Links ({totalLinks})
          </button>

          <button
            onClick={() => setActiveFilter('affiliate')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer shrink-0 ${
              activeFilter === 'affiliate'
                ? 'bg-amber-500 text-black font-bold shadow-md shadow-amber-500/20'
                : 'bg-white dark:bg-white/5 text-slate-700 dark:text-gray-300'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Affiliate ({affiliateCount})</span>
          </button>

          {computedUntaggedCount > 0 && (
            <button
              onClick={() => setActiveFilter('untagged')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer shrink-0 ${
                activeFilter === 'untagged'
                  ? 'bg-rose-500 text-white font-bold shadow-md shadow-rose-500/20'
                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Untagged ({computedUntaggedCount})</span>
            </button>
          )}

          <button
            onClick={() => setActiveFilter('keyword')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'keyword'
                ? 'bg-emerald-500 text-black font-bold shadow-md shadow-emerald-500/20'
                : 'bg-white dark:bg-white/5 text-slate-700 dark:text-gray-300'
            }`}
          >
            Keyword-Rich ({anchorBreakdown.keywordRichCount})
          </button>

          <button
            onClick={() => setActiveFilter('branded')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'branded'
                ? 'bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20'
                : 'bg-white dark:bg-white/5 text-slate-700 dark:text-gray-300'
            }`}
          >
            Branded ({anchorBreakdown.brandedCount})
          </button>

          <button
            onClick={() => setActiveFilter('generic')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeFilter === 'generic'
                ? 'bg-emerald-500 text-slate-950 font-bold shadow-sm shadow-emerald-500/20'
                : 'bg-white dark:bg-white/5 text-slate-700 dark:text-gray-300'
            }`}
          >
            Generic ({anchorBreakdown.genericCount})
          </button>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
          <button
            type="button"
            onClick={handleCheckBrokenLinks}
            disabled={isCheckingStatus || links.length === 0}
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            {isCheckingStatus ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
            <span>{isCheckingStatus ? 'Checking HTTP Status...' : 'Verify Broken Links (Live)'}</span>
          </button>

          <input
            type="text"
            placeholder="Filter link URL or anchor..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl text-xs glass-input focus:outline-none shadow-sm"
          />
        </div>
      </div>

      {linkCheckError && (
        <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-700 dark:text-rose-300">
          {linkCheckError}
        </div>
      )}

      {linkCheckSummary && (
        <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.08] text-xs flex flex-wrap items-center gap-3">
          <span className="font-semibold text-slate-800 dark:text-slate-100">
            Live HTTP Check ({linkCheckSummary.checked} URLs):
          </span>
          <span className="font-mono text-emerald-700 dark:text-emerald-400">
            {linkCheckSummary.checked - linkCheckSummary.broken - linkCheckSummary.redirects} OK
          </span>
          <span className="font-mono text-amber-700 dark:text-amber-400">
            {linkCheckSummary.redirects} Redirects
          </span>
          <span className="font-mono font-bold text-rose-700 dark:text-rose-400">
            {linkCheckSummary.broken} Broken (4xx/5xx/Error)
          </span>
        </div>
      )}

      {/* Enhanced Links Table */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-slate-900/40 max-h-80 overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/90 dark:bg-white/[0.03] text-slate-600 dark:text-slate-400 font-semibold uppercase tracking-wider sticky top-0 backdrop-blur-md z-10">
              <th className="py-3 px-4">Link URL</th>
              <th className="py-3 px-4">Anchor Text</th>
              <th className="py-3 px-4 text-center">Anchor Type</th>
              <th className="py-3 px-4 text-center">Monetization</th>
              <th className="py-3 px-4 text-center">rel Attribute</th>
              <th className="py-3 px-4 text-center">HTTP Status</th>
              <th className="py-3 px-4 text-center">Scope</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-white/5 text-slate-800 dark:text-gray-200 font-sans">
            {filteredList.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-gray-500">
                  No matching links found for this selection.
                </td>
              </tr>
            ) : (
              (showAll ? filteredList : filteredList.slice(0, 50)).map((l, idx) => {
                const isUntaggedAffiliate = l.isAffiliate && !l.isSponsored && !l.isNofollow;
                const statusInfo = linkStatuses[l.href];
                return (
                  <tr key={idx} className="hover:bg-slate-200/50 dark:hover:bg-white/5 transition-all">
                    <td className="py-2.5 px-4 font-mono max-w-xs truncate">
                      <a
                        href={l.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-cyan-600 dark:text-cyan-400 hover:underline inline-flex items-center gap-1 max-w-full truncate"
                        title={l.href}
                      >
                        <span className="truncate">{l.href}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                      </a>
                    </td>

                    <td className="py-2.5 px-4 text-slate-800 dark:text-slate-100 max-w-xs truncate font-medium">
                      {l.text || <span className="text-slate-400 dark:text-gray-500 italic">(No text anchor)</span>}
                    </td>

                    <td className="py-2.5 px-4 text-center font-mono">
                      {statusInfo ? (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            statusInfo.isBroken
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                              : statusInfo.isRedirect
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          }`}
                          title={statusInfo.error || (statusInfo.finalUrl ? `-> ${statusInfo.finalUrl}` : undefined)}
                        >
                          {statusInfo.statusCode > 0 ? statusInfo.statusCode : 'ERR'}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500 text-[10px]">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          l.anchorCategory === 'Keyword-Rich'
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                            : l.anchorCategory === 'Branded'
                            ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                            : 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                        }`}
                      >
                        {l.anchorCategory}
                      </span>
                    </td>

                    <td className="py-2.5 px-4 text-center font-mono">
                      {l.isAffiliate ? (
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 text-[10px] font-bold inline-flex items-center gap-1">
                          <ShoppingBag className="w-3 h-3" />
                          <span>{l.affiliateNetwork || 'AFFILIATE'}</span>
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500 text-[10px]">Standard</span>
                      )}
                    </td>

                    <td className="py-2.5 px-4 text-center font-mono">
                      {l.isSponsored ? (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                          sponsored
                        </span>
                      ) : l.isNofollow ? (
                        <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 text-[10px] font-bold">
                          nofollow
                        </span>
                      ) : isUntaggedAffiliate ? (
                        <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 text-[10px] font-bold inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{l.isUgc ? 'Missing sponsored (ugc)' : 'Missing sponsored'}</span>
                        </span>
                      ) : l.isUgc ? (
                        <span className="px-2 py-0.5 rounded bg-slate-500/20 text-slate-700 dark:text-slate-300 border border-slate-500/30 text-[10px] font-bold">
                          ugc
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500 text-[10px]">dofollow</span>
                      )}
                    </td>

                    <td className="py-2.5 px-4 text-center font-mono">
                      {statusInfo ? (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            statusInfo.isBroken
                              ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                              : statusInfo.isRedirect
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          }`}
                          title={statusInfo.error || (statusInfo.finalUrl ? `-> ${statusInfo.finalUrl}` : undefined)}
                        >
                          {statusInfo.statusCode > 0 ? statusInfo.statusCode : 'ERR'}
                        </span>
                      ) : (
                        <span className="text-slate-400 dark:text-gray-500 text-[10px]">—</span>
                      )}
                    </td>

                    <td className="py-2.5 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          l.isExternal
                            ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30'
                            : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {l.isExternal ? 'EXTERNAL' : 'INTERNAL'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {filteredList.length > 50 && (
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <span className="font-mono">
            Showing {showAll ? filteredList.length : 50} of {filteredList.length} matching links
          </span>
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 transition-colors cursor-pointer"
          >
            {showAll ? 'Show first 50' : `Show all (${filteredList.length})`}
          </button>
        </div>
      )}
    </div>
  );
};
