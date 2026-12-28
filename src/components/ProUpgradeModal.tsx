'use client';

import React from 'react';
import { X, Check, Sparkles, Clock } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { WaitlistForm } from '@/components/WaitlistForm';

interface ProUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = ({ isOpen, onClose }) => {
  const modalRef = useFocusTrap({ isOpen, onClose });
  const showPricing = process.env.NEXT_PUBLIC_SHOW_PRICING === 'true';

  if (!isOpen) return null;

  if (!showPricing) {
    return (
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
      >
        <div
          ref={modalRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pro-modal-title"
          className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 border border-slate-200/90 dark:border-white/10 shadow-2xl space-y-5 overflow-hidden text-slate-800 dark:text-slate-100"
        >
          <div className="absolute -top-20 -right-20 w-56 h-56 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none will-change-transform" />

          <button
            onClick={onClose}
            aria-label="Close Pro waitlist modal"
            className="absolute top-5 right-5 p-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-500 dark:text-gray-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all cursor-pointer border border-slate-200 dark:border-white/10"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="text-center space-y-2 pt-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              <Clock className="w-3.5 h-3.5" />
              <span>Pro Coming Soon</span>
            </div>

            <h3 id="pro-modal-title" className="text-xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
              AnalyzeSERP Pro is coming soon
            </h3>

            <p className="text-xs text-slate-600 dark:text-gray-300 max-w-sm mx-auto leading-relaxed">
              All core tools are currently free to use. Join the waitlist to get notified when Pro plans launch.
            </p>
          </div>

          <WaitlistForm source="upgrade_modal" />
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pro-modal-title"
        className="relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl p-6 sm:p-7 border border-slate-200/90 dark:border-white/10 shadow-2xl space-y-6 overflow-hidden text-slate-800 dark:text-slate-100"
      >
        {/* Decorative ambient background glow */}
        <div className="absolute -top-20 -right-20 w-56 h-56 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none will-change-transform" />
        <div className="absolute -bottom-20 -left-20 w-56 h-56 bg-cyan-500/20 rounded-full blur-3xl pointer-events-none will-change-transform" />

        {/* Close Button */}
        <button
          onClick={onClose}
          aria-label="Close pricing details modal"
          className="absolute top-5 right-5 p-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-500 dark:text-gray-300 hover:text-slate-800 dark:hover:text-slate-100 transition-all cursor-pointer border border-slate-200 dark:border-white/10"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center space-y-2 pt-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Public Beta Free Access</span>
          </div>

          <h3 id="pro-modal-title" className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-slate-100 tracking-tight">
            AnalyzeSERP Pro <span className="text-emerald-600 dark:text-emerald-400 font-bold">(Valued at $19/mo)</span> is 100% FREE during Public Beta!
          </h3>

          <p className="text-xs text-slate-600 dark:text-gray-300 max-w-md mx-auto leading-relaxed">
            All features, multi-URL competitor audits, readability grade metrics, and white-label PDF report exports are currently unlocked for early adopters.
          </p>
        </div>

        {/* Pricing Card */}
        <div className="p-5 rounded-2xl bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/40 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="text-xs text-slate-600 dark:text-gray-400 font-semibold uppercase tracking-wider">Public Beta Status</div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">$0</span>
              <span className="line-through text-xs text-slate-400">$19 / month</span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-sm shadow-emerald-500/20 transition-all cursor-pointer shrink-0 w-full sm:w-auto"
          >
            Start Using Free Now
          </button>
        </div>

        {/* Feature List */}
        <div className="space-y-2 text-xs">
          <div className="flex items-center gap-2.5 text-slate-700 dark:text-gray-300">
            <div className="p-1 rounded-full bg-emerald-500/20 text-emerald-500 shrink-0">
              <Check className="w-3.5 h-3.5" />
            </div>
            <span>Unlimited Competitor On-Page & Technical Audits</span>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700 dark:text-gray-300">
            <div className="p-1 rounded-full bg-emerald-500/20 text-emerald-500 shrink-0">
              <Check className="w-3.5 h-3.5" />
            </div>
            <span>1-Gram, 2-Gram & 3-Gram Keyword Gap Extraction</span>
          </div>

          <div className="flex items-center gap-2.5 text-slate-700 dark:text-gray-300">
            <div className="p-1 rounded-full bg-emerald-500/20 text-emerald-500 shrink-0">
              <Check className="w-3.5 h-3.5" />
            </div>
            <span>White-Label Branded Client PDF Report Exports</span>
          </div>
        </div>
      </div>
    </div>
  );
};
