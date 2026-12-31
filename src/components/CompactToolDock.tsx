'use client';

import React from 'react';
import Link from 'next/link';
import {
  Zap,
  Layers,
  ShieldCheck,
  Gauge,
  GitFork,
  Palette,
  Link2,
  FileCheck,
  Eye,
  Sparkles,
  ArrowRight,
  Target,
  FileEdit,
  Network,
  Award,
} from 'lucide-react';

export interface ToolDockItem {
  id: string;
  name: string;
  href: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  colorClass: string;
  bgClass: string;
}

export const ALL_TOOLS: ToolDockItem[] = [
  {
    id: 'home',
    name: 'Competitor SERP Audit',
    href: '/',
    badge: 'Flagship Benchmark',
    icon: Layers,
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'technical-health',
    name: 'Technical Health',
    href: '/technical-health',
    badge: 'DOM / SSL',
    icon: ShieldCheck,
    colorClass: 'text-blue-600 dark:text-blue-400',
    bgClass: 'bg-blue-500/10 border-blue-500/20',
  },
  {
    id: 'site-speed-checker',
    name: 'Site Speed & TTFB',
    href: '/site-speed-checker',
    badge: 'TTFB & CWV',
    icon: Gauge,
    colorClass: 'text-amber-600 dark:text-amber-400',
    bgClass: 'bg-amber-500/10 border-amber-500/20',
  },
  {
    id: 'redirect-checker',
    name: 'Redirect Chain Tracer',
    href: '/redirect-checker',
    badge: '301/302 Chains',
    icon: GitFork,
    colorClass: 'text-sky-600 dark:text-sky-400',
    bgClass: 'bg-sky-500/10 border-sky-500/20',
  },
  {
    id: 'internal-link-mapper',
    name: 'Internal Link Checker',
    href: '/internal-link-mapper',
    badge: 'Link Graph',
    icon: Network,
    colorClass: 'text-purple-600 dark:text-purple-400',
    bgClass: 'bg-purple-500/10 border-purple-500/20',
  },
  {
    id: 'domain-authority-checker',
    name: 'Bulk Domain Authority',
    href: '/domain-authority-checker',
    badge: 'Open PageRank',
    icon: Award,
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'serp-snippet-preview',
    name: 'SERP Snippet Simulator',
    href: '/serp-snippet-preview',
    badge: '600px Bounds',
    icon: Eye,
    colorClass: 'text-violet-600 dark:text-violet-400',
    bgClass: 'bg-violet-500/10 border-violet-500/20',
  },
  {
    id: 'featured-snippet-optimizer',
    name: 'Snippet Optimizer',
    href: '/featured-snippet-optimizer',
    badge: 'Position 0',
    icon: Target,
    colorClass: 'text-cyan-600 dark:text-cyan-400',
    bgClass: 'bg-cyan-500/10 border-cyan-500/20',
  },
  {
    id: 'content-scratchpad',
    name: 'Content Scratchpad',
    href: '/content-scratchpad',
    badge: 'Live Editor',
    icon: FileEdit,
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'readability',
    name: 'Readability & Tone',
    href: '/readability',
    badge: 'Flesch Scale',
    icon: FileCheck,
    colorClass: 'text-teal-600 dark:text-teal-400',
    bgClass: 'bg-teal-500/10 border-teal-500/20',
  },
  {
    id: 'contrast-checker',
    name: 'Color Contrast Studio',
    href: '/contrast-checker',
    badge: 'WCAG 2.2',
    icon: Palette,
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    bgClass: 'bg-emerald-500/10 border-emerald-500/20',
  },
  {
    id: 'affiliate-link-checker',
    name: 'Affiliate Link Validator',
    href: '/affiliate-link-checker',
    badge: 'rel Tagging',
    icon: Link2,
    colorClass: 'text-indigo-600 dark:text-indigo-400',
    bgClass: 'bg-indigo-500/10 border-indigo-500/20',
  },
  {
    id: 'pdf-reports',
    name: 'White-Label PDF Reports',
    href: '/pdf-reports',
    badge: 'Client Ready',
    icon: Sparkles,
    colorClass: 'text-pink-600 dark:text-pink-400',
    bgClass: 'bg-pink-500/10 border-pink-500/20',
  },
];

interface CompactToolDockProps {
  currentTool: string;
  className?: string;
}

export function CompactToolDock({ currentTool, className = '' }: CompactToolDockProps) {
  // Filter out the current tool and separate flagship hub from secondary utilities
  const secondaryTools = ALL_TOOLS.filter((t) => t.id !== currentTool && t.id !== 'home');

  return (
    <section
      aria-label="Competitor Audit & Related Tools"
      className={`p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900/95 border border-slate-200/90 dark:border-white/10 shadow-xs space-y-4 ${className}`}
    >
      {/* Spoke -> Hub Flagship Conversion Bridge */}
      {currentTool !== 'home' && (
        <div className="p-4 rounded-xl bg-emerald-500/[0.07] dark:bg-emerald-500/[0.08] border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Layers className="w-3.5 h-3.5" />
              <span>Flagship Platform</span>
            </div>
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              See why ranking competitors beat your page
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Run a side-by-side Competitor SERP Audit to uncover missing keywords, heading gaps, and prioritized fixes in ~30s.
            </p>
          </div>

          <Link
            href="/"
            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition-all shadow-xs shrink-0 self-start sm:self-center active:scale-[0.98]"
          >
            <span>Compare With Competitors</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Secondary Standalone Utilities */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-white/5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-md bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 flex items-center justify-center border border-slate-200/80 dark:border-white/10 shrink-0">
            <Zap className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
            Other Free SEO Utilities
          </span>
        </div>
        <Link
          href="/tools"
          className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 shrink-0"
        >
          <span>View all tools</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {secondaryTools.map((tool) => (
          <Link
            key={tool.id}
            href={tool.href}
            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all group shadow-xs border bg-slate-50 dark:bg-white/[0.03] border-slate-200/90 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 hover:bg-white dark:hover:bg-white/[0.06]"
          >
            <div
              className={`w-5 h-5 rounded-md ${tool.bgClass} flex items-center justify-center border shrink-0 group-hover:scale-105 transition-transform`}
            >
              <tool.icon className={`w-3 h-3 ${tool.colorClass}`} />
            </div>
            <span className="group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
              {tool.name}
            </span>
            <span className="text-xs font-mono px-1.5 py-0.5 rounded font-semibold transition-colors bg-slate-200/60 dark:bg-white/5 text-slate-500 dark:text-slate-400 group-hover:bg-emerald-500/10 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
              {tool.badge}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
