'use client';

import React, { useState, useRef, useEffect } from 'react';
import { SinglePageAudit } from '@/types/seo';
import { HeadingTree } from './HeadingTree';
import { KeywordTable } from './KeywordTable';
import { ImageAuditList } from './ImageAuditList';
import { AuditScorecard } from './AuditScorecard';
import { ReadabilityCard } from './ReadabilityCard';
import { SerpSocialSimulator } from './SerpSocialSimulator';
import { LinkInspectorCard } from './LinkInspectorCard';
import { TechnicalHealthCard } from './TechnicalHealthCard';
import { CoreWebVitalsCard } from './CoreWebVitalsCard';
import { SearchIntentEntityCard } from './SearchIntentEntityCard';
import dynamic from 'next/dynamic';
import { Tooltip } from './Tooltip';
import { SEOExplanationTooltip } from './SEOExplanationTooltip';

const WhiteLabelPdfModal = dynamic(
  () => import('./WhiteLabelPdfModal').then((mod) => mod.WhiteLabelPdfModal),
  { ssr: false }
);
const AiRewriteModal = dynamic(
  () => import('./AiRewriteModal').then((mod) => mod.AiRewriteModal),
  { ssr: false }
);
const JsonLdSchemaModal = dynamic(
  () => import('./JsonLdSchemaModal').then((mod) => mod.JsonLdSchemaModal),
  { ssr: false }
);
const AuditDiffModal = dynamic(
  () => import('./AuditDiffModal').then((mod) => mod.AuditDiffModal),
  { ssr: false }
);
const FeaturedSnippetModal = dynamic(
  () => import('./FeaturedSnippetModal').then((mod) => mod.FeaturedSnippetModal),
  { ssr: false }
);
const ContentScratchpadModal = dynamic(
  () => import('./ContentScratchpadModal').then((mod) => mod.ContentScratchpadModal),
  { ssr: false }
);
const InternalLinkTopologyModal = dynamic(
  () => import('./InternalLinkTopologyModal').then((mod) => mod.InternalLinkTopologyModal),
  { ssr: false }
);
import {
  FileText,
  Clock,
  ExternalLink,
  Layers,
  Key,
  Image as ImageIcon,
  Link2,
  AlertCircle,
  Award,
  BookOpen,
  Share2,
  Zap,
  Download,
  Activity,
  Target,
  ShieldCheck,
  Sparkles,
  FileCode,
  GitCompare,
  FileEdit,
  Network,
  ChevronDown,
} from 'lucide-react';

interface SingleAuditCardProps {
  audit: SinglePageAudit;
  targetKeyword?: string;
}

type MainPillar = 'overview' | 'technical' | 'content' | 'links';
type TechnicalSubTab = 'hygiene' | 'vitals';
type ContentSubTab = 'headings' | 'intent' | 'readability' | 'keywords';
type LinksSubTab = 'serp' | 'images' | 'links';

export const SingleAuditCard: React.FC<SingleAuditCardProps> = ({ audit, targetKeyword }) => {
  const [activePillar, setActivePillar] = useState<MainPillar>('overview');
  const [techSubTab, setTechSubTab] = useState<TechnicalSubTab>('hygiene');
  const [contentSubTab, setContentSubTab] = useState<ContentSubTab>('headings');
  const [linksSubTab, setLinksSubTab] = useState<LinksSubTab>('serp');
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isRewriteModalOpen, setIsRewriteModalOpen] = useState(false);
  const [isSchemaModalOpen, setIsSchemaModalOpen] = useState(false);
  const [isDiffModalOpen, setIsDiffModalOpen] = useState(false);
  const [isSnippetModalOpen, setIsSnippetModalOpen] = useState(false);
  const [isScratchpadOpen, setIsScratchpadOpen] = useState(false);
  const [isLinkTopologyOpen, setIsLinkTopologyOpen] = useState(false);
  const [isToolsMenuOpen, setIsToolsMenuOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isToolsMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setIsToolsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isToolsMenuOpen]);

  if (audit.status === 'error') {
    return (
      <div className="p-6 rounded-2xl border border-rose-300 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 my-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-rose-700 dark:text-rose-400">Failed to Audit URL</h3>
            <a
              href={audit.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-slate-700 dark:text-slate-300 font-mono mt-1 hover:underline flex items-center gap-1 break-all"
            >
              {audit.url}
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
            <p className="text-xs text-rose-600 dark:text-rose-400 mt-2">{audit.errorMessage}</p>
          </div>
        </div>
      </div>
    );
  }

  const { meta, wordCount, readingTimeMinutes, headings, imageAudit, linkAudit, keywords, readability, technicalAudit } = audit;

  return (
    <div className="rounded-2xl p-6 sm:p-7 border border-slate-200/90 dark:border-white/10 bg-white dark:bg-slate-900/95 shadow-xs space-y-5 my-3">
      {/* 1. Title & Top Metadata Header */}
      <div className="space-y-4 pb-4 border-b border-slate-200/60 dark:border-white/[0.06]">
        {/* Top Meta & Quant Stats Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Loaded in {(audit.fetchTimeMs / 1000).toFixed(1)}s
            </span>
            {audit.spaDiagnostic?.isClientRenderedSpa && (
              <span
                className="px-2.5 py-0.5 rounded-md text-xs font-medium bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/20 flex items-center gap-1"
                title={audit.spaDiagnostic.spaWarning}
              >
                <Sparkles className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                JavaScript App
              </span>
            )}
            <a
              href={audit.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors flex items-center gap-1 font-mono font-medium truncate max-w-xs sm:max-w-md"
              title={audit.url}
            >
              <span className="truncate">{audit.url}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          </div>

          {/* Quick Metrics: Word Count & Reading Time */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-xs text-slate-500 dark:text-slate-400">Words:</span>
              <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                {wordCount.toLocaleString()}
              </span>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-xs text-slate-500 dark:text-slate-400">Read:</span>
              <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                {readingTimeMinutes}m
              </span>
            </div>
          </div>
        </div>

        {/* Page Title & Meta Description */}
        <div className="space-y-1">
          <h3 className="text-lg sm:text-xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
            {meta.title || 'No Title Tag Found'}
          </h3>
          <p className="text-[13px] sm:text-sm text-slate-600 dark:text-slate-300 max-w-5xl leading-relaxed">
            {meta.description || 'No Meta Description Found'}
          </p>
        </div>

        {/* SPA Diagnostic Banner if fallback was active */}
        {audit.spaDiagnostic?.isClientRenderedSpa && audit.spaDiagnostic.spaWarning && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-200/60 dark:border-purple-800/30 text-xs text-purple-900 dark:text-purple-300">
            <Sparkles className="w-4 h-4 shrink-0 text-purple-600 dark:text-purple-400 mt-0.5" />
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Client-Side Rendered (SPA) Detected:
                </span>
                <span className="font-mono text-xs px-2 py-0.5 rounded-lg bg-purple-200/70 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 font-semibold">
                  Extracted via {audit.spaDiagnostic.extractionMethod}
                </span>
              </div>
              <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                {audit.spaDiagnostic.spaWarning}
              </p>
            </div>
          </div>
        )}

        {/* Diagnostic Actions Strip */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setIsToolsMenuOpen((prev) => !prev)}
              aria-expanded={isToolsMenuOpen}
              className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] text-slate-700 dark:text-slate-300 text-xs font-medium flex items-center gap-1.5 border border-slate-200/60 dark:border-white/[0.06] transition-colors cursor-pointer"
            >
              <span>Page Tools</span>
              <ChevronDown className={`size-3.5 text-slate-400 transition-transform ${isToolsMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {isToolsMenuOpen && (
              <div className="absolute left-0 mt-1.5 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-lg py-1.5 z-40 text-xs animate-in fade-in duration-150">
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsDiffModalOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                >
                  <GitCompare className="size-3.5 text-slate-400 shrink-0" />
                  <span>Compare Before &amp; After</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsSnippetModalOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                >
                  <Award className="size-3.5 text-slate-400 shrink-0" />
                  <span>Featured Snippet Check</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsScratchpadOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                >
                  <FileEdit className="size-3.5 text-slate-400 shrink-0" />
                  <span>SEO Scratchpad</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsToolsMenuOpen(false);
                    setIsLinkTopologyOpen(true);
                  }}
                  className="w-full px-3 py-2 text-left text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 flex items-center gap-2 cursor-pointer"
                >
                  <Network className="size-3.5 text-slate-400 shrink-0" />
                  <span>Internal Link Map</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsPdfModalOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-slate-100 dark:bg-slate-100 dark:text-slate-900 hover:bg-slate-700 dark:hover:bg-slate-200 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* 2. Primary 4-Pillar Executive Segmented Dock */}
      <div
        role="tablist"
        aria-label="Page Details Sections"
        className="p-1 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] grid grid-cols-2 md:grid-cols-4 gap-1"
      >
        {/* Pillar 1 */}
        <button
          role="tab"
          aria-selected={activePillar === 'overview'}
          onClick={() => setActivePillar('overview')}
          className={`py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activePillar === 'overview'
              ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium hover:bg-white/50 dark:hover:bg-white/[0.02]'
          }`}
        >
          <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>Overview</span>
        </button>

        {/* Pillar 2 */}
        <button
          role="tab"
          aria-selected={activePillar === 'technical'}
          onClick={() => setActivePillar('technical')}
          className={`py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activePillar === 'technical'
              ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium hover:bg-white/50 dark:hover:bg-white/[0.02]'
          }`}
        >
          <Zap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Speed &amp; Health</span>
        </button>

        {/* Pillar 3 */}
        <button
          role="tab"
          aria-selected={activePillar === 'content'}
          onClick={() => setActivePillar('content')}
          className={`py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activePillar === 'content'
              ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium hover:bg-white/50 dark:hover:bg-white/[0.02]'
          }`}
        >
          <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          <span>Content &amp; Headings</span>
        </button>

        {/* Pillar 4 */}
        <button
          role="tab"
          aria-selected={activePillar === 'links'}
          onClick={() => setActivePillar('links')}
          className={`py-2 px-3 rounded-lg text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
            activePillar === 'links'
              ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 font-medium hover:bg-white/50 dark:hover:bg-white/[0.02]'
          }`}
        >
          <Link2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          <span>Links &amp; Images</span>
        </button>
      </div>

      {/* 3. Dynamic Pillar Content Views */}
      <div className="pt-1">
        {/* ======================================================== */}
        {/* PILLAR 1: OVERVIEW & SCORECARD                           */}
        {/* ======================================================== */}
        {activePillar === 'overview' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Title & Meta Validation Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Title Tag Analysis */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center">
                      <span>Title Tag Validation</span>
                      <SEOExplanationTooltip text="Recommended Google title length is 50–60 characters (~580px width) to avoid truncation." />
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg font-mono text-xs font-semibold ${
                        meta.titleTruncated
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.titleTruncated ? 'bg-amber-500' : 'bg-emerald-500'}`} />
                      {meta.titleTruncated ? 'May Truncate' : 'Optimal Length'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                    <span>Length: <strong className="text-slate-800 dark:text-slate-100 font-mono tabular-nums">{meta.titleLength}</strong> / 60 chars</span>
                    <span>Estimated Width: <strong className="text-slate-800 dark:text-slate-100 font-mono tabular-nums">~{meta.titlePixelEstimate}px</strong> / 580px</span>
                  </div>
                </div>

                {(meta.titleTruncated || meta.titleLength === 0) && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setIsRewriteModalOpen(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Rewrite with AI</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Meta Description Analysis */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center">
                      <span>Meta Description Validation</span>
                      <SEOExplanationTooltip text="Recommended Google snippet length is 140–155 characters for full visibility." />
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg font-mono text-xs font-semibold ${
                        meta.descriptionTruncated
                          ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                          : meta.descriptionLength === 0
                          ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${meta.descriptionTruncated ? 'bg-amber-500' : meta.descriptionLength === 0 ? 'bg-rose-500' : 'bg-emerald-500'}`} />
                      {meta.descriptionTruncated ? 'Too Long (>160)' : meta.descriptionLength === 0 ? 'Missing' : 'Optimal Length'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
                    <span>Length: <strong className="text-slate-800 dark:text-slate-100 font-mono tabular-nums">{meta.descriptionLength}</strong> / 160 chars</span>
                    <div className="flex items-center gap-2">
                      <span>Schema: <strong className={`font-mono ${meta.hasJsonLdSchema ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>{meta.hasJsonLdSchema ? 'Detected' : 'None'}</strong></span>
                      <Tooltip content="Build or Inspect JSON-LD Schema" side="top">
                        <button
                          type="button"
                          onClick={() => setIsSchemaModalOpen(true)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-white/[0.08] hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <FileCode className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          <span>{meta.hasJsonLdSchema ? 'Schema Tools' : 'Build Schema'}</span>
                        </button>
                      </Tooltip>
                    </div>
                  </div>
                </div>

                {(meta.descriptionTruncated || meta.descriptionLength === 0) && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.06] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setIsRewriteModalOpen(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-800/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Write Description with AI</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Audit Scorecard Checklists */}
            <AuditScorecard audit={audit} targetKeyword={targetKeyword} />
          </div>
        )}

        {/* ======================================================== */}
        {/* PILLAR 2: SPEED & WEB VITALS                             */}
        {/* ======================================================== */}
        {activePillar === 'technical' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Sub-navigation Pills */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] overflow-x-auto scrollbar-none w-fit max-w-full">
              <button
                type="button"
                onClick={() => setTechSubTab('hygiene')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                  techSubTab === 'hygiene'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Technical Hygiene &amp; Server Speed</span>
              </button>

              <button
                type="button"
                onClick={() => setTechSubTab('vitals')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${
                  techSubTab === 'vitals'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Google Core Web Vitals (CrUX Field Data)</span>
              </button>
            </div>

            {/* Sub-tab view */}
            {techSubTab === 'hygiene' && technicalAudit && (
              <TechnicalHealthCard
                technicalAudit={technicalAudit}
                robotsValidation={audit.robotsValidation}
                canonicalUrl={meta.canonicalUrl || undefined}
                robotsDirective={meta.robotsDirective || undefined}
                hasJsonLdSchema={meta.hasJsonLdSchema}
              />
            )}
            {techSubTab === 'vitals' && (
              <CoreWebVitalsCard initialUrl={audit.url} />
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* PILLAR 3: HEADINGS & SEMANTICS                           */}
        {/* ======================================================== */}
        {activePillar === 'content' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Sub-navigation Pills */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] overflow-x-auto scrollbar-none w-fit max-w-full">
              <button
                type="button"
                onClick={() => setContentSubTab('headings')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  contentSubTab === 'headings'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Heading Hierarchy Tree ({headings.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setContentSubTab('intent')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  contentSubTab === 'intent'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>Search Intent &amp; Topics</span>
              </button>

              <button
                type="button"
                onClick={() => setContentSubTab('readability')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  contentSubTab === 'readability'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Readability &amp; Tone</span>
              </button>

              <button
                type="button"
                onClick={() => setContentSubTab('keywords')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  contentSubTab === 'keywords'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <Key className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Keyword Density Table</span>
              </button>
            </div>

            {/* Sub-tab view */}
            {contentSubTab === 'headings' && <HeadingTree headings={headings} />}
            {contentSubTab === 'intent' && (
              audit.searchIntent ? (
                <SearchIntentEntityCard searchIntent={audit.searchIntent} />
              ) : (
                <div className="p-6 text-center text-xs text-slate-500 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-slate-200 dark:border-white/10">
                  No search intent or entity data extracted for this URL.
                </div>
              )
            )}
            {contentSubTab === 'readability' && readability && (
              <ReadabilityCard
                readability={readability}
                sampleText={
                  audit.readability?.hardSentences?.slice(0, 3).map((s) => s.text).join(' ') ||
                  audit.openingText ||
                  audit.meta?.description ||
                  audit.headings?.map((h) => h.text).join('. ') ||
                  ''
                }
              />
            )}
            {contentSubTab === 'keywords' && <KeywordTable keywords={keywords} />}
          </div>
        )}

        {/* ======================================================== */}
        {/* PILLAR 4: MEDIA, LINKS & SERP PREVIEW                    */}
        {/* ======================================================== */}
        {activePillar === 'links' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Sub-navigation Pills */}
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] overflow-x-auto scrollbar-none w-fit max-w-full">
              <button
                type="button"
                onClick={() => setLinksSubTab('serp')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  linksSubTab === 'serp'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <Share2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>SERP &amp; Social Simulator</span>
              </button>

              <button
                type="button"
                onClick={() => setLinksSubTab('images')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  linksSubTab === 'images'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>Images &amp; ALT Tags ({imageAudit.totalImages})</span>
              </button>

              <button
                type="button"
                onClick={() => setLinksSubTab('links')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                  linksSubTab === 'links'
                    ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold shadow-2xs border border-slate-200/50 dark:border-white/[0.06]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-white/[0.02]'
                }`}
              >
                <Link2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Link Graph &amp; Affiliates ({linkAudit.totalLinks})</span>
              </button>
            </div>

            {/* Sub-tab view */}
            {linksSubTab === 'serp' && <SerpSocialSimulator meta={meta} initialUrl={audit.url} />}
            {linksSubTab === 'images' && <ImageAuditList imageAudit={imageAudit} />}
            {linksSubTab === 'links' && <LinkInspectorCard linkAudit={linkAudit} />}
          </div>
        )}
      </div>

      {/* White-Label PDF Export Modal */}
      <WhiteLabelPdfModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        audit={audit}
        targetKeyword={targetKeyword}
      />

      {/* AI Rewrite Modal */}
      {isRewriteModalOpen && (
        <AiRewriteModal
          isOpen={isRewriteModalOpen}
          onClose={() => setIsRewriteModalOpen(false)}
          currentTitle={meta.title}
          currentDescription={meta.description}
          pageUrl={audit.url}
          targetKeyword={(targetKeyword || '').trim() || keywords?.oneGram?.[0]?.phrase || ''}
        />
      )}

      {/* JSON-LD Schema Modal */}
      {isSchemaModalOpen && (
        <JsonLdSchemaModal
          isOpen={isSchemaModalOpen}
          onClose={() => setIsSchemaModalOpen(false)}
          initialTitle={meta.title}
          initialDescription={meta.description}
          initialUrl={meta.canonicalUrl || audit.url}
          initialKeyword={(targetKeyword || '').trim() || keywords?.oneGram?.[0]?.phrase || ''}
          headings={audit.headings}
        />
      )}

      {/* Before vs After Audit Progress Diff Modal */}
      {isDiffModalOpen && (
        <AuditDiffModal
          isOpen={isDiffModalOpen}
          onClose={() => setIsDiffModalOpen(false)}
          currentAudit={audit}
          targetKeyword={(targetKeyword || '').trim() || keywords?.oneGram?.[0]?.phrase || ''}
        />
      )}

      {/* Google Featured Snippet (Position 0) Optimizer Modal */}
      {isSnippetModalOpen && (
        <FeaturedSnippetModal
          isOpen={isSnippetModalOpen}
          onClose={() => setIsSnippetModalOpen(false)}
          initialQuery={(targetKeyword || '').trim() || meta.title || ''}
          initialHeading={
            audit.headings.find((h) => h.level === 'h2')?.text
              ? `## ${audit.headings.find((h) => h.level === 'h2')!.text}`
              : undefined
          }
          targetUrl={audit.url}
        />
      )}

      {/* Real-Time Live SEO Content Scratchpad Modal */}
      {isScratchpadOpen && (
        <ContentScratchpadModal
          isOpen={isScratchpadOpen}
          onClose={() => setIsScratchpadOpen(false)}
          initialTitle={meta.title || ''}
          initialContent={audit.headings.map((h) => `${h.level === 'h1' ? '# ' : h.level === 'h2' ? '## ' : '### '}${h.text}`).join('\n\n')}
          targetKeyword={(targetKeyword || '').trim() || keywords?.oneGram?.[0]?.phrase || ''}
          targetWordCount={wordCount || 1000}
          competitorKeywords={[...(keywords?.twoGram || []), ...(keywords?.threeGram || [])].slice(0, 10).map((k) => ({ phrase: k.phrase, targetMin: 1, targetMax: 4 }))}
          suggestedHeadings={audit.headings.map((h) => ({ level: h.level, text: h.text }))}
          targetUrl={audit.url}
        />
      )}

      {/* Competitor Internal Linking Topology Modal */}
      {isLinkTopologyOpen && (
        <InternalLinkTopologyModal
          isOpen={isLinkTopologyOpen}
          onClose={() => setIsLinkTopologyOpen(false)}
          initialUrl={audit.url}
          initialKeyword={(targetKeyword || '').trim() || keywords?.oneGram?.[0]?.phrase || ''}
          links={audit.linkAudit?.links || []}
          wordCount={wordCount || 1000}
          pageTitle={meta.title || ''}
          headings={audit.headings.map((h) => ({ level: h.level, text: h.text }))}
        />
      )}
    </div>
  );
};
