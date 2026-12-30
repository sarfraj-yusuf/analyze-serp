'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import {
  Search,
  Plus,
  Trash2,
  AlertCircle,
  Sparkles,
  Layers,
  ArrowRight,
  Clock,
  ChevronDown,
  Key,
  HelpCircle,
  BookOpen,
  ExternalLink,
  ListChecks,
  FileText,
  RotateCcw,
  RefreshCw,
  Check,
  Globe,
} from 'lucide-react';
import { CookieConsentBanner } from '@/components/CookieConsentBanner';
import { SpotlightCard } from '@/components/SpotlightCard';
import { SampleComparisonPreview } from '@/components/SampleComparisonPreview';
import { SerpCompetitorSelector } from '@/components/SerpCompetitorSelector';
import { normalizeUrl, isValidUrl } from '@/lib/url-utils';
import { SerpLookupPayload } from '@/types/seo';

const HOME_FAQS = [
  {
    question: 'How does AnalyzeSERP compare my page against competitors?',
    answer:
      'AnalyzeSERP crawls your target page and up to 4 competitor URLs in parallel, parses their live HTML, and compares keyword coverage, heading depth (H1–H6), search intent signals, schema markup, and technical speed side by side.',
  },
  {
    question: 'How does the keyword gap matrix find missing topics?',
    answer:
      'Our engine extracts 1-gram, 2-gram, and 3-gram phrases from clean body text across all audited pages, filters out UI boilerplate and brand noise, and highlights phrases repeated across ranking competitors that are missing or underused on your page.',
  },
  {
    question: 'Do I need an account or credit card to run an audit?',
    answer:
      'No signup or credit card is required to run competitor audits. Creating a free account unlocks cloud audit history, saved snapshots, and AI-assisted fix recommendations.',
  },
  {
    question: 'Can I export the audit as a content brief or client report?',
    answer:
      'Yes. You can copy or download a structured Markdown content outline (.md), CSV keyword gap matrix, or an unbranded White-Label PDF report customized with your agency name and notes.',
  },
  {
    question: 'What if I only want a quick single-page check instead of a competitor audit?',
    answer:
      'Visit our Free Tools hub (/tools) for 10 focused single-purpose utilities including Redirect Chain Tracer, SERP Snippet Simulator, Site Speed TTFB, Readability, and Contrast Studio.',
  },
];

const ProUpgradeModal = dynamic(
  () => import('@/components/ProUpgradeModal').then((mod) => mod.ProUpgradeModal),
  {
    ssr: false,
  }
);

const ACTIVE_AUDIT_STORAGE_KEY = 'analyzeserp_active_audit_session';

export default function Home() {
  const router = useRouter();
  const [inputMode, setInputMode] = useState<'keyword' | 'urls'>('keyword');

  // By Keyword mode state
  const [kwQuery, setKwQuery] = useState<string>('');
  const [kwCountry, setKwCountry] = useState<string>('us');
  const [kwYourUrl, setKwYourUrl] = useState<string>('');
  const [kwYourUrlError, setKwYourUrlError] = useState<string | null>(null);
  const [isFetchingSerp, setIsFetchingSerp] = useState<boolean>(false);
  const [serpData, setSerpData] = useState<(SerpLookupPayload & { cached?: boolean }) | null>(null);
  const [selectedSerpUrls, setSelectedSerpUrls] = useState<string[]>([]);
  const [serpQuota, setSerpQuota] = useState<{ remaining: number; limit: number; used: number } | null>(null);

  // By URLs mode state
  const [urls, setUrls] = useState<string[]>(['', '']);
  const [targetKeyword, setTargetKeyword] = useState<string>('');
  const [isKeywordExpanded, setIsKeywordExpanded] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasActiveAudit, setHasActiveAudit] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<number, string>>({});
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(0);
  const [isCooldownActive, setIsCooldownActive] = useState<boolean>(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  useEffect(() => {
    fetch('/api/serp')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.quota) {
          setSerpQuota(data.quota);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isCooldownActive && cooldownSeconds > 0) {
      timer = setInterval(() => {
        setCooldownSeconds((prev) => {
          if (prev <= 1) {
            setIsCooldownActive(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [isCooldownActive, cooldownSeconds]);

  useEffect(() => {
    // Check if an active audit session exists in localStorage for quick navigation
    try {
      const storedAudit = localStorage.getItem(ACTIVE_AUDIT_STORAGE_KEY);
      if (storedAudit) {
        const parsed = JSON.parse(storedAudit);
        const isFresh = Date.now() - (parsed.savedAt || 0) < 24 * 60 * 60 * 1000;
        if (isFresh && parsed.urls && parsed.urls.length > 0) {
          setHasActiveAudit(true);
        }
      }
    } catch (auditRestoreErr) {
      console.warn('[Storage] Failed to check active audit session:', auditRestoreErr);
    }
  }, []);

  const handleClearAudit = () => {
    setHasActiveAudit(false);
    setUrls(['', '']);
    setTargetKeyword('');
    setIsKeywordExpanded(false);
    setErrorMsg(null);
    setFieldErrors({});
    try {
      localStorage.removeItem(ACTIVE_AUDIT_STORAGE_KEY);
      localStorage.removeItem('analyzeserp_pending_ai_modal');
      localStorage.removeItem('analyzeserp_just_logged_in');
    } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addUrlInput = () => {
    if (urls.length >= 5) {
      setErrorMsg('Public Beta supports up to 5 URLs per comparison run for optimal crawl performance.');
      return;
    }
    setUrls([...urls, '']);
  };

  const removeUrlInput = (index: number) => {
    if (index === 0 || urls.length <= 2) return;
    const updated = urls.filter((_, i) => i !== index);
    setUrls(updated);
    if (fieldErrors[index]) {
      const updatedErrors = { ...fieldErrors };
      delete updatedErrors[index];
      setFieldErrors(updatedErrors);
    }
  };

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

  const handleTrySample = () => {
    const sampleUrls = ['https://analyzeserp.com', 'https://ahrefs.com/seo-checker'];
    const sampleKw = 'seo competitor analysis tool';
    router.push(`/audit?urls=${encodeURIComponent(sampleUrls.join(','))}&keyword=${encodeURIComponent(sampleKw)}`);
  };

  const handleToggleSerpUrl = (url: string) => {
    setSelectedSerpUrls((prev) => {
      if (prev.includes(url)) {
        return prev.filter((item) => item !== url);
      }
      if (prev.length >= 4) return prev;
      return [...prev, url];
    });
  };

  const handleKeywordLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setKwYourUrlError(null);

    const trimmedKw = kwQuery.trim();
    if (trimmedKw.length < 2) {
      setErrorMsg('Please enter a target keyword (at least 2 characters) to find top ranking competitors.');
      return;
    }

    const trimmedYourUrl = kwYourUrl.trim();
    if (trimmedYourUrl && !isValidUrl(trimmedYourUrl)) {
      setKwYourUrlError('Invalid URL format (e.g. https://yourdomain.com/page)');
      return;
    }

    // If SERP results are already loaded for this exact keyword & country, launch audit directly!
    if (
      serpData &&
      serpData.keyword.toLowerCase() === trimmedKw.toLowerCase() &&
      serpData.gl === kwCountry
    ) {
      if (selectedSerpUrls.length === 0) {
        setErrorMsg('Please select at least 1 competitor URL from the list above.');
        return;
      }

      setIsSubmitting(true);
      const rankMap = new Map(serpData.organic.map((item) => [item.link, item.position]));
      const queryParams = new URLSearchParams();
      if (trimmedYourUrl) {
        const normYour = normalizeUrl(trimmedYourUrl);
        const dedupedComps = selectedSerpUrls.filter(
          (u) => u.toLowerCase() !== normYour.toLowerCase()
        );
        const finalUrls = [normYour, ...dedupedComps].slice(0, 5);
        const finalRanks = finalUrls.map((u, idx) =>
          idx === 0 ? '' : String(rankMap.get(u) ?? '')
        );
        queryParams.set('urls', finalUrls.join(','));
        if (finalRanks.some(Boolean)) {
          queryParams.set('ranks', finalRanks.join(','));
        }
      } else {
        const finalUrls = selectedSerpUrls.slice(0, 4);
        const finalRanks = finalUrls.map((u) => String(rankMap.get(u) ?? ''));
        queryParams.set('urls', finalUrls.join(','));
        if (finalRanks.some(Boolean)) {
          queryParams.set('ranks', finalRanks.join(','));
        }
        queryParams.set('mode', 'blueprint');
      }
      queryParams.set('keyword', serpData.keyword);
      queryParams.set('gl', serpData.gl);
      router.push(`/audit?${queryParams.toString()}`);
      return;
    }

    setIsFetchingSerp(true);
    try {
      const res = await fetch('/api/serp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: trimmedKw, gl: kwCountry }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.quota) {
        setSerpQuota(data.quota);
      }
      if (!res.ok) {
        throw new Error(data.error || 'Could not fetch Google SERP results.');
      }

      const payload = data as SerpLookupPayload & { cached?: boolean };
      setSerpData(payload);

      // Auto-select up to 4 non-forum results (fall back to top organic if fewer non-forum)
      const nonForum = payload.organic.filter((r) => !r.isForumOrSocial).slice(0, 4);
      const defaultSelected =
        nonForum.length >= 2
          ? nonForum.map((r) => r.link)
          : payload.organic.slice(0, 4).map((r) => r.link);
      setSelectedSerpUrls(defaultSelected);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to fetch SERP competitors.');
    } finally {
      setIsFetchingSerp(false);
    }
  };

  const handleAuditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFieldErrors({});

    if (isCooldownActive && cooldownSeconds > 0) {
      setErrorMsg(`Anti-abuse cooldown active. Please wait ${cooldownSeconds}s before starting your next batch audit.`);
      return;
    }

    const trimmedUrls = urls.map((u) => u.trim());
    const newFieldErrors: Record<number, string> = {};

    // 1. Target URL (index 0) is mandatory
    if (!trimmedUrls[0]) {
      newFieldErrors[0] = 'Please enter your Target page URL.';
    }

    // 2. Competitor #1 (index 1) is mandatory for competitor benchmarking
    if (!trimmedUrls[1]) {
      newFieldErrors[1] = 'Please enter at least 1 competitor URL to benchmark against.';
    }

    // 3. Validate URL formats
    const normalizedMap: Record<number, string> = {};
    trimmedUrls.forEach((u, idx) => {
      if ((idx === 0 || idx === 1) && !u) return;
      if (u) {
        if (!isValidUrl(u)) {
          newFieldErrors[idx] = 'Invalid URL (e.g. example.com or https://example.com)';
        } else {
          normalizedMap[idx] = normalizeUrl(u);
        }
      }
    });

    // 4. Validate Duplicates: Target vs Competitor
    const targetNormalized = normalizedMap[0];
    Object.entries(normalizedMap).forEach(([idxStr, normUrl]) => {
      const idx = Number(idxStr);
      if (idx > 0 && targetNormalized && normUrl.toLowerCase() === targetNormalized.toLowerCase()) {
        newFieldErrors[idx] = 'Competitor URL cannot be identical to Target URL.';
      }
    });

    // 5. Validate Duplicates: Competitor vs Competitor
    const seenCompetitors = new Map<string, number>();
    Object.entries(normalizedMap).forEach(([idxStr, normUrl]) => {
      const idx = Number(idxStr);
      if (idx > 0) {
        const lower = normUrl.toLowerCase();
        if (seenCompetitors.has(lower)) {
          newFieldErrors[idx] = `Duplicate competitor URL (already entered in Competitor #${seenCompetitors.get(lower)})`;
        } else {
          seenCompetitors.set(lower, idx);
        }
      }
    });

    if (Object.keys(newFieldErrors).length > 0) {
      setFieldErrors(newFieldErrors);
      setErrorMsg('Please correct the highlighted URL fields before running the audit.');
      return;
    }

    const finalUrls = Object.values(normalizedMap);
    if (finalUrls.length < 2) {
      setErrorMsg('Please enter both your Target URL and at least 1 Competitor URL to run the comparison.');
      return;
    }

    setUrls(finalUrls);
    setIsSubmitting(true);
    const queryParams = new URLSearchParams();
    queryParams.set('urls', finalUrls.join(','));
    if (targetKeyword.trim()) {
      queryParams.set('keyword', targetKeyword.trim());
    }
    router.push(`/audit?${queryParams.toString()}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] selection:bg-emerald-500 selection:text-black transition-colors duration-200">
      <Navbar onOpenProModal={() => setIsProModalOpen(true)} />

      <main id="main-content" className="relative flex-1 max-w-7xl 2xl:max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-12 pb-12 space-y-10">
        {/* Precision CSS Grid + Soft Ambient Glow Backdrop (Zero 3D Bloat) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px] -z-10 overflow-hidden">
          <div className="hero-grid-backdrop absolute inset-0" />
          <div className="hero-ambient-glow absolute inset-0" />
        </div>

        {/* AnalyzeSERP Brand Hero */}
        <div className="text-center space-y-2.5 max-w-3xl mx-auto pt-2 pb-1">
          {process.env.NEXT_PUBLIC_SHOW_PRICING === 'true' ? (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 mb-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Public Beta: Free Multi-URL Audits &amp; PDF Reports</span>
              <span className="text-emerald-500/40">•</span>
              <button
                onClick={() => setIsProModalOpen(true)}
                className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
              >
                $19/mo Free
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 mb-0.5">
              <Layers className="w-3.5 h-3.5 text-emerald-500" />
              <span>Competitor SERP Gap &amp; On-Page Optimizer</span>
            </div>
          )}

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-800 dark:text-slate-100 [letter-spacing:-0.03em] leading-tight">
            Compare your page with top competitors
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl mx-auto">
            See why ranking pages beat yours &mdash; isolate missing keywords, heading gaps, and prioritized on-page fixes in ~30 seconds.
          </p>
        </div>

        {/* Cooldown Timer Card if guest batch quota used */}
        {isCooldownActive && cooldownSeconds > 0 && (
          <div className="glass-panel p-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 space-y-3 text-center animate-in fade-in max-w-2xl mx-auto shadow-sm">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
              <Clock className="w-4 h-4 text-amber-500 animate-spin" />
              <span>Guest Quota Cooldown Active</span>
            </div>
            <p role="status" className="text-xl font-bold text-slate-800 dark:text-slate-100">
              Next Audit Window Unlocks In:{' '}
              <span className="font-mono text-2xl text-amber-500 underline ml-2">
                {cooldownSeconds}s
              </span>
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
              {process.env.NEXT_PUBLIC_SHOW_PRICING === 'true' && (
                <><strong>AnalyzeSERP Pro ($19/mo value) is 100% free during public beta.</strong>{' '}</>
              )}
              While the timer counts down, feel free to submit feedback or test other utilities.
            </p>
          </div>
        )}

        {/* Audit Input Form Box */}
        <div id="hero-audit-dock" className="max-w-4xl mx-auto w-full scroll-mt-24">
          <div className="glass-panel hero-input-dock p-6 sm:p-8 rounded-2xl border border-slate-200/90 dark:border-white/10 space-y-5 shadow-xs">
            {/* Dock Top Utility Header + Input Mode Switch */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80 dark:border-white/[0.08]">
              <div className="inline-flex p-1 rounded-xl bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08]" role="tablist" aria-label="Audit input mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'keyword'}
                  onClick={() => {
                    setInputMode('keyword');
                    setErrorMsg(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    inputMode === 'keyword'
                      ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Key className="w-3.5 h-3.5 text-emerald-500" />
                  <span>By Keyword</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={inputMode === 'urls'}
                  onClick={() => {
                    setInputMode('urls');
                    setErrorMsg(null);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                    inputMode === 'urls'
                      ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  <span>By URLs</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                {inputMode === 'keyword' && serpQuota && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.06]">
                    <span>{serpQuota.remaining}/{serpQuota.limit} searches today</span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleTrySample}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors flex items-center gap-1.5 cursor-pointer py-1"
                  title="Auto-fill sample URLs to test competitor comparison"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Try Sample Audit</span>
                </button>
              </div>
            </div>

            {inputMode === 'keyword' ? (
              <form onSubmit={handleKeywordLookup} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  {/* Target Keyword */}
                  <div className="sm:col-span-9 space-y-1.5">
                    <label htmlFor="kw-mode-query" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Target Keyword
                    </label>
                    <input
                      id="kw-mode-query"
                      type="text"
                      placeholder="e.g. best crm for freelancers"
                      value={kwQuery}
                      onChange={(e) => {
                        setKwQuery(e.target.value);
                        if (serpData && e.target.value.trim().toLowerCase() !== serpData.keyword.toLowerCase()) {
                          setSerpData(null);
                          setSelectedSerpUrls([]);
                        }
                        if (errorMsg) setErrorMsg(null);
                      }}
                      className="w-full px-4 py-3 rounded-xl glass-input text-xs sm:text-sm focus:outline-none transition-all border-l-4 border-l-emerald-500 border border-slate-200 dark:border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Country Selector */}
                  <div className="sm:col-span-3 space-y-1.5">
                    <label htmlFor="kw-mode-country" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Search Region
                    </label>
                    <div className="relative">
                      <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        id="kw-mode-country"
                        value={kwCountry}
                        onChange={(e) => {
                          setKwCountry(e.target.value);
                          setSerpData(null);
                          setSelectedSerpUrls([]);
                        }}
                        className="w-full pl-8 pr-3 py-3 rounded-xl glass-input text-xs sm:text-sm focus:outline-none border border-slate-200 dark:border-white/10 focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="us">United States (US)</option>
                        <option value="in">India (IN)</option>
                        <option value="gb">United Kingdom (UK)</option>
                        <option value="ca">Canada (CA)</option>
                        <option value="au">Australia (AU)</option>
                        <option value="de">Germany (DE)</option>
                        <option value="sg">Singapore (SG)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Optional Your Page URL */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <label htmlFor="kw-mode-your-url" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Your Page URL <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Leave blank for a New Content Blueprint &amp; Starter Draft
                    </span>
                  </div>
                  <input
                    id="kw-mode-your-url"
                    type="text"
                    aria-invalid={Boolean(kwYourUrlError)}
                    placeholder="https://yourdomain.com/your-page (optional)"
                    value={kwYourUrl}
                    onChange={(e) => {
                      setKwYourUrl(e.target.value);
                      if (kwYourUrlError) setKwYourUrlError(null);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    onBlur={() => {
                      const val = kwYourUrl.trim();
                      if (!val) return;
                      if (isValidUrl(val)) {
                        setKwYourUrl(normalizeUrl(val));
                        setKwYourUrlError(null);
                      } else {
                        setKwYourUrlError('Invalid URL format (e.g. https://example.com/page)');
                      }
                    }}
                    className={`w-full px-4 py-3 rounded-xl glass-input text-xs sm:text-sm focus:outline-none font-mono transition-all border border-slate-200 dark:border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 ${
                      kwYourUrlError ? 'border-red-500/80 focus:border-red-500 focus:ring-red-500' : ''
                    }`}
                  />
                  {kwYourUrlError && (
                    <p role="alert" className="text-[11px] text-red-600 dark:text-red-400 font-medium flex items-center gap-1.5 pl-1 pt-0.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{kwYourUrlError}</span>
                    </p>
                  )}
                </div>

                {/* Inline SERP Selector once results arrive */}
                {serpData && (
                  <SerpCompetitorSelector
                    serpData={serpData}
                    selectedUrls={selectedSerpUrls}
                    onToggleUrl={handleToggleSerpUrl}
                    onReset={() => {
                      setSerpData(null);
                      setSelectedSerpUrls([]);
                    }}
                  />
                )}

                {errorMsg && (
                  <div id="audit-error" role="alert" aria-live="polite" className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setInputMode('urls');
                        setErrorMsg(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-red-500/25 text-[11px] font-semibold text-red-700 dark:text-red-300 cursor-pointer shrink-0"
                    >
                      Use By URLs
                    </button>
                  </div>
                )}

                {/* Action Button */}
                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={isFetchingSerp || isSubmitting}
                    className="w-full py-3.5 sm:py-4 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all duration-200 shadow-md shadow-emerald-500/20 hover:shadow-lg hover:shadow-emerald-500/30 active:scale-[0.99] cursor-pointer disabled:opacity-50 group"
                  >
                    {isFetchingSerp ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Finding Top Google Competitors...</span>
                      </>
                    ) : isSubmitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Opening Workspace...</span>
                      </>
                    ) : serpData ? (
                      <>
                        <Search className="w-4 h-4" />
                        <span>
                          {kwYourUrl.trim()
                            ? `Compare With Selected (${selectedSerpUrls.length})`
                            : `Generate Content Blueprint & Draft (${selectedSerpUrls.length} Rivals)`}
                        </span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4 transition-transform group-hover:scale-110" />
                        <span>Find Top Competitors</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                      </>
                    )}
                  </button>

                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 text-center font-medium">
                    No login required &bull; 5 free keyword searches/day &bull; Auto-discovers Top 10 Google competitors &amp; PAA
                  </p>
                </div>
              </form>
            ) : (
            <form onSubmit={handleAuditSubmit} className="space-y-4">
              <div className="space-y-3.5">
                {/* 1. Target URL (Your Page) */}
                <div className="space-y-1.5">
                  <label htmlFor="hero-url-input-0" className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Your Page URL
                  </label>
                  <div className="relative">
                    <input
                      id="hero-url-input-0"
                      type="text"
                      aria-label="Your Page URL"
                      aria-invalid={Boolean(fieldErrors[0])}
                      aria-describedby={fieldErrors[0] ? "hero-url-error-0" : undefined}
                      placeholder="https://yourdomain.com/your-page"
                      value={urls[0] || ''}
                      onChange={(e) => handleUrlChange(0, e.target.value)}
                      onBlur={() => handleUrlBlur(0)}
                      className={`w-full px-4 py-3 rounded-xl glass-input text-xs sm:text-sm focus:outline-none font-mono transition-all border-l-4 border-l-emerald-500 border border-slate-200 dark:border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 ${
                        fieldErrors[0]
                          ? 'border-red-500/80 dark:border-red-500/80 focus:border-red-500 focus:ring-1 focus:ring-red-500'
                          : ''
                      }`}
                    />
                  </div>
                  {fieldErrors[0] && (
                    <p
                      id="hero-url-error-0"
                      role="alert"
                      className="text-[11px] text-red-600 dark:text-red-400 font-medium flex items-center gap-1.5 pl-1 pt-0.5"
                    >
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{fieldErrors[0]}</span>
                    </p>
                  )}
                </div>

                {/* 2. Competitor URLs */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Competitor URLs
                    </span>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {urls.length - 1} of 4
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {urls.slice(1).map((url, sliceIdx) => {
                      const idx = sliceIdx + 1;
                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1">
                              <label htmlFor={`hero-url-input-${idx}`} className="sr-only">
                                {`Competitor ${idx} Page URL`}
                              </label>
                              <input
                                id={`hero-url-input-${idx}`}
                                type="text"
                                aria-label={`Competitor #${idx} Page URL`}
                                aria-invalid={Boolean(fieldErrors[idx])}
                                aria-describedby={fieldErrors[idx] ? `hero-url-error-${idx}` : undefined}
                                placeholder={
                                  idx === 1
                                    ? 'https://competitor.com/ranking-page'
                                    : `https://competitor-${idx}.com/ranking-page`
                                }
                                value={url}
                                onChange={(e) => handleUrlChange(idx, e.target.value)}
                                onBlur={() => handleUrlBlur(idx)}
                                className={`w-full px-4 py-3 rounded-xl glass-input text-xs sm:text-sm focus:outline-none font-mono transition-all border border-slate-200 dark:border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 ${
                                  fieldErrors[idx]
                                    ? 'border-red-500/80 dark:border-red-500/80 focus:border-red-500 focus:ring-1 focus:ring-red-500'
                                    : ''
                                }`}
                              />
                            </div>

                            {urls.length > 2 && (
                              <button
                                type="button"
                                onClick={() => removeUrlInput(idx)}
                                aria-label={`Remove Competitor ${idx}`}
                                className="min-w-[40px] h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-500/10 border border-transparent hover:border-red-500/20 transition-all cursor-pointer active:scale-95 shrink-0"
                                title={`Remove Competitor ${idx}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          {fieldErrors[idx] && (
                            <p
                              id={`hero-url-error-${idx}`}
                              role="alert"
                              className="text-[11px] text-red-600 dark:text-red-400 font-medium flex items-center gap-1.5 pl-1 pt-0.5"
                            >
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{fieldErrors[idx]}</span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Inline Action Triggers Directly Below Competitors */}
                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs">
                    {urls.length < 5 && (
                      <button
                        type="button"
                        onClick={addUrlInput}
                        className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 flex items-center gap-1.5 cursor-pointer py-0.5 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add another competitor URL (up to 4)</span>
                      </button>
                    )}

                    {!isKeywordExpanded && (
                      <button
                        type="button"
                        onClick={() => setIsKeywordExpanded(true)}
                        className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1.5 cursor-pointer py-0.5 transition-colors ml-auto sm:ml-0"
                      >
                        <Key className="w-3.5 h-3.5 text-slate-400" />
                        <span>+ Add target keyword (optional)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 3. Collapsible Focus Keyword */}
                {isKeywordExpanded && (
                  <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-1.5 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="target-keyword-input" className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-300">
                        <Key className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span>Target Keyword <span className="text-slate-400 font-normal">(Optional)</span></span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setTargetKeyword('');
                          setIsKeywordExpanded(false);
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      id="target-keyword-input"
                      type="text"
                      aria-label="Target search keyword or focus query"
                      placeholder="e.g. seo competitor audit"
                      value={targetKeyword}
                      onChange={(e) => setTargetKeyword(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl glass-input text-xs sm:text-sm focus:outline-none font-mono transition-all border border-slate-200 dark:border-white/10 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                )}
              </div>

              {errorMsg && (
                <div id="audit-error" role="alert" aria-live="polite" className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Full-Width Action Row */}
              <div className="space-y-2.5 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-3.5 sm:py-4 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all duration-200 shadow-md shadow-emerald-500/20 hover:shadow-lg hover:shadow-emerald-500/30 active:scale-[0.99] cursor-pointer disabled:opacity-50 group"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Opening Audit...</span>
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4 transition-transform group-hover:scale-110" />
                      <span>Start Free Audit</span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                    </>
                  )}
                </button>

                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 text-center font-medium">
                  No login required &bull; Results in ~30s &bull; Compare titles, headings, keywords &amp; speed
                </p>

                {hasActiveAudit && (
                  <div className="flex items-center justify-center gap-3 pt-1">
                    <Link
                      href="/audit"
                      className="px-3 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-emerald-500/20"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>View Active Audit</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleClearAudit}
                      className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-400 text-xs font-semibold flex items-center gap-1.5 transition-colors border border-slate-200 dark:border-white/10 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Clear Audit</span>
                    </button>
                  </div>
                )}
              </div>
            </form>
            )}
          </div>
        </div>

        {/* Immediate Static Sample Report Preview (spaced comfortably below input dock) */}
        <div className="pt-6 sm:pt-8">
          <SampleComparisonPreview onTrySample={handleTrySample} />
        </div>

        {/* Competitor SERP Intelligence Landing Content */}
        <div className="max-w-5xl mx-auto space-y-12 pt-10 border-t border-slate-200/80 dark:border-white/[0.08]">
            {/* Compact Audience & Value Strip */}
            <div className="px-4 py-3 rounded-xl glass-panel border border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Built for SEO Consultants, Content Teams &amp; SaaS Founders</span>
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">&bull;</span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Live HTML Parsing (Zero Hallucinations)</span>
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">&bull;</span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Markdown Brief &amp; White-Label PDF Export</span>
              </span>
            </div>

            {/* Core Capabilities (2x2 Grid aligned with /audit workspace) */}
            <section id="features" className="space-y-6 scroll-mt-24">
              <div className="space-y-2 text-center max-w-2xl mx-auto">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                  Everything You Get in Every Competitor Audit
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Clear gaps, prioritized actions, and exportable outlines — built directly from top-ranking competitor pages.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Pillar 1: Keyword & Topic Gaps */}
                <SpotlightCard
                  variant="emerald"
                  className="h-full"
                  innerClassName="p-5 sm:p-6 flex flex-col justify-start space-y-3 flex-1"
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/20 group-hover:scale-105 transition-transform">
                    <Key className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    Keyword &amp; Topic Gaps
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Compare 1-gram, 2-gram, and 3-gram usage across pages to pinpoint exact terms ranking competitors cover that your page misses.
                  </p>
                </SpotlightCard>

                {/* Pillar 2: Heading & Subtopic Blueprint */}
                <SpotlightCard
                  variant="cyan"
                  className="h-full"
                  innerClassName="p-5 sm:p-6 flex flex-col justify-start space-y-3 flex-1"
                >
                  <div className="w-9 h-9 rounded-xl bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 flex items-center justify-center border border-cyan-500/20 group-hover:scale-105 transition-transform">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 transition-colors">
                    Heading &amp; Subtopic Blueprint
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Inspect H1&ndash;H6 hierarchies, FAQ sections, and word count depth side by side so your page answers every expected user question.
                  </p>
                </SpotlightCard>

                {/* Pillar 3: Prioritized Action Roadmap */}
                <SpotlightCard
                  variant="emerald"
                  className="h-full"
                  innerClassName="p-5 sm:p-6 flex flex-col justify-start space-y-3 flex-1"
                >
                  <div className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center border border-violet-500/20 group-hover:scale-105 transition-transform">
                    <ListChecks className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    Prioritized Action Roadmap
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Skip generic 100-warning dumps. Get fixes sorted by Impact &times; Effort (&ldquo;Do First&rdquo;) plus a safeguard list of what is already working.
                  </p>
                </SpotlightCard>

                {/* Pillar 4: Content Outline & Client PDFs */}
                <SpotlightCard
                  variant="purple"
                  className="h-full"
                  innerClassName="p-5 sm:p-6 flex flex-col justify-start space-y-3 flex-1"
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/20 group-hover:scale-105 transition-transform">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                    Content Outline &amp; Client PDFs
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Turn audit findings into a ready-to-write Markdown brief, draft in the live scratchpad, or export unbranded White-Label PDF reports.
                  </p>
                </SpotlightCard>
              </div>
            </section>

            {/* Frequently Asked Questions (Accordion) */}
            <section className="space-y-6 max-w-4xl mx-auto">
              <div className="space-y-2 text-center">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-mono font-semibold uppercase tracking-wider bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-white/[0.08]">
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Common Questions</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                  Frequently Asked Questions
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Quick answers on competitor audits, keyword gap scoring, and exports.
                </p>
              </div>

              {/* FAQ Schema Script */}
              <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{
                  __html: JSON.stringify({
                    '@context': 'https://schema.org',
                    '@type': 'FAQPage',
                    mainEntity: HOME_FAQS.map((faq) => ({
                      '@type': 'Question',
                      name: faq.question,
                      acceptedAnswer: {
                        '@type': 'Answer',
                        text: faq.answer,
                      },
                    })),
                  }),
                }}
              />

              <div className="space-y-2.5">
                {HOME_FAQS.map((faq, index) => {
                  const isOpen = openFaqIndex === index;
                  return (
                    <div
                      key={index}
                      className={`rounded-xl border transition-colors duration-150 ${
                        isOpen
                          ? 'bg-slate-50/80 dark:bg-white/[0.03] border-slate-300 dark:border-white/15'
                          : 'bg-white dark:bg-slate-900/40 border-slate-200/80 dark:border-white/[0.06] hover:border-slate-300 dark:hover:border-white/10'
                      }`}
                    >
                      <button
                        onClick={() => toggleFaq(index)}
                        aria-controls={`faq-home-answer-${index}`}
                        aria-expanded={isOpen}
                        className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 font-semibold text-xs sm:text-sm text-slate-800 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-emerald-500' : ''
                          }`}
                        />
                      </button>

                      <div
                        id={`faq-home-answer-${index}`}
                        role="region"
                        aria-hidden={!isOpen}
                        className={`px-5 pb-4 pt-1 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-white/5 leading-relaxed ${
                          isOpen ? 'block' : 'hidden'
                        }`}
                      >
                        {faq.answer}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 4. Compact Free Utilities Hub Bridge (keeps Homepage laser-focused on Flagship) */}
            <section className="p-4 sm:p-5 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">
                  Single-Check Utilities
                </span>
                <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                  Need a quick isolated check instead of a full competitor audit?
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Run standalone tools for Redirect Chains, SERP Snippet Width, TTFB Speed, Readability, and Contrast Studio.
                </p>
              </div>
              <Link
                href="/tools"
                className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.05] dark:hover:bg-white/[0.1] text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 border border-slate-200/80 dark:border-white/10 transition-colors shrink-0 self-start sm:self-center"
              >
                <span>Browse Free Tools (10)</span>
                <ArrowRight className="w-3.5 h-3.5 text-emerald-500" />
              </Link>
            </section>
          </div>
      </main>

      <Footer />
      <ProUpgradeModal isOpen={isProModalOpen} onClose={() => setIsProModalOpen(false)} />
      <CookieConsentBanner />
    </div>
  );
}
