'use client';

import { TechnicalAudit, RobotsValidationResult } from '@/types/seo';
import type { SitemapAuditResult } from '@/lib/sitemap-validator';
import { Zap, Clock, FileCode, Layers, ShieldCheck, AlertTriangle, Check, Cpu, Code2, Lock, FileText, ExternalLink, CheckCircle2, XCircle, Info, Map } from 'lucide-react';
import { SEOExplanationTooltip } from '@/components/SEOExplanationTooltip';

interface TechnicalHealthCardProps {
  technicalAudit: TechnicalAudit;
  robotsValidation?: RobotsValidationResult;
  sitemapAudit?: SitemapAuditResult | null;
  canonicalUrl?: string;
  robotsDirective?: string;
  hasJsonLdSchema?: boolean;
}

export const TechnicalHealthCard: React.FC<TechnicalHealthCardProps> = ({
  technicalAudit,
  robotsValidation,
  sitemapAudit,
  canonicalUrl,
  robotsDirective,
  hasJsonLdSchema,
}) => {
  const {
    ttfbMs,
    totalDownloadTimeMs,
    htmlSizeKb,
    domNodeCount,
    maxDomDepth,
    inlineScriptCount,
    inlineScriptSizeKb,
    inlineStyleCount,
    inlineStyleSizeKb,
    externalScriptCount,
    externalStyleCount,
    hasViewportMeta,
    hasHttps,
    hasCharsetMeta,
    httpStatusCode,
    xRobotsTag,
    contentEncoding,
    hasHsts,
    hreflangTags = [],
    technicalScore,
    technicalGrade,
    warnings,
  } = technicalAudit;

  const isXRobotsBlocked = Boolean(xRobotsTag && /\b(?:noindex|none)\b/i.test(xRobotsTag));
  const isMetaBlocked = Boolean(robotsDirective && /\b(?:noindex|none)\b/i.test(robotsDirective));

  // Grade color
  const gradeColor =
    technicalScore >= 80
      ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
      : technicalScore >= 60
      ? 'text-amber-600 dark:text-amber-400 border-amber-500/40 bg-amber-500/10'
      : 'text-red-600 dark:text-red-400 border-red-500/40 bg-red-500/10';

  return (
    <div className="space-y-6">
      {/* Header Score Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className={`w-20 h-20 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0 shadow-md ${gradeColor}`}>
            <span className="text-2xl font-bold">{technicalScore}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">/ 100 Speed</span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider border ${gradeColor}`}>
                {technicalGrade}
              </span>
            </div>
            <h4 className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-1">Lightweight Technical Audit</h4>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              Zero-browser latency score measuring payload size, TTFB, DOM node density & script overhead.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-center shadow-sm">
            <div className="text-[10px] text-slate-500 dark:text-gray-400 uppercase font-semibold">TTFB Latency</div>
            <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">{ttfbMs}ms</div>
          </div>

          <div className="px-4 py-2 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-center shadow-sm">
            <div className="text-[10px] text-slate-500 dark:text-gray-400 uppercase font-semibold">HTML Size</div>
            <div className="text-sm font-extrabold text-cyan-600 dark:text-cyan-400 mt-0.5">{htmlSizeKb} kB</div>
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-between space-y-2">
          <div>
            <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
              <Clock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>TTFB Latency</span>
            </div>
            <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">{ttfbMs} <span className="text-xs font-normal text-slate-500 dark:text-gray-400">ms</span></div>
            <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono">Download: {totalDownloadTimeMs}ms</div>
          </div>
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/5 text-[10px] leading-snug">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Business Impact:</span>{' '}
            <span className="text-slate-500 dark:text-slate-400">
              {ttfbMs <= 300
                ? 'Fast server response: Keeps initial visitors from bouncing.'
                : ttfbMs <= 500
                ? 'Moderate latency: Minor delay before content starts rendering.'
                : 'High latency risk (>500ms): Sluggish server increases mobile bounce rate.'}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-between space-y-2">
          <div>
            <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
              <FileCode className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
              <span>HTML Payload Size</span>
            </div>
            <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">{htmlSizeKb} <span className="text-xs font-normal text-slate-500 dark:text-gray-400">kB</span></div>
            <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono">{htmlSizeKb < 100 ? 'Optimal Size' : 'Heavy Payload'}</div>
          </div>
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/5 text-[10px] leading-snug">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Business Impact:</span>{' '}
            <span className="text-slate-500 dark:text-slate-400">
              {htmlSizeKb < 100
                ? 'Lightweight payload: Downloads fast over mobile 4G/5G connections.'
                : 'Heavy page weight: Consumes visitor data and delays initial screen paint.'}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-between space-y-2">
          <div>
            <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
              <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>DOM Node Count</span>
            </div>
            <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">{domNodeCount} <span className="text-xs font-normal text-slate-500 dark:text-gray-400">nodes</span></div>
            <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono">Depth: {maxDomDepth} levels</div>
          </div>
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/5 text-[10px] leading-snug">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Business Impact:</span>{' '}
            <span className="text-slate-500 dark:text-slate-400">
              {domNodeCount <= 1000 && maxDomDepth <= 32
                ? 'Clean DOM structure: Smooth page scrolling with zero layout stutter.'
                : 'Heavy/deep DOM tree: Increases memory usage and hurts Core Web Vitals (INP).'}
            </span>
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08] flex flex-col justify-between space-y-2">
          <div>
            <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
              <Code2 className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span>Inline Script Overhead</span>
            </div>
            <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">{inlineScriptSizeKb} <span className="text-xs font-normal text-slate-500 dark:text-gray-400">kB</span></div>
            <div className="text-[10px] text-slate-500 dark:text-gray-400 mt-0.5 font-mono">{inlineScriptCount} inline scripts</div>
          </div>
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/5 text-[10px] leading-snug">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Business Impact:</span>{' '}
            <span className="text-slate-500 dark:text-slate-400">
              {inlineScriptSizeKb <= 50
                ? 'Unblocked parser: Browsers render headline text without script pause.'
                : 'Heavy inline scripts (>50kB): Delays initial parsing and interactivity.'}
            </span>
          </div>
        </div>
      </div>

      {/* Checklist & Directive Badges */}
      <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.08] space-y-3">
        <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
          Core Technical SEO Compliance Checklist
        </h5>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {hasHttps ? (
                <div className="p-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <Lock className="w-3.5 h-3.5" />
                </div>
              ) : (
                <div className="p-1 rounded bg-red-500/20 text-red-600 dark:text-red-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </div>
              )}
              <span className={hasHttps ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}>
                {hasHttps ? 'SSL / HTTPS Enabled' : 'Non-HTTPS (HTTP Only)'}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-gray-400 leading-tight">
              {hasHttps ? 'Protects data transactions and satisfies Google security standard.' : 'Triggers browser warnings, driving away potential leads.'}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {hasViewportMeta ? (
                <div className="p-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </div>
              ) : (
                <div className="p-1 rounded bg-red-500/20 text-red-600 dark:text-red-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </div>
              )}
              <span className={hasViewportMeta ? 'text-slate-800 dark:text-slate-100' : 'text-red-600 dark:text-red-400'}>
                {hasViewportMeta ? 'Mobile Viewport Tag' : 'Missing Viewport Meta'}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-gray-400 leading-tight">
              {hasViewportMeta ? 'Enables responsive layout across smartphone displays.' : 'Breaks mobile UI and risks mobile ranking penalties.'}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold">
              {hasCharsetMeta ? (
                <div className="p-1 rounded bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </div>
              ) : (
                <div className="p-1 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                </div>
              )}
              <span className="text-slate-800 dark:text-slate-100">
                {hasCharsetMeta ? 'UTF-8 Charset Tag' : 'Missing Charset Meta'}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-gray-400 leading-tight">
              {hasCharsetMeta ? 'Renders foreign characters and symbols without corruption.' : 'Risk of distorted text and symbol rendering on mobile.'}
            </p>
          </div>
        </div>
      </div>

      {/* Indexability & Asset Overhead Summary */}
      <div className="p-4 rounded-xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.08] space-y-3">
        <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
          Indexability &amp; Asset Overhead
        </h5>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2">
              <span>Canonical Tag</span>
              {canonicalUrl ? (
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                  Declared
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-bold">
                  Missing
                </span>
              )}
            </div>
            <p className="text-[10px] font-mono text-slate-500 dark:text-gray-400 truncate" title={canonicalUrl || 'No canonical link tag found'}>
              {canonicalUrl || 'Add <link rel="canonical"> to avoid duplicate URL indexing.'}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2">
              <span>Meta &amp; Header Robots</span>
              {isMetaBlocked || isXRobotsBlocked ? (
                <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-400 text-[10px] font-bold">
                  noindex
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                  Indexable
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500 dark:text-gray-400 leading-tight">
              Meta: <span className="font-mono">{robotsDirective || 'index, follow (default)'}</span>
              {xRobotsTag ? ` · Header: ${xRobotsTag}` : ''}
              {hasJsonLdSchema !== undefined && ` · JSON-LD: ${hasJsonLdSchema ? 'Present' : 'None'}`}
            </p>
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2">
              <span>Assets, Encoding &amp; Hreflang</span>
              <span className="font-mono text-[10px] text-cyan-600 dark:text-cyan-400 font-bold">
                {externalScriptCount} JS / {externalStyleCount} CSS
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-gray-400 leading-tight">
              Compression: <span className="font-mono">{contentEncoding || 'None/Unknown'}</span>
              {hasHsts !== undefined ? ` · HSTS: ${hasHsts ? 'On' : 'Off'}` : ''}
              {hreflangTags.length > 0 ? ` · Hreflang: ${hreflangTags.length}` : ''}
            </p>
          </div>
        </div>
      </div>

      {/* robots.txt Indexability Status */}
      {robotsValidation && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              <FileText className="w-4 h-4 text-cyan-500" />
              <span>robots.txt Crawlability Status</span>
              <SEOExplanationTooltip text="Evaluates live robots.txt directives for Googlebot & general crawlers to ensure search engine indexability." />
            </div>
            <a
              href={robotsValidation.robotsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1 font-mono"
            >
              <span>View robots.txt</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded text-xs font-extrabold uppercase flex items-center gap-1.5 ${
                  robotsValidation.status === 'ALLOWED'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30'
                    : robotsValidation.status === 'BLOCKED'
                    ? 'bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/30'
                    : 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-gray-300'
                }`}
              >
                {robotsValidation.status === 'ALLOWED' ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Allowed for Crawling</span>
                  </>
                ) : robotsValidation.status === 'BLOCKED' ? (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>Blocked by Disallow Rule</span>
                  </>
                ) : (
                  <>
                    <Info className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>No robots.txt (Allowed by Default)</span>
                  </>
                )}
              </span>

              {robotsValidation.matchedRule && (
                <span className="text-xs font-mono font-bold text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                  {robotsValidation.matchedRule}
                </span>
              )}
            </div>

            {robotsValidation.sitemaps.length > 0 && (
              <div className="text-[11px] font-mono text-slate-500 dark:text-gray-400">
                Sitemaps Found: <strong className="text-emerald-500">{robotsValidation.sitemaps.length}</strong>
              </div>
            )}
          </div>
        </div>
      )}

      {/* XML Sitemap Validation Summary */}
      {sitemapAudit && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              <Map className="w-4 h-4 text-emerald-500" />
              <span>XML Sitemap Validator</span>
            </div>
            {sitemapAudit.found && (
              <a
                href={sitemapAudit.sitemapUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 font-mono truncate max-w-[220px]"
              >
                <span className="truncate">{sitemapAudit.sitemapUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            )}
          </div>

          {sitemapAudit.found ? (
            <div className="space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-semibold">
                  {sitemapAudit.isIndex ? `Sitemap Index (${sitemapAudit.childSitemapsCount} child)` : 'URL Sitemap'}
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  <strong>{sitemapAudit.urlCount.toLocaleString()}</strong> URLs discovered
                </span>
                <span>&bull;</span>
                <span className="text-slate-600 dark:text-slate-400">
                  Sampled {sitemapAudit.sampleUrlsChecked}:{' '}
                  {sitemapAudit.brokenSampleUrls.length === 0 ? (
                    <strong className="text-emerald-600 dark:text-emerald-400">All 200/OK</strong>
                  ) : (
                    <strong className="text-rose-600 dark:text-rose-400">
                      {sitemapAudit.brokenSampleUrls.length} Broken
                    </strong>
                  )}
                </span>
              </div>
              {sitemapAudit.issues.length > 0 && (
                <ul className="space-y-1 pl-4 list-disc text-[11px] text-amber-700 dark:text-amber-300">
                  {sitemapAudit.issues.map((iss, i) => (
                    <li key={i}>{iss}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">
              {sitemapAudit.issues[0] || 'No reachable XML sitemap detected.'}
            </p>
          )}
        </div>
      )}

      {/* Technical Warnings & Recommendations */}
      {warnings.length > 0 && (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
          <div className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            <span>Technical Performance Alerts ({warnings.length})</span>
          </div>
          <ul className="space-y-1.5 pl-6 list-disc text-xs text-slate-700 dark:text-gray-300">
            {warnings.map((w, idx) => (
              <li key={idx} className="leading-relaxed">{w}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
