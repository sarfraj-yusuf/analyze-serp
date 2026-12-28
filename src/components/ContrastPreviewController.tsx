'use client';

import React, { useState, useEffect } from 'react';
import {
  ContrastReportData,
  calculateContrastRatio,
  hexToRgb,
  generateSuggestedColors,
} from '@/lib/contrast-analyzer';
import {
  CheckCircle2,
  XCircle,
  Sparkles,
  ArrowLeftRight,
  ArrowRight,
  Type,
  Copy,
  Check,
  AlertTriangle,
  ShieldCheck,
  Info,
} from 'lucide-react';

interface ContrastPreviewControllerProps {
  report?: ContrastReportData | null;
  customFg?: string;
  customBg?: string;
  onFgChange?: (hex: string) => void;
  onBgChange?: (hex: string) => void;
  onSwitchToPicker?: (fg?: string, bg?: string) => void;
}

type TextScale = 'body' | 'button' | 'heading';

const UI_PRESETS = [
  { label: 'Emerald CTA', fg: '#000000', bg: '#10B981', text: 'Get Started Now' },
  { label: 'Dark Surface', fg: '#F1F5F9', bg: '#0F172A', text: 'Readable Dark Card' },
  { label: 'Light Paper', fg: '#1E293B', bg: '#FFFFFF', text: 'Clean Editorial Copy' },
  { label: 'Warning Alert', fg: '#92400E', bg: '#FEF3C7', text: 'Low Contrast Warning' },
];

export const ContrastPreviewController: React.FC<ContrastPreviewControllerProps> = ({
  report,
  customFg: controlledFg,
  customBg: controlledBg,
  onFgChange,
  onBgChange,
  onSwitchToPicker,
}) => {
  const [internalFg, setInternalFg] = useState<string>('#1E293B');
  const [internalBg, setInternalBg] = useState<string>('#FFFFFF');
  const [previewText, setPreviewText] = useState<string>('The quick brown fox jumps over the lazy dog.');
  const [textScale, setTextScale] = useState<TextScale>('body');
  const [copiedCss, setCopiedCss] = useState(false);

  const customFg = controlledFg ?? internalFg;
  const customBg = controlledBg ?? internalBg;

  const setCustomFg = (hex: string) => {
    setInternalFg(hex);
    onFgChange?.(hex);
  };

  const setCustomBg = (hex: string) => {
    setInternalBg(hex);
    onBgChange?.(hex);
  };

  // Sync picker when a new uncontrolled URL audit report arrives
  useEffect(() => {
    if (report && report.pairs.length > 0 && controlledFg === undefined && controlledBg === undefined) {
      const firstFailing =
        report.pairs.find((p) => !(p.isLargeText ? p.wcagAaLarge : p.wcagAaNormal)) ||
        report.pairs[0];
      setInternalFg(firstFailing.fgColor);
      setInternalBg(firstFailing.bgColor);
    }
  }, [report, controlledFg, controlledBg]);

  const liveRatio = calculateContrastRatio(hexToRgb(customFg), hexToRgb(customBg));
  const isAaNormal = liveRatio >= 4.5;
  const isAaLarge = liveRatio >= 3.0;
  const isAaaNormal = liveRatio >= 7.0;

  const suggestions = generateSuggestedColors(customFg, customBg, 4.5);

  const handleSwapColors = () => {
    const nextFg = customBg;
    const nextBg = customFg;
    setCustomFg(nextFg);
    setCustomBg(nextBg);
  };

  const applySuggestedColors = () => {
    setCustomFg(suggestions.suggestedFg);
    setCustomBg(suggestions.suggestedBg);
  };

  const handleCopyCss = async () => {
    const css = `color: ${customFg};\nbackground-color: ${customBg}; /* Contrast ${liveRatio}:1 */`;
    try {
      await navigator.clipboard.writeText(css);
      setCopiedCss(true);
      setTimeout(() => setCopiedCss(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  // If a URL audit report is provided, render the URL Audit Results view
  if (report) {
    const lh = report.lighthouseAudit;

    return (
      <div className="space-y-6">
        {/* Audit Summary Card */}
        <div className="glass-panel p-6 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div
              className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${
                report.overallScore >= 80
                  ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10'
                  : report.overallScore >= 50
                  ? 'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10'
                  : 'text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10'
              }`}
            >
              <span className="text-xl font-bold font-mono">{report.overallScore}%</span>
              <span className="text-[9px] font-bold uppercase tracking-wider opacity-75">Pass</span>
            </div>

            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
                Website Color Contrast Audit
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {report.passedAaCount} of {report.totalPairsAudited} element pairs pass WCAG AA &bull;{' '}
                {report.passedAaaCount} pass AAA
              </p>
            </div>
          </div>

          {report.brandPalette.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mr-1">Palette:</span>
              {report.brandPalette.slice(0, 6).map((hex, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    onSwitchToPicker?.(customFg, hex);
                  }}
                  className="w-6 h-6 rounded-md border border-slate-300 dark:border-white/20 cursor-pointer hover:scale-110 transition-transform"
                  style={{ backgroundColor: hex }}
                  title={`Test ${hex} as background in Color Picker`}
                  aria-label={`Test palette color ${hex} in Color Picker`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Optional Real Chrome Lighthouse Verification Card */}
        {lh && (
          <div
            className={`p-5 rounded-2xl border space-y-3 ${
              lh.status === 'pass'
                ? 'bg-emerald-500/5 border-emerald-500/25'
                : lh.status === 'fail'
                ? 'bg-rose-500/5 border-rose-500/25'
                : 'bg-slate-100/70 dark:bg-white/[0.03] border-slate-200/80 dark:border-white/[0.08]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${
                    lh.status === 'pass'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : lh.status === 'fail'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500'
                  }`}
                />
                <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                  Chrome Lighthouse Computed Contrast Check
                </span>
              </div>

              <div className="flex items-center gap-2">
                {lh.score !== null && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300">
                    Accessibility: {lh.score}/100
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${
                    lh.status === 'pass'
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                      : lh.status === 'fail'
                      ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25'
                      : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-white/10'
                  }`}
                >
                  {lh.status === 'pass'
                    ? '0 Chrome Violations'
                    : lh.status === 'fail'
                    ? `${lh.failingCount} Chrome Violation${lh.failingCount === 1 ? '' : 's'}`
                    : 'Unavailable'}
                </span>
              </div>
            </div>

            {lh.status === 'pass' && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Real Chromium rendering passed the Lighthouse <code className="font-mono">color-contrast</code> audit across visible page elements.
              </p>
            )}

            {lh.status === 'unavailable' && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lh.errorMessage || 'Chrome Lighthouse check could not complete for this URL. Showing deterministic CSS cascade results below.'}
              </p>
            )}

            {lh.status === 'fail' && lh.items.length > 0 && (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {lh.items.map((item, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-rose-200/80 dark:border-rose-500/20 space-y-1 text-xs"
                  >
                    <div className="font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300 truncate" title={item.selector}>
                      {item.selector}
                    </div>
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {item.explanation}
                    </p>
                    {item.snippet && (
                      <code className="block text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate bg-slate-100 dark:bg-black/30 px-2 py-1 rounded">
                        {item.snippet}
                      </code>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Clean Element Pair Cards */}
        {report.pairs.length === 0 ? (
          <div className="p-6 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/[0.08] text-center text-xs text-slate-500 dark:text-slate-400">
            No visible text elements (buttons, headings, paragraphs, or links) could be extracted from static HTML for this page. Enable <strong>Deep Chrome Scan</strong> to inspect client-rendered UI.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {report.pairs.map((pair, idx) => {
              const passed = pair.isLargeText ? pair.wcagAaLarge : pair.wcagAaNormal;
              const thresholdLabel = pair.isLargeText ? 'Large >=3.0:1' : 'Normal >=4.5:1';
              const resolutionLabel =
                pair.resolution === 'explicit'
                  ? 'CSS Matched'
                  : pair.resolution === 'inherited'
                  ? 'Inherited'
                  : 'Partial / Fallback';

              return (
                <div
                  key={idx}
                  className="p-4 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/[0.08] space-y-3 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs sm:text-sm text-slate-800 dark:text-slate-100 truncate">
                      {pair.element}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase shrink-0 ${
                        passed
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                          : 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20'
                      }`}
                    >
                      {pair.ratio}:1 &bull; {passed ? 'PASS AA' : 'FAIL AA'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10">
                      {thresholdLabel}
                    </span>
                    <span
                      title={pair.sourceNote}
                      className={`px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${
                        pair.resolution === 'explicit'
                          ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20'
                          : pair.resolution === 'inherited'
                          ? 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-slate-300 border-slate-200/70 dark:border-white/10'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20'
                      }`}
                    >
                      {pair.resolution === 'partial' && <AlertTriangle className="w-2.5 h-2.5" />}
                      <span>{resolutionLabel}</span>
                    </span>
                  </div>

                  <div
                    className="px-4 py-3 rounded-xl border text-center font-semibold text-xs"
                    style={{
                      backgroundColor: pair.bgColor,
                      color: pair.fgColor,
                      borderColor: 'rgba(148, 163, 184, 0.25)',
                    }}
                  >
                    Sample {pair.element}
                  </div>

                  {!passed && pair.suggestedFgColor && (
                    <div className="p-2 rounded-lg bg-emerald-500/5 border border-emerald-500/20 text-[11px] text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 truncate">
                        <Info className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">
                          Suggested fix: <strong className="font-mono">{pair.suggestedFgColor}</strong> on{' '}
                          <strong className="font-mono">{pair.suggestedBgColor}</strong>
                        </span>
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>
                      Text <strong className="text-slate-800 dark:text-slate-200">{pair.fgColor}</strong> &middot; BG{' '}
                      <strong className="text-slate-800 dark:text-slate-200">{pair.bgColor}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onSwitchToPicker?.(pair.fgColor, pair.bgColor);
                      }}
                      className="text-emerald-700 dark:text-emerald-400 hover:underline font-sans font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open in Picker</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Default Clean Color Picker View
  return (
    <div className="glass-panel p-5 sm:p-7 rounded-2xl border border-slate-200/80 dark:border-white/[0.08] shadow-sm space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column (5 Cols): Color Controls */}
        <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            {/* Foreground */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] space-y-2">
              <label htmlFor="contrast-fg-hex" className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                <span>Text Color (Foreground)</span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{customFg}</span>
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label="Pick text color"
                  value={/^#[0-9A-Fa-f]{6}$/.test(customFg) ? customFg : '#1E293B'}
                  onChange={(e) => setCustomFg(e.target.value.toUpperCase())}
                  className="w-9 h-9 rounded-lg cursor-pointer border-0 bg-transparent shrink-0"
                />
                <input
                  id="contrast-fg-hex"
                  type="text"
                  value={customFg}
                  onChange={(e) => setCustomFg(e.target.value.toUpperCase())}
                  className="flex-1 px-3 py-2 rounded-lg glass-input font-mono text-xs font-semibold uppercase"
                />
              </div>
            </div>

            {/* Swap Button */}
            <div className="flex justify-center -my-1">
              <button
                type="button"
                onClick={handleSwapColors}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 text-xs font-medium inline-flex items-center gap-1.5 border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
                title="Swap text and background colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Swap Colors</span>
              </button>
            </div>

            {/* Background */}
            <div className="p-3.5 rounded-xl bg-white dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] space-y-2">
              <label htmlFor="contrast-bg-hex" className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-between">
                <span>Background Color</span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{customBg}</span>
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  type="color"
                  aria-label="Pick background color"
                  value={/^#[0-9A-Fa-f]{6}$/.test(customBg) ? customBg : '#FFFFFF'}
                  onChange={(e) => setCustomBg(e.target.value.toUpperCase())}
                  className="w-9 h-9 rounded-lg cursor-pointer border-0 bg-transparent shrink-0"
                />
                <input
                  id="contrast-bg-hex"
                  type="text"
                  value={customBg}
                  onChange={(e) => setCustomBg(e.target.value.toUpperCase())}
                  className="flex-1 px-3 py-2 rounded-lg glass-input font-mono text-xs font-semibold uppercase"
                />
              </div>
            </div>

            {/* Preview Text */}
            <div className="space-y-1">
              <label htmlFor="contrast-preview-text" className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Sample Text
              </label>
              <input
                id="contrast-preview-text"
                type="text"
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                className="w-full px-3 py-2 rounded-lg glass-input text-xs"
                placeholder="Type sample text..."
              />
            </div>
          </div>

          {/* Quick Presets */}
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
              Presets:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {UI_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setCustomFg(preset.fg);
                    setCustomBg(preset.bg);
                    setPreviewText(preset.text);
                  }}
                  className="px-2 py-1 rounded-md text-[11px] font-medium border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.03] hover:border-emerald-500/40 text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-slate-300 dark:border-white/20"
                    style={{ backgroundColor: preset.bg }}
                  />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column (7 Cols): Single Clear Ratio + Live Preview */}
        <div className="lg:col-span-7 flex flex-col justify-between space-y-4">
          {/* Score & WCAG Status Header */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Contrast Ratio
              </div>
              <div className="text-3xl font-bold font-mono tabular-nums text-slate-800 dark:text-slate-100 leading-tight">
                {liveRatio} : 1
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: 'AA Normal (4.5:1)', pass: isAaNormal },
                { label: 'AA Large (3:1)', pass: isAaLarge },
                { label: 'AAA (7:1)', pass: isAaaNormal },
              ].map((badge) => (
                <span
                  key={badge.label}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border ${
                    badge.pass
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                      : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {badge.pass ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  <span>{badge.label}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Live Preview Box */}
          <div
            className="flex-1 p-6 sm:p-8 rounded-2xl border border-slate-200/80 dark:border-white/10 flex flex-col items-center justify-center text-center min-h-[170px] transition-colors"
            style={{ backgroundColor: customBg, color: customFg }}
          >
            {textScale === 'heading' ? (
              <div className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
                {previewText}
              </div>
            ) : textScale === 'body' ? (
              <p className="text-sm sm:text-base leading-relaxed max-w-md">
                {previewText}
              </p>
            ) : (
              <span
                className="px-5 py-2.5 rounded-xl font-bold text-sm border"
                style={{ backgroundColor: customBg, color: customFg, borderColor: customFg }}
              >
                {previewText}
              </span>
            )}
          </div>

          {/* Bottom Controls: Specimen Scale + Fix & Copy */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/[0.08] text-xs">
              <Type className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-1" />
              {(
                [
                  { id: 'body', label: 'Body' },
                  { id: 'button', label: 'Button' },
                  { id: 'heading', label: 'Heading' },
                ] as const
              ).map((scale) => (
                <button
                  key={scale.id}
                  type="button"
                  onClick={() => setTextScale(scale.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    textScale === scale.id
                      ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-xs font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
                  }`}
                >
                  {scale.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {!isAaNormal && (
                <button
                  type="button"
                  onClick={applySuggestedColors}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Fix Contrast</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyCss}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedCss ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCss ? 'CSS Copied' : 'Copy CSS'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
