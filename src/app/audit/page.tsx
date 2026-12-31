'use client';

import React, { useState, useEffect, Suspense, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { CompetitorWorkspace } from '@/components/CompetitorWorkspace';
import { AuditSkeleton } from '@/components/AuditSkeleton';
import { BatchAuditResponse, SinglePageAudit, KeywordGapAnalysis, AuditWorkspaceMode, SerpPaaItem } from '@/types/seo';
import { analyzeKeywordGaps } from '@/lib/keyword-gap';
import { triggerToolExecutionFeedback } from '@/lib/feedback-trigger';
import { autoCaptureSnapshot } from '@/lib/audit-snapshot-manager';
import { normalizeUrl, isValidUrl, canonicalizeAuditUrl, urlsMatch } from '@/lib/url-utils';
import {
  Search,
  Plus,
  Trash2,
  Zap,
  AlertCircle,
  Sparkles,
  ChevronRight,
  SlidersHorizontal,
  RotateCcw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  FileEdit,
  RefreshCw,
} from 'lucide-react';

const ACTIVE_AUDIT_STORAGE_KEY = 'analyzeserp_active_audit_session';

interface PersistedAuditSession {
  urls: string[];
  targetKeyword: string;
  auditMode?: AuditWorkspaceMode;
  gl?: string;
  auditResponse: BatchAuditResponse;
  keywordGapAnalysis: KeywordGapAnalysis | null;
  savedAt: number;
}

function AuditWorkspaceClient() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [urls, setUrls] = useState<string[]>(['', '']);
  const [targetKeyword, setTargetKeyword] = useState<string>('');
  const [blueprintYourUrl, setBlueprintYourUrl] = useState<string>('');
  const [blueprintYourUrlError, setBlueprintYourUrlError] = useState<string | null>(null);
  const [peopleAlsoAsk, setPeopleAlsoAsk] = useState<SerpPaaItem[]>([]);
  const [restoredMode, setRestoredMode] = useState<AuditWorkspaceMode | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [auditResponse, setAuditResponse] = useState<BatchAuditResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<number, string>>({});
  const [isEditDockOpen, setIsEditDockOpen] = useState(false);
  const lastQueryKeyRef = useRef<string | null>(null);
  const [viewingSnapshotInfo, setViewingSnapshotInfo] = useState<{
    id: string | number;
    label: string;
    date: string;
  } | null>(null);

  const paramMode: AuditWorkspaceMode | null =
    searchParams.get('mode') === 'blueprint'
      ? 'blueprint'
      : searchParams.get('urls')
      ? 'compare'
      : null;
  const auditMode: AuditWorkspaceMode = paramMode || restoredMode || 'compare';
  const queryGl = searchParams.get('gl') || 'us';

  // Parse URLs from query parameter (comma-separated)
  const getQueryUrls = useCallback((): string[] => {
    const rawUrls = searchParams.get('urls');
    if (!rawUrls) return [];
    return rawUrls
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
  }, [searchParams]);

  const queryKeyword = searchParams.get('keyword') || '';

  // Silently hydrate cached Google People Also Ask questions for this keyword (0 SERP credits)
  useEffect(() => {
    const kw = (queryKeyword || targetKeyword).trim();
    if (!kw) {
      setPeopleAlsoAsk([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/serp?keyword=${encodeURIComponent(kw)}&gl=${encodeURIComponent(queryGl)}&cacheOnly=1`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.peopleAlsoAsk)) {
          setPeopleAlsoAsk(data.peopleAlsoAsk);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [queryKeyword, targetKeyword, queryGl]);

  const getQueryRanks = useCallback((): (number | null)[] => {
    const rawRanks = searchParams.get('ranks');
    if (!rawRanks) return [];
    return rawRanks.split(',').map((r) => {
      const n = Number(r.trim());
      return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
    });
  }, [searchParams]);

  // Core audit execution function
  const runAudit = useCallback(
    async (
      urlsToAudit: string[],
      keyword: string = '',
      forceRefresh: boolean = false,
      ranks?: (number | null)[],
      explicitMode?: AuditWorkspaceMode
    ) => {
      const effectiveMode: AuditWorkspaceMode = explicitMode || auditMode;
      const rawUrls = urlsToAudit.map((u) => u.trim()).filter(Boolean);
      if (rawUrls.length === 0) {
        setErrorMsg('Please enter at least 1 valid URL to run the audit.');
        return;
      }

      const invalidList: string[] = [];
      const normalizedUrls: string[] = [];
      for (const u of rawUrls) {
        if (!isValidUrl(u)) {
          invalidList.push(u);
        } else {
          normalizedUrls.push(canonicalizeAuditUrl(u));
        }
      }

      if (invalidList.length > 0) {
        setErrorMsg(`Invalid URL format: "${invalidList[0]}". Please enter a valid web domain or URL (e.g. example.com or https://example.com).`);
        return;
      }

      setIsAuditing(true);
      setErrorMsg(null);
      setViewingSnapshotInfo(null);

      try {
        const res = await fetch('/api/audit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            urls: normalizedUrls,
            keyword: keyword.trim() || undefined,
            forceRefresh,
            ranks: ranks && ranks.length > 0 ? ranks : undefined,
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Server error running competitor audit.');
        }

        const data: BatchAuditResponse = await res.json();
        setAuditResponse(data);
        setIsEditDockOpen(false);

        const successfulAudits = data.results.filter((r) => r.status === 'success');
        let gapAnalysis: KeywordGapAnalysis | null = null;
        if (successfulAudits.length >= 2) {
          gapAnalysis = analyzeKeywordGaps(successfulAudits, undefined, keyword.trim() || undefined);
        }

        // Persist session
        try {
          const sessionPayload: PersistedAuditSession = {
            urls: normalizedUrls,
            targetKeyword: keyword.trim(),
            auditMode: effectiveMode,
            gl: queryGl,
            auditResponse: data,
            keywordGapAnalysis: gapAnalysis,
            savedAt: Date.now(),
          };
          localStorage.setItem(ACTIVE_AUDIT_STORAGE_KEY, JSON.stringify(sessionPayload));

          // Auto-capture baseline snapshot for target URL (only in compare mode, not blueprint mode)
          if (successfulAudits.length > 0 && effectiveMode !== 'blueprint') {
            autoCaptureSnapshot(successfulAudits[0], keyword.trim());
          }
        } catch (e) {}

        triggerToolExecutionFeedback();
      } catch (err: any) {
        console.error('[Audit] Failed to execute competitor audit:', err);
        setErrorMsg(err.message || 'Failed to complete competitor audit. Please retry.');
      } finally {
        setIsAuditing(false);
      }
    },
    [auditMode, queryGl]
  );

  // Dynamic client document title based on active audit URLs
  useEffect(() => {
    const validUrls = urls.map((u) => u.trim()).filter(Boolean);
    if (validUrls.length > 1) {
      const displayUrls = validUrls.map((u) => {
        try {
          return new URL(normalizeUrl(u)).hostname.replace(/^www\./, '');
        } catch {
          return u;
        }
      });
      document.title = `Audit: ${displayUrls.join(' vs ')} | AnalyzeSERP`;
    } else if (validUrls.length === 1) {
      try {
        const host = new URL(normalizeUrl(validUrls[0])).hostname.replace(/^www\./, '');
        document.title = `Audit: ${host} | AnalyzeSERP`;
      } catch {
        document.title = `Audit: ${validUrls[0]} | AnalyzeSERP`;
      }
    } else {
      document.title = 'Competitor SEO Audit Report | AnalyzeSERP';
    }
  }, [urls]);

  // Initialize or sync from Query Params / LocalStorage on mount and Back/Forward navigation
  useEffect(() => {
    const currentQueryKey = searchParams.toString();
    if (lastQueryKeyRef.current === currentQueryKey) return;
    lastQueryKeyRef.current = currentQueryKey;

    const querySnapshotId = searchParams.get('snapshotId');
    if (querySnapshotId) {
      setIsAuditing(true);
      setErrorMsg(null);
      setViewingSnapshotInfo(null);
      fetch(`/api/audit/snapshots?id=${encodeURIComponent(querySnapshotId)}`)
        .then((res) => res.json())
        .then((json) => {
          if (json.success && (json.snapshot?.parsed?.results || json.snapshot?.parsed?.audit)) {
            const snap = json.snapshot.parsed;
            if (snap.results && Array.isArray(snap.results) && snap.results.length > 0) {
              // Version 2: Multi-URL Competitor Workspace restoration
              const restoredUrls =
                Array.isArray(snap.urls) && snap.urls.length > 0
                  ? snap.urls
                  : snap.results.map((r: SinglePageAudit) => r.url);
              setUrls(restoredUrls);
              setTargetKeyword(snap.targetKeyword || '');
              setAuditResponse({
                timestamp: new Date(snap.timestamp || Date.now()).toISOString(),
                totalUrls: snap.results.length,
                results: snap.results,
              });
            } else if (snap.audit) {
              // Legacy Version 1: Single-URL restoration
              setUrls([snap.url]);
              setTargetKeyword(snap.targetKeyword || '');
              setAuditResponse({
                timestamp: new Date(snap.timestamp || Date.now()).toISOString(),
                totalUrls: 1,
                results: [snap.audit],
              });
            }
            setViewingSnapshotInfo({
              id: json.snapshot.id,
              label: json.snapshot.label || 'Saved Snapshot',
              date: new Date(json.snapshot.created_at || Date.now()).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              }),
            });
          } else {
            setErrorMsg('Could not find or load the requested saved snapshot.');
          }
        })
        .catch(() => {
          setErrorMsg('Failed to restore saved snapshot from cloud database.');
        })
        .finally(() => setIsAuditing(false));
      return;
    }

    const queryUrls = getQueryUrls();
    const queryKw = queryKeyword.trim();

    if (queryUrls.length > 0) {
      const normalizedQueryUrls = queryUrls.map((u) => (isValidUrl(u) ? normalizeUrl(u) : u));
      const desiredMode: AuditWorkspaceMode =
        searchParams.get('mode') === 'blueprint' ? 'blueprint' : 'compare';
      setUrls(normalizedQueryUrls);
      setTargetKeyword(queryKw);
      setRestoredMode(desiredMode);
      setBlueprintYourUrl('');
      setBlueprintYourUrlError(null);
      setViewingSnapshotInfo(null);

      // Check if localStorage already has the exact same audit cached
      try {
        const savedSession = localStorage.getItem(ACTIVE_AUDIT_STORAGE_KEY);
        if (savedSession) {
          const parsed: PersistedAuditSession = JSON.parse(savedSession);
          const isSameUrls =
            parsed.urls.length === normalizedQueryUrls.length &&
            parsed.urls.every((u, i) => u === normalizedQueryUrls[i]);
          const isSameKeyword = (parsed.targetKeyword || '') === queryKw;
          const isSameMode = (parsed.auditMode || 'compare') === desiredMode;
          const isFresh = Date.now() - parsed.savedAt < 24 * 60 * 60 * 1000;

          if (isSameUrls && isSameKeyword && isSameMode && isFresh && parsed.auditResponse?.results?.length > 0) {
            setUrls(parsed.urls);
            setAuditResponse(parsed.auditResponse);
            return;
          }
        }
      } catch (e) {}

      // Otherwise, execute fresh audit
      const queryRanks = getQueryRanks();
      runAudit(normalizedQueryUrls, queryKw, false, queryRanks);
    } else {
      // No query params: check if active session exists in localStorage
      try {
        const savedSession = localStorage.getItem(ACTIVE_AUDIT_STORAGE_KEY);
        if (savedSession) {
          const parsed: PersistedAuditSession = JSON.parse(savedSession);
          if (parsed.auditResponse?.results?.length > 0 && parsed.urls?.length > 0) {
            setUrls(parsed.urls);
            setTargetKeyword(parsed.targetKeyword || '');
            setRestoredMode(parsed.auditMode || 'compare');
            setAuditResponse(parsed.auditResponse);
            return;
          }
        }
      } catch (e) {}
      setAuditResponse(null);
      setRestoredMode(null);
      setViewingSnapshotInfo(null);
    }
  }, [searchParams, getQueryUrls, getQueryRanks, queryKeyword, runAudit]);

  const handleUrlChange = (index: number, val: string) => {
    const updated = [...urls];
    updated[index] = val;
    setUrls(updated);
    if (fieldErrors[index]) {
      const updatedErrors = { ...fieldErrors };
      delete updatedErrors[index];
      setFieldErrors(updatedErrors);
    }
    if (errorMsg) {
      setErrorMsg(null);
    }
  };

  const handleUrlBlur = (index: number) => {
    const val = urls[index]?.trim();
    if (!val) return;
    if (isValidUrl(val)) {
      const normalized = normalizeUrl(val);
      if (normalized !== val) {
        const updated = [...urls];
        updated[index] = normalized;
        setUrls(updated);
      }
      if (fieldErrors[index]) {
        const updatedErrors = { ...fieldErrors };
        delete updatedErrors[index];
        setFieldErrors(updatedErrors);
      }
    } else {
      setFieldErrors((prev) => ({
        ...prev,
        [index]: 'Invalid URL format (e.g. example.com or https://example.com)',
      }));
    }
  };

  const addUrlInput = () => {
    if (urls.length >= 5) {
      setErrorMsg('Public Beta supports up to 5 URLs per comparison run for optimal crawl performance.');
      return;
    }
    setUrls([...urls, '']);
  };

  const removeUrlInput = (index: number) => {
    if (urls.length <= 1) return;
    const updated = urls.filter((_, i) => i !== index);
    setUrls(updated);
    if (fieldErrors[index]) {
      const updatedErrors = { ...fieldErrors };
      delete updatedErrors[index];
      setFieldErrors(updatedErrors);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});
    setBlueprintYourUrlError(null);

    const trimmedBlueprintYourUrl = blueprintYourUrl.trim();
    if (auditMode === 'blueprint' && trimmedBlueprintYourUrl && !isValidUrl(trimmedBlueprintYourUrl)) {
      setBlueprintYourUrlError('Invalid URL (e.g. example.com or https://example.com)');
      setErrorMsg('Please enter a valid URL for your page or leave it blank.');
      return;
    }

    const trimmedUrls = urls.map((u) => u.trim());
    const newFieldErrors: Record<number, string> = {};

    // 1. Target URL (index 0) is mandatory only in compare mode
    if (auditMode !== 'blueprint' && !trimmedUrls[0]) {
      newFieldErrors[0] = 'Please enter your Target page URL.';
    }

    // 2. Validate URL formats
    const normalizedMap: Record<number, string> = {};
    trimmedUrls.forEach((u, idx) => {
      if (auditMode !== 'blueprint' && idx === 0 && !u) return;
      if (u) {
        if (!isValidUrl(u)) {
          newFieldErrors[idx] = 'Invalid URL (e.g. example.com or https://example.com)';
        } else {
          normalizedMap[idx] = normalizeUrl(u);
        }
      }
    });

    // 3. Validate Duplicates: Target vs Competitor
    const targetNormalized =
      auditMode === 'blueprint'
        ? trimmedBlueprintYourUrl
          ? canonicalizeAuditUrl(trimmedBlueprintYourUrl)
          : undefined
        : normalizedMap[0]
        ? canonicalizeAuditUrl(normalizedMap[0])
        : undefined;

    Object.entries(normalizedMap).forEach(([idxStr, normUrl]) => {
      const idx = Number(idxStr);
      const isCompetitorSlot = auditMode === 'blueprint' ? true : idx > 0;
      if (isCompetitorSlot && targetNormalized && urlsMatch(normUrl, targetNormalized)) {
        newFieldErrors[idx] = 'Competitor URL cannot be identical to Your Page URL.';
      }
    });

    // 4. Validate Duplicates: Competitor vs Competitor
    const seenCompetitors = new Map<string, number>();
    Object.entries(normalizedMap).forEach(([idxStr, normUrl]) => {
      const idx = Number(idxStr);
      const isCompetitorSlot = auditMode === 'blueprint' ? true : idx > 0;
      if (isCompetitorSlot) {
        const lower = canonicalizeAuditUrl(normUrl).replace(/\/+$/, '').toLowerCase();
        if (seenCompetitors.has(lower)) {
          newFieldErrors[idx] = `Duplicate competitor URL (already entered in Competitor #${seenCompetitors.get(lower)})`;
        } else {
          seenCompetitors.set(lower, auditMode === 'blueprint' ? idx + 1 : idx);
        }
      }
    });

    if (Object.keys(newFieldErrors).length > 0) {
      setFieldErrors(newFieldErrors);
      setErrorMsg('Please correct the highlighted URL fields before re-running the audit.');
      return;
    }

    const baseUrls = Object.values(normalizedMap).map((u) => canonicalizeAuditUrl(u));
    if (baseUrls.length === 0) {
      setErrorMsg('Please enter at least 1 valid URL to run the audit.');
      return;
    }

    const switchingToCompare = auditMode === 'blueprint' && Boolean(targetNormalized);
    const finalUrls = switchingToCompare
      ? [targetNormalized!, ...baseUrls].slice(0, 5)
      : baseUrls;
    const nextMode: AuditWorkspaceMode =
      auditMode === 'blueprint' && !targetNormalized ? 'blueprint' : 'compare';

    setUrls(finalUrls);
    setRestoredMode(nextMode);
    if (switchingToCompare) {
      setBlueprintYourUrl('');
    }

    const newQuery = new URLSearchParams();
    newQuery.set('urls', finalUrls.join(','));
    if (targetKeyword.trim()) {
      newQuery.set('keyword', targetKeyword.trim());
    }
    if (queryGl && queryGl !== 'us') {
      newQuery.set('gl', queryGl);
    }
    if (nextMode === 'blueprint') {
      newQuery.set('mode', 'blueprint');
    }
    lastQueryKeyRef.current = newQuery.toString();
    router.push(`/audit?${newQuery.toString()}`);

    runAudit(finalUrls, targetKeyword, false, undefined, nextMode);
  };

  const handleTrySample = () => {
    const sampleUrls = ['https://analyzeserp.com', 'https://vercel.com'];
    const sampleKw = 'seo competitor analysis tool';
    setUrls(sampleUrls);
    setTargetKeyword(sampleKw);
    setErrorMsg(null);
    const sampleQuery = new URLSearchParams();
    sampleQuery.set('urls', sampleUrls.join(','));
    sampleQuery.set('keyword', sampleKw);
    lastQueryKeyRef.current = sampleQuery.toString();
    router.push(`/audit?${sampleQuery.toString()}`);
    runAudit(sampleUrls, sampleKw);
  };

  const handleClearAndNew = () => {
    setAuditResponse(null);
    setViewingSnapshotInfo(null);
    setRestoredMode(null);
    setBlueprintYourUrl('');
    setBlueprintYourUrlError(null);
    setUrls(['', '']);
    setTargetKeyword('');
    setFieldErrors({});
    setErrorMsg(null);
    setIsEditDockOpen(false);
    lastQueryKeyRef.current = '';
    try {
      localStorage.removeItem(ACTIVE_AUDIT_STORAGE_KEY);
    } catch (e) {}
    router.replace('/audit');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-slate-900 dark:text-gray-100 selection:bg-emerald-500 selection:text-black transition-colors duration-200">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-7xl 2xl:max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 space-y-7">
        {/* Navigation Breadcrumb Bar with Action Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-white/[0.08] text-xs">
          <nav aria-label="Breadcrumbs" className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Link href="/" className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors">
              Home
            </Link>
            <ChevronRight className="size-3 text-slate-400" />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Competitor SEO Audit Report
            </span>
          </nav>

          {auditResponse && (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setIsEditDockOpen(!isEditDockOpen)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.02] dark:hover:bg-white/[0.05] text-slate-700 dark:text-slate-300 font-medium text-xs flex items-center gap-1.5 transition-all border border-slate-200/60 dark:border-white/[0.06] cursor-pointer"
              >
                <SlidersHorizontal className="size-3.5 text-emerald-500" />
                <span>{isEditDockOpen ? 'Close URL Editor' : 'Edit URLs'}</span>
                {isEditDockOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
              </button>

              <button
                type="button"
                onClick={handleClearAndNew}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.02] dark:hover:bg-white/[0.05] text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 text-xs font-medium flex items-center gap-1.5 transition-all border border-slate-200/60 dark:border-white/[0.06] cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>New Audit</span>
              </button>
            </div>
          )}
        </div>

        {/* Saved Snapshot Historical Notice Banner */}
        {viewingSnapshotInfo && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-slate-800 dark:text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="size-2 rounded-full bg-emerald-500 shrink-0" />
              <div className="min-w-0">
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  Viewing Historical Snapshot:
                </span>{' '}
                <span className="font-mono text-emerald-700 dark:text-emerald-300">
                  {viewingSnapshotInfo.label} ({viewingSnapshotInfo.date})
                </span>
                <span className="hidden md:inline ml-2 text-xs font-mono text-slate-500 dark:text-slate-400">
                  &bull; Instant Restoration &bull; 0 Quota Used
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => runAudit(urls, targetKeyword)}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer active:scale-98"
              >
                <RotateCcw className="size-3" />
                <span>Re-audit Live Webpage</span>
              </button>
              <Link
                href="/dashboard"
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 font-medium text-xs border border-slate-200/60 dark:border-white/[0.06] transition-all"
              >
                Dashboard
              </Link>
            </div>
          </div>
        )}

        {/* Collapsible Edit URLs Dock (when results exist or in error state) */}
        {isEditDockOpen && (auditResponse || errorMsg) && (
          <div className="p-6 sm:p-7 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-xs space-y-4 animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="size-4 text-emerald-500" />
                  <span>Edit Pages to Compare</span>
                </h3>
                <p className="text-[13px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Update your page or competitor URLs and run the check again.
                </p>
              </div>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3 pt-1">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                  <label htmlFor="audit-edit-keyword" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Target Keyword <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Helps check if your page covers the right topic
                  </span>
                </div>
                <input
                  id="audit-edit-keyword"
                  type="text"
                  placeholder="e.g. seo competitor analysis tool"
                  value={targetKeyword}
                  onChange={(e) => setTargetKeyword(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl glass-input text-xs"
                />
              </div>

              {auditMode === 'blueprint' && (
                <div className="p-3.5 rounded-xl bg-emerald-500/[0.06] border border-emerald-500/20 space-y-1.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <label htmlFor="audit-edit-blueprint-your-url" className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Add Your Page URL <span className="text-slate-500 dark:text-slate-400 font-normal">(optional &mdash; switches to Compare Mode)</span>
                    </label>
                  </div>
                  <input
                    id="audit-edit-blueprint-your-url"
                    type="text"
                    value={blueprintYourUrl}
                    onChange={(e) => {
                      setBlueprintYourUrl(e.target.value);
                      if (blueprintYourUrlError) setBlueprintYourUrlError(null);
                    }}
                    placeholder="https://yourdomain.com/your-page"
                    className={`w-full px-3 py-2 rounded-xl glass-input text-xs font-mono ${
                      blueprintYourUrlError ? 'border-red-500/80 focus:border-red-500 focus:ring-red-500' : ''
                    }`}
                  />
                  {blueprintYourUrlError && (
                    <p role="alert" className="text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-1.5 pl-1 pt-0.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{blueprintYourUrlError}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {auditMode === 'blueprint' ? 'Benchmarked Competitor URLs' : 'Pages to Compare'}{' '}
                  <span className="text-slate-400 font-normal">(up to 5)</span>
                </span>
                {urls.map((url, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 w-28 text-center shrink-0">
                        {auditMode === 'blueprint' ? `Competitor ${idx + 1}` : idx === 0 ? 'Your Page' : `Competitor ${idx}`}
                      </span>
                      <label htmlFor={`audit-edit-url-${idx}`} className="sr-only">
                        {idx === 0 ? 'Target Page URL' : `Competitor ${idx} Page URL`}
                      </label>
                      <input
                        id={`audit-edit-url-${idx}`}
                        type="text"
                        aria-label={idx === 0 ? 'Target Page URL' : `Competitor ${idx} Page URL`}
                        aria-invalid={Boolean(fieldErrors[idx])}
                        aria-describedby={fieldErrors[idx] ? `audit-field-error-${idx}` : undefined}
                        value={url}
                        onChange={(e) => handleUrlChange(idx, e.target.value)}
                        onBlur={() => handleUrlBlur(idx)}
                        placeholder={
                          idx === 0
                            ? 'https://yourdomain.com/landing-page'
                            : `https://competitor-${idx}.com/ranking-page`
                        }
                        className={`flex-1 px-3 py-2 rounded-xl glass-input text-xs font-mono ${
                          fieldErrors[idx]
                            ? 'border-red-500/80 dark:border-red-500/80 focus:border-red-500 focus:ring-1 focus:ring-red-500'
                            : ''
                        }`}
                      />
                      {urls.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeUrlInput(idx)}
                          aria-label={`Remove URL ${idx + 1}`}
                          className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-500/10 dark:text-slate-400 dark:hover:text-red-400 transition-colors shrink-0 cursor-pointer active:scale-95"
                          title={`Remove URL ${idx + 1}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                    {fieldErrors[idx] && (
                      <p
                        id={`audit-field-error-${idx}`}
                        role="alert"
                        className="text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-1.5 pl-1 pt-0.5"
                      >
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{fieldErrors[idx]}</span>
                      </p>
                    )}
                  </div>
                ))}
              </div>

              {errorMsg && (
                <div id="audit-edit-error-msg" role="alert" aria-live="polite" className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={addUrlInput}
                  disabled={urls.length >= 5}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 transition-all border border-slate-200 dark:border-white/10 disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  <span>Add URL</span>
                </button>

                <button
                  type="submit"
                  disabled={isAuditing}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-2 transition-all shadow-sm shadow-emerald-500/20 active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  {isAuditing ? (
                    <>
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>Re-Auditing...</span>
                    </>
                  ) : (
                    <>
                      <Search className="size-3.5" />
                      <span>Apply Changes &amp; Re-Analyze</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Global Audit Error Alert Banner when results exist */}
        {errorMsg && !isEditDockOpen && auditResponse && auditResponse.results.length > 0 && (
          <div role="alert" aria-live="polite" className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-400 flex items-center justify-between gap-3 animate-in fade-in duration-150">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="size-4 shrink-0 text-red-500 mt-0.5" />
              <span className="font-medium break-words leading-relaxed">{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setIsEditDockOpen(true)}
              className="px-2.5 py-1 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-700 dark:text-red-300 font-semibold text-xs shrink-0 transition-colors cursor-pointer"
            >
              Edit URLs
            </button>
          </div>
        )}

        {/* Audit Workspace or Loading or Error Recovery or Empty State */}
        {isAuditing ? (
          <div className="py-4">
            <AuditSkeleton urls={urls} targetKeyword={targetKeyword} />
          </div>
        ) : errorMsg && (!auditResponse || auditResponse.results.length === 0) ? (
          /* Actionable Error Recovery State */
          <div className="py-10 text-center space-y-6 max-w-xl mx-auto animate-in fade-in duration-200">
            <div className="size-14 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 flex items-center justify-center mx-auto shadow-xs">
              <AlertCircle className="size-7" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
                Couldn&apos;t Complete This Audit
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
                {errorMsg}
              </p>
            </div>

            {/* Diagnostic helper tips */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 text-left text-xs space-y-2 text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200 block text-xs">
                Quick things to check:
              </span>
              <ul className="list-disc list-inside space-y-1 text-xs text-slate-500 dark:text-slate-400">
                <li>Make sure the page opens normally in your browser without a login.</li>
                <li>Some sites block automated checks with security firewalls.</li>
                <li>Include the full address (e.g. <code className="font-mono text-emerald-600 dark:text-emerald-400">https://example.com</code>).</li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setIsEditDockOpen(true)}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm shadow-emerald-500/20 active:scale-95 cursor-pointer"
              >
                <FileEdit className="size-3.5" />
                <span>Edit URLs</span>
              </button>

              <button
                type="button"
                onClick={() => runAudit(urls, targetKeyword)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 font-medium text-xs flex items-center gap-1.5 transition-all border border-slate-200 dark:border-white/10 active:scale-95 cursor-pointer"
              >
                <RotateCcw className="size-3.5" />
                <span>Try Again</span>
              </button>

              <button
                type="button"
                onClick={handleTrySample}
                className="px-4 py-2 rounded-lg text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 font-medium text-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Sparkles className="size-3.5" />
                <span>Try a Sample Report</span>
              </button>
            </div>
          </div>
        ) : auditResponse && auditResponse.results.length > 0 ? (
          <CompetitorWorkspace
            results={auditResponse.results}
            targetUrl={
              auditMode === 'blueprint'
                ? undefined
                : canonicalizeAuditUrl(urls.map((u) => u.trim()).filter(Boolean)[0] || '') || undefined
            }
            targetKeyword={targetKeyword.trim() || undefined}
            urls={urls}
            auditMode={auditMode}
            peopleAlsoAsk={peopleAlsoAsk}
            initialOpenDiff={searchParams.get('openDiff') === 'true'}
            onStartNewAudit={handleClearAndNew}
            onEditUrls={() => setIsEditDockOpen((prev) => !prev)}
            onReRunAudit={() => runAudit(urls, targetKeyword, true)}
          />
        ) : (
          /* Empty State: Clean, Immediate Audit Form */
          <div className="py-6 sm:py-10 space-y-6 max-w-2xl mx-auto animate-in fade-in duration-200">
            <div className="text-center space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
                Compare Your Page Against Top Competitors
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">
                Enter your page URL and up to 4 competing pages to see what&apos;s missing and what to fix first.
              </p>
            </div>

            <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-xs space-y-4">
              <form onSubmit={handleFormSubmit} className="space-y-4">
                <div className="space-y-2.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Pages to Compare <span className="text-slate-400 font-normal">(add 1–4 competitors, or just your page)</span>
                  </span>
                  {urls.map((url, idx) => (
                    <div key={idx} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-600 dark:text-slate-300 w-28 text-center shrink-0">
                          {idx === 0 ? 'Your Page' : `Competitor ${idx}`}
                        </span>
                        <label htmlFor={`audit-empty-url-${idx}`} className="sr-only">
                          {idx === 0 ? 'Your Page URL' : `Competitor ${idx} Page URL`}
                        </label>
                        <input
                          id={`audit-empty-url-${idx}`}
                          type="text"
                          aria-label={idx === 0 ? 'Your Page URL' : `Competitor ${idx} Page URL`}
                          aria-invalid={Boolean(fieldErrors[idx])}
                          aria-describedby={fieldErrors[idx] ? `audit-empty-field-error-${idx}` : undefined}
                          value={url}
                          onChange={(e) => handleUrlChange(idx, e.target.value)}
                          onBlur={() => handleUrlBlur(idx)}
                          placeholder={
                            idx === 0
                              ? 'https://yoursite.com/page'
                              : `https://competitor-${idx}.com/page`
                          }
                          className={`flex-1 px-3 py-2 rounded-xl glass-input text-xs font-mono ${
                            fieldErrors[idx]
                              ? 'border-red-500/80 dark:border-red-500/80 focus:border-red-500 focus:ring-1 focus:ring-red-500'
                              : ''
                          }`}
                        />
                        {urls.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeUrlInput(idx)}
                            aria-label={`Remove URL ${idx + 1}`}
                            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-500/10 dark:hover:text-red-400 transition-colors shrink-0 cursor-pointer"
                            title={`Remove URL ${idx + 1}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                      {fieldErrors[idx] && (
                        <p
                          id={`audit-empty-field-error-${idx}`}
                          role="alert"
                          className="text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-1.5 pl-1 pt-0.5"
                        >
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{fieldErrors[idx]}</span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                    <label htmlFor="audit-empty-keyword" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Target Keyword <span className="text-slate-400 font-normal">(optional)</span>
                    </label>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      The search phrase you want this page to rank for
                    </span>
                  </div>
                  <input
                    id="audit-empty-keyword"
                    type="text"
                    placeholder="e.g. seo competitor analysis tool"
                    value={targetKeyword}
                    onChange={(e) => setTargetKeyword(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl glass-input text-xs"
                  />
                </div>

                {errorMsg && (
                  <div role="alert" aria-live="polite" className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                    <AlertCircle className="size-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={addUrlInput}
                    disabled={urls.length >= 5}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1.5 transition-all border border-slate-200 dark:border-white/10 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    <span>Add Competitor</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTrySample}
                      className="px-2.5 py-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="size-3.5 text-emerald-500" />
                      <span>Try Sample</span>
                    </button>

                    <button
                      type="submit"
                      disabled={isAuditing}
                      className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm shadow-emerald-500/20 active:scale-95 cursor-pointer disabled:opacity-50"
                    >
                      <Search className="size-3.5" />
                      <span>Run Audit</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>

      <AuditWorkspaceFooter />
    </div>
  );
}

function AuditWorkspaceFooter() {
  const currentYear = new Date().getFullYear();
  return (
    <footer className="border-t border-slate-200/90 dark:border-white/10 py-5 px-4 sm:px-6 lg:px-8 text-xs text-slate-500 dark:text-gray-400 bg-white/80 dark:bg-slate-900/95 mt-12">
      <div className="max-w-7xl 2xl:max-w-[1536px] w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
        <div>
          &copy; {currentYear} <strong>AnalyzeSERP</strong> &bull; Competitor SEO Audit Workspace
        </div>
        <div className="flex items-center flex-wrap gap-4">
          <Link href="/privacy" className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors">
            Privacy
          </Link>
          <span className="text-slate-300 dark:text-slate-700">&bull;</span>
          <Link href="/terms" className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors">
            Terms
          </Link>
          <span className="text-slate-300 dark:text-slate-700">&bull;</span>
          <Link href="/changelog" className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors">
            Changelog
          </Link>
          <span className="text-slate-300 dark:text-slate-700">&bull;</span>
          <div className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>All Systems Operational</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function AuditPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col bg-[var(--bg-main)]">
          <Navbar />
          <main className="flex-1 max-w-7xl 2xl:max-w-[1536px] w-full mx-auto px-4 py-12">
            <AuditSkeleton />
          </main>
          <AuditWorkspaceFooter />
        </div>
      }
    >
      <AuditWorkspaceClient />
    </Suspense>
  );
}
