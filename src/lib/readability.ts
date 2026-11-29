import { ReadabilityMetrics } from '@/types/seo';

const PASSIVE_VOICE_REGEX =
  /\b(?:am|is|are|was|were|be|been|being)\s+(?:[a-z]+ly\s+)?(?:[a-z]{3,}ed|built|bought|caught|chosen|done|drawn|driven|eaten|fallen|felt|found|forgotten|given|gone|grown|heard|held|hidden|hit|kept|known|laid|led|left|lent|lost|made|meant|met|paid|put|read|ridden|risen|run|said|seen|sent|set|shown|shut|sung|sat|slept|spoken|spent|stood|stolen|struck|sworn|swept|swum|taken|taught|told|thought|thrown|understood|woken|worn|won|written)\b/i;

/**
 * Deterministic Syllable Counter
 */
export function countSyllables(word: string): number {
  const cleanWord = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!cleanWord) return 0;
  if (cleanWord.length <= 3) return 1;

  let processed = cleanWord;

  // Do not strip -le ending (e.g. smile, scale, table, file)
  if (!processed.endsWith('le')) {
    processed = processed.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '');
  }

  processed = processed.replace(/^y/, '');

  const vowelMatches = processed.match(/[aeiouy]{1,2}/g);
  const count = vowelMatches ? vowelMatches.length : 1;

  return Math.max(1, count);
}

function tokenizeWords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[''ʼ`]/g, '')
    .replace(/[-–—/]/g, ' ')
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && /^[a-z]+$/i.test(w));
}

/**
 * Calculates Flesch-Kincaid Readability, Tone, Passive Voice & Sentence Diagnostics
 */
export function calculateReadability(cleanText: string): ReadabilityMetrics {
  if (!cleanText || cleanText.trim().length === 0) {
    return {
      fleschReadingEase: 60,
      fleschGradeLevel: 8,
      gradeLabel: '8th-9th Grade (Standard)',
      toneLabel: 'Informative',
      totalSentences: 0,
      avgSentenceLength: 0,
      avgSyllablesPerWord: 0,
      complexWordsCount: 0,
      complexWordsPercentage: 0,
      totalWords: 0,
      readingTimeMinutes: 0,
      passiveVoiceCount: 0,
      passiveVoicePercentage: 0,
      hardSentences: [],
      complexWordsSample: [],
    };
  }

  // 1. Pre-process text to mask periods inside common abbreviations before sentence segmentation
  const sanitizedForSentences = cleanText.replace(
    /\b(e\.g|i\.e|dr|mr|mrs|ms|prof|vs|inc|ltd|co|corp|dept|est|approx|fig|vol|no|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec|u\.s|u\.k)\./gi,
    '$1'
  );

  const sentences = sanitizedForSentences
    .split(/(?:[.!?]+\s+|\n+)/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && tokenizeWords(s).length > 0);

  const totalSentences = Math.max(1, sentences.length);

  // 2. Word Tokenization & Syllable Counting (splits hyphenated terms cleanly)
  const words = tokenizeWords(cleanText);
  const actualWordCount = words.length;
  const totalWords = Math.max(1, actualWordCount);

  let totalSyllables = 0;
  let complexWordsCount = 0;
  const complexWordFreq = new Map<string, number>();

  words.forEach((word) => {
    const syllables = countSyllables(word);
    totalSyllables += syllables;
    if (syllables >= 3) {
      complexWordsCount++;
      complexWordFreq.set(word, (complexWordFreq.get(word) || 0) + 1);
    }
  });

  const complexWordsSample = Array.from(complexWordFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([word]) => word);

  // 3. Sentence-level diagnostics (hard sentences + passive voice)
  let passiveVoiceCount = 0;
  const hardSentences: NonNullable<ReadabilityMetrics['hardSentences']> = [];

  sentences.forEach((sentence) => {
    const sWords = tokenizeWords(sentence);
    if (PASSIVE_VOICE_REGEX.test(sentence)) {
      passiveVoiceCount++;
    }
    if (sWords.length >= 18) {
      hardSentences.push({
        text: sentence,
        wordCount: sWords.length,
        level: sWords.length >= 26 ? 'very-hard' : 'hard',
      });
    }
  });

  hardSentences.sort((a, b) => b.wordCount - a.wordCount);

  const avgSentenceLength = parseFloat((totalWords / totalSentences).toFixed(1));
  const avgSyllablesPerWord = parseFloat((totalSyllables / totalWords).toFixed(2));
  const complexWordsPercentage = parseFloat(((complexWordsCount / totalWords) * 100).toFixed(1));
  const passiveVoicePercentage = parseFloat(((passiveVoiceCount / totalSentences) * 100).toFixed(1));
  const readingTimeMinutes = Math.max(1, Math.ceil(actualWordCount / 200));

  // 4. Flesch Reading Ease Formula
  // Reading Ease = 206.835 - (1.015 * ASL) - (84.6 * ASW)
  let fleschReadingEase = 206.835 - 1.015 * avgSentenceLength - 84.6 * avgSyllablesPerWord;
  fleschReadingEase = Math.min(100, Math.max(0, parseFloat(fleschReadingEase.toFixed(1))));

  // 5. Flesch-Kincaid Grade Level Formula
  // Grade Level = (0.39 * ASL) + (11.8 * ASW) - 15.59
  let fleschGradeLevel = 0.39 * avgSentenceLength + 11.8 * avgSyllablesPerWord - 15.59;
  fleschGradeLevel = Math.max(1, parseFloat(fleschGradeLevel.toFixed(1)));

  // 6. Grade Level Label Mapping
  let gradeLabel = '8th-9th Grade (Standard)';
  if (fleschReadingEase >= 90) gradeLabel = '5th Grade (Very Easy)';
  else if (fleschReadingEase >= 80) gradeLabel = '6th Grade (Easy)';
  else if (fleschReadingEase >= 70) gradeLabel = '7th Grade (Fairly Easy)';
  else if (fleschReadingEase >= 60) gradeLabel = '8th-9th Grade (Standard)';
  else if (fleschReadingEase >= 50) gradeLabel = '10th-12th Grade (High School)';
  else if (fleschReadingEase >= 30) gradeLabel = 'College Level (Difficult)';
  else gradeLabel = 'Academic Level (Very Confusing)';

  // 7. Tone Classification
  let toneLabel: ReadabilityMetrics['toneLabel'] = 'Informative';
  if (fleschReadingEase >= 80) toneLabel = 'Conversational';
  else if (fleschReadingEase >= 60) toneLabel = 'Informative';
  else if (fleschReadingEase >= 40) toneLabel = 'Technical';
  else toneLabel = 'Academic / Academic Paper';

  return {
    fleschReadingEase,
    fleschGradeLevel,
    gradeLabel,
    toneLabel,
    totalSentences: sentences.length,
    avgSentenceLength,
    avgSyllablesPerWord,
    complexWordsCount,
    complexWordsPercentage,
    totalWords: actualWordCount,
    readingTimeMinutes: actualWordCount > 0 ? readingTimeMinutes : 0,
    passiveVoiceCount,
    passiveVoicePercentage,
    hardSentences: hardSentences.slice(0, 5),
    complexWordsSample,
  };
}
