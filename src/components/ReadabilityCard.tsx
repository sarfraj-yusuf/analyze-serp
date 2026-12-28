import React, { useState, useEffect } from 'react';
import { ReadabilityMetrics } from '@/types/seo';
import {
  AlignLeft,
  Hash,
  Percent,
  Sparkles,
  MessageSquare,
  AlertTriangle,
  MicOff,
  CheckCircle2,
} from 'lucide-react';
import dynamic from 'next/dynamic';

const AiSimplifyModal = dynamic(
  () => import('./AiSimplifyModal').then((mod) => mod.AiSimplifyModal),
  { ssr: false }
);

interface ReadabilityCardProps {
  readability: ReadabilityMetrics;
  sampleText?: string;
  onApplyText?: (simplifiedText: string) => void;
}

export const ReadabilityCard: React.FC<ReadabilityCardProps> = ({
  readability,
  sampleText = '',
  onApplyText,
}) => {
  const defaultExcerpt =
    sampleText.trim() ||
    (readability.hardSentences || []).slice(0, 3).map((s) => s.text).join(' ') ||
    '';

  const [isSimplifyModalOpen, setIsSimplifyModalOpen] = useState(false);
  const [customText, setCustomText] = useState(defaultExcerpt);

  useEffect(() => {
    setCustomText(defaultExcerpt);
  }, [defaultExcerpt]);

  const {
    fleschReadingEase,
    fleschGradeLevel,
    gradeLabel,
    toneLabel,
    totalSentences,
    avgSentenceLength,
    avgSyllablesPerWord,
    complexWordsCount,
    complexWordsPercentage,
    passiveVoiceCount = 0,
    passiveVoicePercentage = 0,
    hardSentences = [],
    complexWordsSample = [],
  } = readability;

  // Badge Color
  const easeColor =
    fleschReadingEase >= 80
      ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
      : fleschReadingEase >= 60
      ? 'text-cyan-600 dark:text-cyan-400 border-cyan-500/40 bg-cyan-500/10'
      : fleschReadingEase >= 40
      ? 'text-amber-600 dark:text-amber-400 border-amber-500/40 bg-amber-500/10'
      : 'text-purple-600 dark:text-purple-400 border-purple-500/40 bg-purple-500/10';

  const hasActionableHighlights = hardSentences.length > 0 || complexWordsSample.length > 0;

  return (
    <div className="space-y-6">
      {/* Overview Score Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-slate-50/70 dark:bg-white/[0.02] border border-slate-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className={`w-20 h-20 rounded-2xl border-2 flex flex-col items-center justify-center shrink-0 shadow-md ${easeColor}`}>
            <span className="text-2xl font-bold">{fleschReadingEase}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">/ 100 Ease</span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider border ${easeColor}`}>
                {gradeLabel}
              </span>
            </div>
            <h4 className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-1">Readability &amp; Tone Profile</h4>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              Evaluated via Flesch-Kincaid sentence length, syllable metrics, and passive voice detection.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-center shadow-sm">
            <div className="text-[10px] text-slate-500 dark:text-gray-400 uppercase font-semibold">Content Tone</div>
            <div className="text-sm font-extrabold text-cyan-600 dark:text-cyan-400 mt-0.5">{toneLabel}</div>
          </div>

          <div className="px-4 py-2 rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-center shadow-sm">
            <div className="text-[10px] text-slate-500 dark:text-gray-400 uppercase font-semibold">Grade Level</div>
            <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5">Grade {fleschGradeLevel}</div>
          </div>
        </div>
      </div>

      {/* Contextual AI Plain-English Rewriter Opportunity */}
      {(fleschReadingEase < 65 || fleschGradeLevel > 10 || passiveVoicePercentage > 20) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-950 dark:text-amber-200">
          <div className="flex items-start sm:items-center gap-2.5">
            <Sparkles className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Readability Opportunity:</strong> Text is currently rated at <strong>{gradeLabel}</strong>
              {passiveVoicePercentage > 20 ? ` with ${passiveVoicePercentage}% passive voice` : ''}. Simplifying sentences to 7th–8th grade increases comprehension and lowers bounce rate.
            </span>
          </div>

          <button
            type="button"
            onClick={() => setIsSimplifyModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-all cursor-pointer shadow-2xs self-start sm:self-auto active:scale-98"
          >
            <Sparkles className="size-3.5" />
            <span>AI Plain-English Rewriter</span>
            <span className="text-[10px] font-mono bg-amber-950/15 px-1.5 py-0.5 rounded text-slate-950 font-bold">1 Credit</span>
          </button>
        </div>
      )}

      {/* Detail Metrics Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
            <AlignLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Sentence Length</span>
          </div>
          <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {avgSentenceLength} <span className="text-xs font-normal text-slate-500 dark:text-gray-400">words/sent</span>
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
            <Hash className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>Syllables per Word</span>
          </div>
          <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {avgSyllablesPerWord} <span className="text-xs font-normal text-slate-500 dark:text-gray-400">avg</span>
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
            <Percent className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Complex Words</span>
          </div>
          <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {complexWordsPercentage}% <span className="text-xs font-normal text-slate-500 dark:text-gray-400">({complexWordsCount})</span>
          </div>
        </div>

        <div className="bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
            <MicOff className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            <span>Passive Voice</span>
          </div>
          <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {passiveVoicePercentage}% <span className="text-xs font-normal text-slate-500 dark:text-gray-400">({passiveVoiceCount})</span>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-slate-50/70 dark:bg-white/[0.02] p-4 rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <div className="text-xs text-slate-500 dark:text-gray-400 flex items-center gap-1.5 mb-1">
            <MessageSquare className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            <span>Total Sentences</span>
          </div>
          <div className="text-lg font-extrabold text-slate-800 dark:text-slate-100">
            {totalSentences} <span className="text-xs font-normal text-slate-500 dark:text-gray-400">sentences</span>
          </div>
        </div>
      </div>

      {/* Actionable Highlights: Long Sentences & Complex Words */}
      {hasActionableHighlights && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 space-y-4 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <h5 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              What to Simplify
            </h5>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Target: &lt; 18 words per sentence
            </span>
          </div>

          {hardSentences.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                <span>Long Sentences to Shorten ({hardSentences.length})</span>
              </div>
              <div className="space-y-2">
                {hardSentences.map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border text-xs leading-relaxed flex flex-col sm:flex-row sm:items-start justify-between gap-2 ${
                      item.level === 'very-hard'
                        ? 'bg-rose-500/5 border-rose-500/25 text-slate-800 dark:text-slate-200'
                        : 'bg-amber-500/5 border-amber-500/25 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <p className="line-clamp-3">{item.text}</p>
                    <div className="flex items-center gap-1.5 shrink-0 self-start">
                      <span
                        className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold ${
                          item.level === 'very-hard'
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {item.wordCount} words
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomText(item.text);
                          setIsSimplifyModalOpen(true);
                        }}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-[10px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 inline-flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Sparkles className="size-2.5" />
                        <span>Simplify</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>All sentences are concise (&lt; 18 words).</span>
            </div>
          )}

          {complexWordsSample.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Complex Words (3+ Syllables)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {complexWordsSample.map((word) => (
                  <span
                    key={word}
                    className="px-2 py-0.5 rounded-md text-[11px] font-mono bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-white/10"
                  >
                    {word}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* AI Plain-English Simplify Modal */}
      {isSimplifyModalOpen && (
        <AiSimplifyModal
          isOpen={isSimplifyModalOpen}
          onClose={() => setIsSimplifyModalOpen(false)}
          text={customText || 'Enter or paste complex website sentences here to simplify them for web searchers.'}
          onApply={(simplified) => {
            setCustomText(simplified);
            onApplyText?.(simplified);
          }}
        />
      )}
    </div>
  );
};
