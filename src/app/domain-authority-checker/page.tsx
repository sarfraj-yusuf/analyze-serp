'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ProUpgradeModal } from '@/components/ProUpgradeModal';
import { CompactToolDock } from '@/components/CompactToolDock';
import { ToolGuideDivider } from '@/components/ToolGuideDivider';
import { BulkAuthorityClient } from '@/components/BulkAuthorityClient';
import {
  ArrowLeft,
  Award,
  BookOpen,
  ChevronDown,
  Globe,
  Layers,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';

export default function DomainAuthorityCheckerPage() {
  const [isProModalOpen, setIsProModalOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const toggleFaq = (index: number) => {
    setOpenFaqIndex(openFaqIndex === index ? null : index);
  };

  const steps = [
    {
      title: 'Paste Up to 25 Domains or URLs',
      description:
        'Enter bare domains, subdomains, or full competitor URLs. Optionally pin your own domain to calculate your exact PageRank gap.',
    },
    {
      title: 'Inspect Scores & 12-Month Momentum',
      description:
        'View spam-filtered Open PageRank (0–10), referring domain volume, global rank, and rising vs declining authority sparklines.',
    },
    {
      title: 'Compare Content Gaps on Winnable Rivals',
      description:
        'Select up to 4 comparable competitors and launch AnalyzeSERP’s Competitor Audit to reverse-engineer their headings and keywords.',
    },
  ];

  const faqs = [
    {
      question:
        'What is Open PageRank (cPR) and how does it compare to Moz DA or Ahrefs DR?',
      answer:
        'Open PageRank is an open-source, spam-filtered domain authority metric on a logarithmic 0 to 10 scale built from CommonCrawl link graph data. Unlike 0-100 scores like Moz DA or Ahrefs DR, Open PageRank uses a logarithmic scale: climbing from 4.0 to 5.0 requires roughly an order of magnitude more link equity than climbing from 2.0 to 3.0.',
    },
    {
      question: 'Why do subdomains like blog.example.com sometimes show a different score?',
      answer:
        'When a subdomain holds sufficient independent backlinks in the link graph, Keywords Everywhere returns host-specific Open PageRank and referring host counts (labeled Subdomain). Otherwise, the score reflects the root domain authority.',
    },
    {
      question: 'How is 6-month and 12-month authority momentum calculated?',
      answer:
        'We compare the newest monthly Open PageRank reading against historical snapshots from 6 and 12 months prior. Gains of +0.15 or higher classify as Rising authority, drops of -0.15 or more as Declining, and smaller shifts as Stable.',
    },
    {
      question:
        'How many domains can I check at once and do cached domains count toward daily limits?',
      answer:
        'You can check up to 25 unique domains or URLs in each batch. Any domain already cached in the past 7 days is served immediately with zero daily uncached quota consumed.',
    },
    {
      question: 'Can a lower-authority site still outrank a stronger competitor?',
      answer:
        'Yes. When the PageRank gap is under 1.5 points or strong domains rely on thin, outdated pages, better search intent coverage and topical heading depth frequently win. Pick those rivals and run a Competitor Audit to find the missing signals.',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-slate-900 dark:text-gray-100 selection:bg-emerald-500 selection:text-black transition-colors duration-200">
      <Navbar onOpenProModal={() => setIsProModalOpen(true)} />

      <main className="flex-1 max-w-7xl 2xl:max-w-[1536px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        {/* Navigation Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"
        >
          <Link
            href="/"
            className="hover:text-emerald-500 transition-colors flex items-center gap-1 font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Audit Suite</span>
          </Link>
          <span>/</span>
          <Link href="/tools" className="hover:text-emerald-500 transition-colors font-medium">
            Free Tools
          </Link>
          <span>/</span>
          <span className="text-slate-800 dark:text-slate-100 font-medium">
            Bulk Domain Authority Checker
          </span>
        </nav>

        {/* Compact Header */}
        <header className="space-y-2 max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
            <Award className="w-3.5 h-3.5" />
            <span>Open PageRank Bulk Inspector</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-800 dark:text-slate-100 [letter-spacing:-0.025em]">
            Free Bulk Domain Authority &amp; Trend Checker
          </h1>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl mx-auto">
            Measure spam-filtered Open PageRank (0–10), referring domains, subdomain host strength, and 12-month authority momentum across up to 25 competitors at once.
          </p>
        </header>

        {/* Interactive Tool Workbench */}
        <BulkAuthorityClient />

        {/* Editorial SEO Guide & FAQ */}
        <ToolGuideDivider />

        <div className="max-w-5xl mx-auto w-full space-y-14 rounded-3xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/[0.08] px-5 sm:px-8 py-10">
          {/* 1. 3-Step Usage Workflow */}
          <section className="space-y-6">
            <div className="space-y-2 text-center max-w-3xl mx-auto">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Usage &amp; Workflow</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                How to Benchmark Domain Authority Before Writing Content
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Separate winnable SERPs from authority-heavy keywords in three focused steps.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {steps.map((step, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] p-5 sm:p-6 space-y-2 shadow-xs"
                >
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded-md bg-white dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-white/10">
                    STEP 0{idx + 1}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100">
                    {step.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-white/[0.02] border border-slate-200/70 dark:border-white/[0.06] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                <Users className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Built For:</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 font-medium">
                  <strong>Niche Publishers:</strong> Spot rising low-DR competitors in SERPs
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 font-medium">
                  <strong>Link Builders:</strong> Screen outreach prospect authority in bulk
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/[0.05] border border-slate-200 dark:border-white/[0.08] text-slate-700 dark:text-slate-300 font-medium">
                  <strong>SEO Agencies:</strong> Measure client authority gaps transparently
                </span>
              </div>
            </div>
          </section>

          {/* 2. 4-Card Bento Guide */}
          <section className="space-y-6">
            <div className="space-y-2 text-center max-w-3xl mx-auto">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-mono font-semibold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                <Layers className="w-3.5 h-3.5" />
                <span>Metric Transparency</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                Understanding Open PageRank &amp; Authority Momentum Signals
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Open PageRank is transparent link-graph math — learn how each signal helps you qualify ranking difficulty honestly.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] p-6 border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs uppercase font-mono">
                  <Award className="w-4 h-4" />
                  <span>0–10 Logarithmic Scale</span>
                </div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  1. Open PageRank (cPR) vs Moz DA / Ahrefs DR
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Powered by Keywords Everywhere&apos;s spam-filtered Open PageRank dataset, scores run from 0 to 10 on a logarithmic scale. Because each whole point reflects exponentially stronger link equity, a site at 5.2 is dramatically harder to outrank purely on authority than a 3.8 site.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] p-6 border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-semibold text-xs uppercase font-mono">
                  <Globe className="w-4 h-4" />
                  <span>Link Graph Breadth</span>
                </div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  2. Referring Domains &amp; Host Density
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Two domains with similar PageRank scores can have very different link profiles. Checking referring domains alongside cPR exposes whether authority comes from broad industry mentions or a few concentrated hubs.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] p-6 border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-xs uppercase font-mono">
                  <TrendingUp className="w-4 h-4" />
                  <span>Historical Velocity</span>
                </div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  3. 6m &amp; 12m Authority Momentum
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Static authority scores miss trajectory. Our 12-month sparklines highlight emerging sites actively earning links (+0.15 or more over 6 months) and legacy domains steadily losing equity.
                </p>
              </div>

              <div className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] p-6 border border-slate-200/80 dark:border-white/[0.08] space-y-3">
                <div className="flex items-center gap-2 text-violet-600 dark:text-violet-400 font-semibold text-xs uppercase font-mono">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Granular Host Precision</span>
                </div>
                <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">
                  4. Subdomain Host Evaluation
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Platform subdomains such as <span className="font-mono">project.github.io</span> or{' '}
                  <span className="font-mono">blog.example.com</span> shouldn&apos;t simply inherit a mega-domain&apos;s root power. Whenever host-level graph metrics exist, we surface the exact subdomain score and label it clearly.
                </p>
              </div>
            </div>
          </section>

          {/* 3. FAQ Accordion */}
          <section className="space-y-6">
            <div className="space-y-2 text-center max-w-3xl mx-auto">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
                Frequently Asked Questions
              </h2>
            </div>

            <div className="space-y-3 max-w-3xl mx-auto">
              {faqs.map((faq, index) => {
                const isOpen = openFaqIndex === index;
                return (
                  <div
                    key={index}
                    className={`rounded-2xl border transition-all ${
                      isOpen
                        ? 'bg-slate-50 dark:bg-white/[0.05] border-slate-300 dark:border-white/15 shadow-xs'
                        : 'bg-white dark:bg-slate-900/95 border-slate-200/90 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 shadow-xs'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleFaq(index)}
                      aria-controls={`faq-answer-${index}`}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 font-semibold text-xs sm:text-sm text-slate-800 dark:text-slate-100 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-500' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div
                        id={`faq-answer-${index}`}
                        role="region"
                        aria-hidden={!isOpen}
                        className="px-5 pb-4 pt-1 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-white/5 leading-relaxed"
                      >
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. Complementary Tools Dock */}
          <CompactToolDock currentTool="domain-authority-checker" />
        </div>
      </main>

      <Footer />
      <ProUpgradeModal isOpen={isProModalOpen} onClose={() => setIsProModalOpen(false)} />
    </div>
  );
}
