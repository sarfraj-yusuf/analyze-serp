'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MetaData } from '@/types/seo';
import {
  Monitor,
  Smartphone,
  Share2,
  Globe,
  RotateCcw,
  Check,
  AlertTriangle,
  Sparkles,
  Image as ImageIcon,
  Copy,
  Code2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { AiRewriteModal } from './AiRewriteModal';

interface SerpSocialSimulatorProps {
  meta?: MetaData;
  initialUrl?: string;
}

const DESKTOP_TITLE_MAX_PX = 600;
const MOBILE_TITLE_MAX_PX = 580;
const DESC_MAX_PX = 920;

function escapeHtmlAttr(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderHighlightedText(text: string, keyword: string): React.ReactNode {
  const trimmed = keyword.trim();
  if (!trimmed || !text) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const splitRegex = new RegExp(`(${escaped})`, 'gi');
  const lowerTrimmed = trimmed.toLowerCase();
  const parts = text.split(splitRegex);
  return parts.map((part, idx) =>
    part.toLowerCase() === lowerTrimmed ? (
      <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
        {part}
      </strong>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export const SerpSocialSimulator: React.FC<SerpSocialSimulatorProps> = ({ meta, initialUrl }) => {
  const defaultTitle = meta?.title || 'Example Page Title - Comprehensive On-Page SEO Guide';
  const defaultDesc =
    meta?.description ||
    'Learn how to optimize your title tags, meta descriptions, headings, and keyword density for higher search rankings.';
  const defaultUrl = initialUrl || 'https://example.com/blog/on-page-seo-guide';
  const defaultOgImage =
    meta?.ogImage || 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=1200&h=630&fit=crop';

  const [title, setTitle] = useState(defaultTitle);
  const [description, setDescription] = useState(defaultDesc);
  const [url, setUrl] = useState(defaultUrl);
  const [ogImage, setOgImage] = useState(defaultOgImage);
  const [highlightKeyword, setHighlightKeyword] = useState('');
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);

  const [isFetchingMeta, setIsFetchingMeta] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [copiedHtml, setCopiedHtml] = useState(false);

  const [activePlatform, setActivePlatform] = useState<'desktop' | 'mobile' | 'facebook' | 'twitter'>('desktop');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (meta) {
      setTitle(meta.title || defaultTitle);
      setDescription(meta.description || defaultDesc);
      if (meta.ogImage) setOgImage(meta.ogImage);
    }
    if (initialUrl) {
      setUrl(initialUrl);
    }
  }, [meta, initialUrl]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('analyzeserp_pending_ai_modal');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.type === 'rewrite') {
        if (parsed.timestamp && Date.now() - parsed.timestamp > 15 * 60 * 1000) {
          localStorage.removeItem('analyzeserp_pending_ai_modal');
          return;
        }
        localStorage.removeItem('analyzeserp_pending_ai_modal');
        if (parsed.currentTitle) setTitle(parsed.currentTitle);
        if (parsed.currentDescription) setDescription(parsed.currentDescription);
        setIsAiModalOpen(true);
      }
    } catch (err) {
      console.warn('[SerpSocialSimulator] Failed to restore pending AI rewrite modal:', err);
    }
  }, []);

  const measureTextPx = (text: string, font: string, fallbackPerChar: number): number => {
    if (!text) return 0;
    if (typeof document === 'undefined') {
      return Math.round(text.length * fallbackPerChar);
    }
    if (!canvasRef.current) {
      canvasRef.current = document.createElement('canvas');
    }
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return Math.round(text.length * fallbackPerChar);
    ctx.font = font;
    return Math.round(ctx.measureText(text).width);
  };

  const titlePixelWidth = useMemo(() => measureTextPx(title, '20px Arial, sans-serif', 9.6), [title]);
  const descPixelWidth = useMemo(() => measureTextPx(description, '14px Arial, sans-serif', 6.2), [description]);

  const activeTitleLimit = activePlatform === 'mobile' ? MOBILE_TITLE_MAX_PX : DESKTOP_TITLE_MAX_PX;
  const isTitleTruncated = titlePixelWidth > activeTitleLimit;
  const isDescTruncated = descPixelWidth > DESC_MAX_PX || description.length > 160;

  const titlePct = Math.min(100, Math.round((titlePixelWidth / activeTitleLimit) * 100));
  const descPct = Math.min(100, Math.round((descPixelWidth / DESC_MAX_PX) * 100));

  const keywordInTitle = useMemo(() => {
    const kw = highlightKeyword.trim().toLowerCase();
    return kw.length > 0 && title.toLowerCase().includes(kw);
  }, [title, highlightKeyword]);

  const handleReset = () => {
    setTitle(defaultTitle);
    setDescription(defaultDesc);
    setUrl(defaultUrl);
    setOgImage(defaultOgImage);
    setHighlightKeyword('');
    setFetchError(null);
  };

  const handleFetchMeta = async () => {
    const trimmed = url.trim();
    if (!trimmed) {
      setFetchError('Please enter a URL to fetch.');
      return;
    }

    setIsFetchingMeta(true);
    setFetchError(null);

    try {
      const res = await fetch('/api/meta-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });

      const data = await res.json();
      if (!res.ok) {
        setFetchError(data.error || 'Could not fetch metadata from that URL.');
        return;
      }

      if (data.url) setUrl(data.url);
      setTitle(data.title || '');
      setDescription(data.description || '');
      if (data.ogImage) setOgImage(data.ogImage);
    } catch {
      setFetchError('Network error while fetching URL metadata.');
    } finally {
      setIsFetchingMeta(false);
    }
  };

  const handleCopyHtmlTags = async () => {
    const safeTitle = escapeHtmlText(title);
    const safeDesc = escapeHtmlAttr(description);
    const safeUrl = escapeHtmlAttr(url);
    const safeImg = escapeHtmlAttr(ogImage);

    const htmlSnippet = [
      `<title>${safeTitle}</title>`,
      `<meta name="description" content="${safeDesc}" />`,
      `<meta property="og:title" content="${escapeHtmlAttr(title)}" />`,
      `<meta property="og:description" content="${safeDesc}" />`,
      `<meta property="og:url" content="${safeUrl}" />`,
      ogImage ? `<meta property="og:image" content="${safeImg}" />` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(htmlSnippet);
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  // Extract hostname for breadcrumbs
  let hostname = 'example.com';
  let path = '/blog/on-page-seo-guide';
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    hostname = parsed.hostname;
    path = parsed.pathname;
  } catch {
    hostname = 'example.com';
  }

  return (
    <div className="glass-panel hero-input-dock rounded-2xl p-6 sm:p-8 border border-slate-200 dark:border-white/10 space-y-6">
      {/* Simulator Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-mono font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Live Search &amp; Social Simulator
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyHtmlTags}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200/80 dark:border-white/10 shadow-xs active:scale-[0.98]"
          >
            {copiedHtml ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" />
                <span>HTML Copied</span>
              </>
            ) : (
              <>
                <Code2 className="w-3.5 h-3.5" />
                <span>Copy HTML</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsAiModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-xs active:scale-[0.98]"
          >
            <Sparkles className="w-3.5 h-3.5 fill-slate-950" />
            <span>AI Rewrite</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer border border-slate-200/80 dark:border-white/10 shadow-xs active:scale-[0.98]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Editor Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left Side: Live Inputs */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
            Live Metadata Editor
          </h4>

          {/* URL Input + Fetch Meta */}
          <div className="space-y-1.5">
            <label htmlFor="sim-url" className="text-xs font-semibold text-slate-800 dark:text-gray-200 block">
              Target Page URL
            </label>
            <div className="flex items-center gap-2">
              <input
                id="sim-url"
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (fetchError) setFetchError(null);
                }}
                placeholder="https://yourdomain.com/page"
                className="flex-1 px-3.5 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm font-mono"
              />
              <button
                type="button"
                onClick={handleFetchMeta}
                disabled={isFetchingMeta}
                className="px-2.5 py-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
              >
                {isFetchingMeta ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Fetch Meta</span>
                  </>
                )}
              </button>
            </div>
            {fetchError && (
              <p role="alert" className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{fetchError}</span>
              </p>
            )}
          </div>

          {/* Title Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-gray-200">
              <label htmlFor="sim-title">
                Title Tag (<strong className={isTitleTruncated ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>{title.length}</strong> chars)
              </label>
              <span className={`font-mono text-[11px] ${isTitleTruncated ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500 dark:text-gray-400'}`}>
                {titlePixelWidth}px / {activeTitleLimit}px
              </span>
            </div>
            <input
              id="sim-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs focus:outline-none shadow-sm"
              placeholder="Enter title tag..."
            />
            <div className="h-1 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${isTitleTruncated ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${titlePct}%` }}
              />
            </div>
            {isTitleTruncated && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>Title exceeds {activeTitleLimit}px and may be truncated on Google {activePlatform === 'mobile' ? 'mobile' : 'desktop'}.</span>
              </p>
            )}
          </div>

          {/* Meta Description Input */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-gray-200">
              <label htmlFor="sim-description">
                Meta Description (<strong className={isDescTruncated ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>{description.length}</strong> / 160 chars)
              </label>
              <span className={`font-mono text-[11px] ${isDescTruncated ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-slate-500 dark:text-gray-400'}`}>
                {descPixelWidth}px / {DESC_MAX_PX}px
              </span>
            </div>
            <textarea
              id="sim-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs focus:outline-none shadow-sm resize-none"
              placeholder="Enter meta description..."
            />
            <div className="h-1 w-full rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full transition-all duration-150 ${isDescTruncated ? 'bg-amber-500' : 'bg-emerald-500'}`}
                style={{ width: `${descPct}%` }}
              />
            </div>
            {isDescTruncated && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>Description exceeds {DESC_MAX_PX}px (~160 chars) and will be truncated on Google SERPs.</span>
              </p>
            )}
          </div>

          {/* Optional Keyword Highlight + OG Image URL */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="sim-keyword" className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1">
                  <Search className="w-3 h-3 text-slate-400" />
                  <span>Highlight Keyword</span>
                </label>
                {highlightKeyword.trim() && (
                  <span className={`text-[10px] font-medium ${keywordInTitle ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                    {keywordInTitle ? 'In Title' : 'Missing in Title'}
                  </span>
                )}
              </div>
              <input
                id="sim-keyword"
                type="text"
                value={highlightKeyword}
                onChange={(e) => setHighlightKeyword(e.target.value)}
                placeholder="e.g. on-page seo"
                className="w-full px-3 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sim-og-image" className="text-xs font-semibold text-slate-800 dark:text-gray-200 flex items-center gap-1">
                <ImageIcon className="w-3 h-3 text-slate-400" />
                <span>OG Image URL</span>
              </label>
              <input
                id="sim-og-image"
                type="text"
                value={ogImage}
                onChange={(e) => setOgImage(e.target.value)}
                placeholder="https://example.com/og-image.jpg"
                className="w-full px-3 py-2 rounded-xl glass-input text-xs focus:outline-none shadow-sm font-mono"
              />
            </div>
          </div>
        </div>

        {/* Right Side: Live Visual Previews */}
        <div className="space-y-4">
          {/* Platform Tab Selectors - Tactile Segmented Control */}
          <div
            role="tablist"
            aria-label="SERP and Social Preview Platforms"
            className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.06] overflow-x-auto"
          >
            <button
              role="tab"
              aria-selected={activePlatform === 'desktop'}
              onClick={() => setActivePlatform('desktop')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                activePlatform === 'desktop'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200/70 dark:border-white/10 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Google Desktop</span>
            </button>

            <button
              role="tab"
              aria-selected={activePlatform === 'mobile'}
              onClick={() => setActivePlatform('mobile')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                activePlatform === 'mobile'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200/70 dark:border-white/10 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Google Mobile</span>
            </button>

            <button
              role="tab"
              aria-selected={activePlatform === 'facebook'}
              onClick={() => setActivePlatform('facebook')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                activePlatform === 'facebook'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200/70 dark:border-white/10 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Facebook OG</span>
            </button>

            <button
              role="tab"
              aria-selected={activePlatform === 'twitter'}
              onClick={() => setActivePlatform('twitter')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                activePlatform === 'twitter'
                  ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200/70 dark:border-white/10 font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
              }`}
            >
              <span>Twitter / X</span>
            </button>
          </div>

          {/* Preview Box Container */}
          <div className="p-5 sm:p-6 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/[0.08] min-h-[220px] flex flex-col justify-center shadow-xs">
            {/* View 1: Google Desktop SERP */}
            {activePlatform === 'desktop' && (
              <div className="max-w-[600px] space-y-1 font-sans">
                <div className="flex items-center gap-2 text-[12px] text-slate-700 dark:text-gray-300">
                  <div className="w-4 h-4 rounded-full bg-emerald-500/20 flex items-center justify-center text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                    {hostname.charAt(0).toUpperCase()}
                  </div>
                  <span className="truncate">{hostname}</span>
                  <span className="text-slate-400 dark:text-gray-500">
                    › {path.replace(/^\//, '').replace(/\//g, ' › ')}
                  </span>
                </div>

                <div className="text-[18px] font-normal leading-snug text-[#1a0dab] dark:text-[#8ab4f8] hover:underline cursor-pointer truncate max-w-[600px]">
                  {title || 'Untitled Page'}
                </div>

                <div className="text-[14px] text-[#4d5156] dark:text-[#bdc1c6] leading-normal line-clamp-2 pt-0.5">
                  {description ? renderHighlightedText(description, highlightKeyword) : 'No description provided.'}
                </div>
              </div>
            )}

            {/* View 2: Google Mobile SERP */}
            {activePlatform === 'mobile' && (
              <div className="max-w-[360px] mx-auto space-y-2 font-sans p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950">
                <div className="flex items-center gap-2 text-xs">
                  <div className="w-5 h-5 rounded-full bg-cyan-500/20 flex items-center justify-center text-[10px] font-bold text-cyan-600 dark:text-cyan-400">
                    {hostname.charAt(0).toUpperCase()}
                  </div>
                  <div className="truncate">
                    <div className="text-[12px] font-bold text-slate-800 dark:text-slate-100 leading-tight">{hostname}</div>
                    <div className="text-[10px] text-slate-500 dark:text-gray-400 truncate">{url}</div>
                  </div>
                </div>

                <div className="text-[16px] font-medium leading-tight text-[#1a0dab] dark:text-[#8ab4f8] line-clamp-2">
                  {title || 'Untitled Page'}
                </div>

                <div className="text-[13px] text-[#4d5156] dark:text-[#bdc1c6] line-clamp-3">
                  {description ? renderHighlightedText(description, highlightKeyword) : 'No description provided.'}
                </div>
              </div>
            )}

            {/* View 3: Facebook OpenGraph Card */}
            {activePlatform === 'facebook' && (
              <div className="max-w-[480px] mx-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-slate-900 overflow-hidden shadow-sm">
                <div className="w-full h-36 bg-slate-200 dark:bg-white/5 relative flex items-center justify-center overflow-hidden">
                  {ogImage ? (
                    <img src={ogImage} alt="OG Banner" className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex items-center gap-2 text-slate-400 dark:text-gray-500 text-xs">
                      <ImageIcon className="w-5 h-5" />
                      <span>OpenGraph Image Preview (1200x630)</span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 space-y-1">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-gray-400">{hostname}</div>
                  <div className="text-sm font-bold text-slate-800 dark:text-slate-100 line-clamp-1">{title}</div>
                  <div className="text-xs text-slate-600 dark:text-gray-300 line-clamp-2">{description}</div>
                </div>
              </div>
            )}

            {/* View 4: Twitter / X Card */}
            {activePlatform === 'twitter' && (
              <div className="max-w-[480px] mx-auto rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-950 overflow-hidden shadow-sm">
                <div className="w-full h-36 bg-slate-200 dark:bg-white/5 relative flex items-center justify-center overflow-hidden">
                  {ogImage ? (
                    <img src={ogImage} alt="Twitter Card" className="w-full h-full object-cover" />
                  ) : (
                    <div className="flex items-center gap-2 text-slate-400 dark:text-gray-500 text-xs">
                      <ImageIcon className="w-5 h-5" />
                      <span>Twitter Card Image</span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 space-y-1">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-100 line-clamp-1">{title}</div>
                  <div className="text-xs text-slate-500 dark:text-gray-400 line-clamp-2">{description}</div>
                  <div className="text-[11px] text-slate-400 dark:text-gray-500 pt-1 flex items-center gap-1">
                    <Globe className="w-3 h-3" />
                    <span>{hostname}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <AiRewriteModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
        currentTitle={title}
        currentDescription={description}
        pageUrl={url}
        targetKeyword={highlightKeyword.trim() || undefined}
        onApplyTitle={(newT) => setTitle(newT)}
        onApplyDescription={(newD) => setDescription(newD)}
      />
    </div>
  );
};
