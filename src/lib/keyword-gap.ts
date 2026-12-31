import { SinglePageAudit, KeywordGapAnalysis, KeywordGapItem, KeywordItem } from '@/types/seo';
import { STOP_WORDS } from './stopwords';
import { extractBrandTokens, isNoiseOrBrandPhrase } from './content-noise-filter';
import { evaluateTargetKeywordOnPage, getSignificantKeywordTokens } from './target-keyword-analyzer';
import { computeBm25Saturation, computeSerpRankWeight } from './math-stats';
import { buildStemmedPhraseKey } from './text-normalizer';
import { urlsMatch } from './url-utils';

/**
 * Computes zone salience multiplier for a phrase on a given page:
 * Title (3.0x) > H1 (2.5x) > H2/H3 (2.0x) > Opening 110w (1.5x) > Body (1.0x).
 */
function computeZoneMultiplier(audit: SinglePageAudit, lowerPhrase: string): number {
  let maxMult = 1.0;
  const title = (audit.meta?.title || '').toLowerCase();
  if (title.includes(lowerPhrase)) {
    maxMult = Math.max(maxMult, 3.0);
  }

  for (const h of audit.headings || []) {
    const hText = h.text.toLowerCase();
    if (hText.includes(lowerPhrase)) {
      if (h.level === 'h1') maxMult = Math.max(maxMult, 2.5);
      else if (h.level === 'h2' || h.level === 'h3') maxMult = Math.max(maxMult, 2.0);
    }
  }

  if ((audit.openingText || '').toLowerCase().includes(lowerPhrase)) {
    maxMult = Math.max(maxMult, 1.5);
  }

  return maxMult;
}

/**
 * Calculates Keyword Gap and Topic Overlap analysis across 2 to 5 competitor URLs
 * using BM25 length-normalized saturation, Zone Weighting, Morphological Stemming,
 * and SERP Rank / Competitor Consensus Salience.
 */
export function analyzeKeywordGaps(
  results: SinglePageAudit[],
  targetUrl?: string,
  targetKeyword?: string
): KeywordGapAnalysis {
  const validAudits = results.filter((r) => r.status === 'success');
  if (validAudits.length < 2) {
    return {
      totalUniqueKeywords: 0,
      targetPageUrl: targetUrl || '',
      yourPageMissingGaps: [],
      commonCoreKeywords: [],
      keywordGaps: [],
      allItems: [],
    };
  }

  const urls = validAudits.map((a) => a.url);
  const matchedTargetAudit = targetUrl ? validAudits.find((a) => urlsMatch(a.url, targetUrl)) : undefined;
  const primaryTargetUrl = matchedTargetAudit?.url || targetUrl || urls[0];
  const brandTokens = extractBrandTokens(validAudits);

  const avgDocWords = Math.max(
    150,
    validAudits.reduce((sum, a) => sum + Math.max(50, a.wordCount || 0), 0) / validAudits.length
  );

  // Map keyed by canonical stem phrase to merge morphological variants cleanly
  const gapMap = new Map<
    string,
    {
      displayCandidates: Map<string, number>;
      nGramType: '1-gram' | '2-gram' | '3-gram';
      presenceMap: { [url: string]: { count: number; density: number } };
      weightedScoreMap: { [url: string]: number };
    }
  >();

  const processGramList = (
    items: KeywordItem[],
    audit: SinglePageAudit,
    type: '1-gram' | '2-gram' | '3-gram'
  ) => {
    (items || []).forEach((item) => {
      const phrase = (item.phrase || '').trim();
      const lower = phrase.toLowerCase();
      if (!lower || lower.length <= 1) return;

      const tokens = lower.split(/\s+/).filter(Boolean);
      if (tokens.length === 0) return;

      if (type === '1-gram') {
        if (STOP_WORDS.has(lower) || /^\d+$/.test(lower)) return;
      } else {
        const first = tokens[0];
        const last = tokens[tokens.length - 1];
        if (STOP_WORDS.has(first) || STOP_WORDS.has(last)) return;
        if (tokens.every((t) => /^\d+$/.test(t))) return;
      }

      if (isNoiseOrBrandPhrase(lower, brandTokens)) return;

      const stemKey = buildStemmedPhraseKey(lower) || lower;
      const mapKey = `${type}::${stemKey}`;

      if (!gapMap.has(mapKey)) {
        const presenceMap: { [url: string]: { count: number; density: number } } = {};
        const weightedScoreMap: { [url: string]: number } = {};
        urls.forEach((u) => {
          presenceMap[u] = { count: 0, density: 0 };
          weightedScoreMap[u] = 0;
        });
        gapMap.set(mapKey, {
          displayCandidates: new Map<string, number>(),
          nGramType: type,
          presenceMap,
          weightedScoreMap,
        });
      }

      const entry = gapMap.get(mapKey)!;
      entry.displayCandidates.set(
        phrase,
        (entry.displayCandidates.get(phrase) || 0) + item.count
      );

      // Accumulate counts if morphological variants appeared on the same URL
      const prev = entry.presenceMap[audit.url];
      const mergedCount = prev.count + item.count;
      const mergedDensity = parseFloat(
        Math.min(100, prev.density + item.density).toFixed(2)
      );
      entry.presenceMap[audit.url] = { count: mergedCount, density: mergedDensity };

      const bm25Sat = computeBm25Saturation(
        mergedCount,
        audit.wordCount || 300,
        avgDocWords
      );
      const zoneMult = computeZoneMultiplier(audit, lower);
      entry.weightedScoreMap[audit.url] = Math.max(
        entry.weightedScoreMap[audit.url],
        bm25Sat * zoneMult
      );
    });
  };

  validAudits.forEach((audit) => {
    const { keywords } = audit;
    processGramList(keywords.fullOneGram ?? keywords.oneGram, audit, '1-gram');
    processGramList(keywords.fullTwoGram ?? keywords.twoGram, audit, '2-gram');
    processGramList(keywords.fullThreeGram ?? keywords.threeGram, audit, '3-gram');
  });

  const allItems: KeywordGapItem[] = [];
  const commonCoreKeywords: KeywordGapItem[] = [];
  const keywordGaps: KeywordGapItem[] = [];
  const yourPageMissingGaps: KeywordGapItem[] = [];
  const totalCompetitors = validAudits.filter((a) => a.url !== primaryTargetUrl).length;
  const salienceByPhrase = new Map<string, number>();

  gapMap.forEach((entry) => {
    // Pick most frequent clean display form for this stem cluster
    let bestPhrase = '';
    let bestFreq = -1;
    entry.displayCandidates.forEach((freq, cand) => {
      if (freq > bestFreq) {
        bestFreq = freq;
        bestPhrase = cand;
      }
    });
    if (!bestPhrase) return;

    const missingInUrls: string[] = [];
    let presentCount = 0;
    let competitorsUsingCount = 0;
    let maxDensity = 0;
    let topCompetitorUrl = urls[0];
    let compRankWeightedScoreSum = 0;
    let compRankWeightTotal = 0;

    validAudits.forEach((audit) => {
      const u = audit.url;
      const data = entry.presenceMap[u];
      const wScore = entry.weightedScoreMap[u] || 0;

      if (data && data.count > 0) {
        presentCount++;
        if (data.density > maxDensity) {
          maxDensity = data.density;
          topCompetitorUrl = u;
        }
        if (u !== primaryTargetUrl) {
          competitorsUsingCount++;
          const rWeight = computeSerpRankWeight(audit.serpRank);
          compRankWeightedScoreSum += wScore * rWeight;
          compRankWeightTotal += rWeight;
        }
      } else {
        missingInUrls.push(u);
      }
    });

    const isCommonCore =
      presentCount === urls.length ||
      (urls.length >= 3 && presentCount / urls.length >= 0.65);

    const targetData = entry.presenceMap[primaryTargetUrl] || { count: 0, density: 0 };
    const targetPageDensity = targetData.density;
    const targetPageCount = targetData.count;
    const targetWeightedScore = entry.weightedScoreMap[primaryTargetUrl] || 0;

    const avgCompWeightedScore =
      compRankWeightTotal > 0 ? compRankWeightedScoreSum / compRankWeightTotal : 0;
    const consensusRatio =
      totalCompetitors > 0 ? competitorsUsingCount / totalCompetitors : 0;

    // Salience combines competitor consensus^1.35 * rank/zone-weighted BM25 score
    const salienceScore = Math.pow(consensusRatio, 1.35) * avgCompWeightedScore;

    // Noise floor: at least 1 competitor must use it meaningfully (or >=2 competitors for 1-grams)
    const minConsensusForMissing =
      totalCompetitors >= 2
        ? entry.nGramType === '1-gram'
          ? Math.max(2, Math.ceil(totalCompetitors * 0.5))
          : 1
        : 1;

    const isTargetPageMissing =
      targetPageCount === 0 &&
      competitorsUsingCount >= minConsensusForMissing &&
      (salienceScore >= 0.55 || (totalCompetitors === 1 && avgCompWeightedScore >= 1.8));

    const isTargetPageUnderOptimized =
      targetPageCount > 0 &&
      competitorsUsingCount >= Math.max(1, Math.ceil(totalCompetitors * 0.5)) &&
      avgCompWeightedScore >= 1.5 &&
      targetWeightedScore < avgCompWeightedScore * 0.45;

    const gapItem: KeywordGapItem = {
      phrase: bestPhrase,
      nGramType: entry.nGramType,
      presenceMap: entry.presenceMap,
      isCommonCore,
      missingInUrls,
      maxDensity,
      topCompetitorUrl,
      targetPageDensity,
      targetPageCount,
      isTargetPageMissing,
      isTargetPageUnderOptimized,
    };

    salienceByPhrase.set(`${entry.nGramType}::${bestPhrase}`, salienceScore);
    allItems.push(gapItem);

    if (isCommonCore) {
      commonCoreKeywords.push(gapItem);
    }

    if (missingInUrls.length > 0 && salienceScore >= 0.45) {
      keywordGaps.push(gapItem);
    }

    if (isTargetPageMissing || isTargetPageUnderOptimized) {
      yourPageMissingGaps.push(gapItem);
    }
  });

  // Compute dedicated Primary Target Keyword benchmark across all audited pages
  const trimmedTargetKeyword = (targetKeyword || '').trim();
  const targetTokens = trimmedTargetKeyword ? getSignificantKeywordTokens(trimmedTargetKeyword) : [];

  let targetKeywordSummary: KeywordGapAnalysis['targetKeywordSummary'] = undefined;
  if (trimmedTargetKeyword) {
    const presenceMap: { [url: string]: { count: number; density: number } } = {};
    let targetPageCount = 0;
    let targetPageDensity = 0;
    let competitorMaxDensity = 0;
    let competitorDensitySum = 0;
    let topCompetitorUrl = primaryTargetUrl;

    validAudits.forEach((audit) => {
      const kwEval = evaluateTargetKeywordOnPage(audit, trimmedTargetKeyword);
      presenceMap[audit.url] = { count: kwEval.bodyCount, density: kwEval.bodyDensity };
      if (urlsMatch(audit.url, primaryTargetUrl)) {
        targetPageCount = kwEval.bodyCount;
        targetPageDensity = kwEval.bodyDensity;
      } else {
        competitorDensitySum += kwEval.bodyDensity;
        if (kwEval.bodyDensity > competitorMaxDensity) {
          competitorMaxDensity = kwEval.bodyDensity;
          topCompetitorUrl = audit.url;
        }
      }
    });

    targetKeywordSummary = {
      keyword: trimmedTargetKeyword,
      targetPageCount,
      targetPageDensity,
      competitorMaxDensity,
      competitorAvgDensity:
        totalCompetitors > 0
          ? parseFloat((competitorDensitySum / totalCompetitors).toFixed(2))
          : 0,
      topCompetitorUrl,
      presenceMap,
    };
  }

  const getRankScore = (item: KeywordGapItem): number => {
    const salience = salienceByPhrase.get(`${item.nGramType}::${item.phrase}`) || 0;
    const lower = item.phrase.toLowerCase();
    const relevanceBoost =
      targetTokens.length > 0 && targetTokens.some((tok) => lower.includes(tok)) ? 2.5 : 0;
    // Slight preference for specific 2-gram and 3-gram concepts over raw 1-grams
    const gramSpecificity = item.nGramType === '2-gram' ? 0.35 : item.nGramType === '3-gram' ? 0.25 : 0;
    return relevanceBoost + salience + gramSpecificity;
  };

  commonCoreKeywords.sort((a, b) => getRankScore(b) - getRankScore(a));
  keywordGaps.sort((a, b) => getRankScore(b) - getRankScore(a));
  yourPageMissingGaps.sort((a, b) => getRankScore(b) - getRankScore(a));
  allItems.sort((a, b) => getRankScore(b) - getRankScore(a));

  return {
    totalUniqueKeywords: allItems.length,
    targetPageUrl: primaryTargetUrl,
    targetKeywordSummary,
    yourPageMissingGaps,
    commonCoreKeywords,
    keywordGaps,
    allItems,
  };
}
