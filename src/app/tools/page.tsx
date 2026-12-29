'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { STANDALONE_TOOLS, TOOL_CATEGORIES, ToolCategory } from '@/lib/tools-catalog';
import { ArrowRight, Check, ExternalLink, Layers, Search, Sparkles } from 'lucide-react';

const ProUpgradeModal = dynamic(
  () => import('@/components/ProUpgradeModal').then((mod) => mod.ProUpgradeModal),
  { ssr: false }
);

export default function FreeToolsHubPage() {
  const [selectedToolCategory, setSelectedToolCategory] = useState<ToolCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isProModalOpen, setIsProModalOpen] = useState(false);

  const filteredTools = STANDALONE_TOOLS.filter((tool) => {
    const matchesCategory =
      selectedToolCategory === 'all' || tool.category === selectedToolCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      tool.title.toLowerCase().includes(q) ||
      tool.description.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-[var(--text-primary)] selection:bg-emerald-500 selection:text-black transition-colors duration-200">
      <Navbar onOpenProModal={() => setIsProModalOpen(true)} />

      <main
        id="main-content"
        className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10"
      >
        {/* Flagship Product Banner (Spoke -> Hub Bridge) */}
        <section className="relative overflow-hidden rounded-2xl border border-emerald-500/25 bg-white dark:bg-slate-900/70 p-6 sm:p-8 shadow-xs">
          <div className="hero-grid-backdrop absolute inset-0 pointer-events-none opacity-80" />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                <Layers className="w-3.5 h-3.5" />
                <span>Flagship Platform</span>
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100">
                Looking to outrank competitors on Google?
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                These standalone utilities check one signal at a time. To see{' '}
                <strong className="text-slate-800 dark:text-slate-100">
                  missing keywords, heading gaps, and prioritized ranking fixes
                </strong>{' '}
                against up to 4 top-ranking competitors in 30 seconds, use our core Competitor Audit Workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link
                href="/"
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-all shadow-sm shadow-emerald-500/20 active:scale-[0.98]"
              >
                <Search className="w-4 h-4" />
                <span>Compare With Competitors</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/audit"
                className="px-3 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.04] dark:hover:bg-white/[0.08] text-slate-700 dark:text-slate-200 font-semibold text-xs inline-flex items-center gap-1.5 border border-slate-200/80 dark:border-white/[0.08] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                <span>Open Workspace</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Directory Header & Controls */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                Free Single-Purpose SEO Utilities
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Zero-login isolated tools for quick technical, content, and accessibility checks.
              </p>
            </div>

            <div className="relative w-full md:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter tools..."
                aria-label="Filter standalone SEO tools"
                className="w-full pl-8 pr-3 py-2 rounded-lg glass-input text-xs border border-slate-200 dark:border-white/10 focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Tool Categories">
            {TOOL_CATEGORIES.map((tab) => {
              const isSelected = selectedToolCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedToolCategory(tab.id as ToolCategory)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 font-semibold shadow-xs'
                      : 'bg-slate-100/80 dark:bg-white/[0.04] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-slate-200/80 dark:border-white/[0.06] hover:bg-slate-200/60 dark:hover:bg-white/[0.08]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                      isSelected
                        ? 'bg-emerald-500/25 text-emerald-900 dark:text-emerald-200 font-bold'
                        : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tools Grid */}
          {filteredTools.length === 0 ? (
            <div className="p-8 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] text-center space-y-2 bg-white dark:bg-slate-900/40">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                No matching tools found
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try clearing your filter or switching back to All Tools.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTools.map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.id}
                    href={tool.href}
                    className={`p-5 rounded-xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/[0.08] ${tool.hoverBorder} transition-all flex flex-col justify-between space-y-4 group shadow-2xs hover:shadow-md`}
                  >
                    <div className="space-y-2.5">
                      <div
                        className={`w-9 h-9 rounded-lg ${tool.iconBg} ${tool.iconText} flex items-center justify-center border ${tool.iconBorder} group-hover:scale-105 transition-transform`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h3
                          className={`text-sm font-bold text-slate-800 dark:text-slate-100 ${tool.hoverText} transition-colors`}
                        >
                          {tool.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mt-1">
                          {tool.description}
                        </p>
                      </div>
                    </div>
                    <div
                      className={`pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400 ${tool.hoverText} transition-colors`}
                    >
                      <span>{tool.actionText}</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Reassurance Footer Ribbon */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-200/70 dark:border-white/[0.06] text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-500" />
              <span>Deterministic HTML parsing &bull; Zero third-party telemetry &bull; 100% Free Beta</span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              <ExternalLink className="w-3 h-3" />
              <span>W3C &amp; Google Search Central Aligned</span>
            </div>
          </div>
        </section>
      </main>

      <Footer />
      <ProUpgradeModal isOpen={isProModalOpen} onClose={() => setIsProModalOpen(false)} />
    </div>
  );
}
