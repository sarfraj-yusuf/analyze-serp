import { SinglePageAudit, KeywordGapAnalysis, KeywordGapItem, KeywordItem } from '@/types/seo';
import { STOP_WORDS } from './stopwords';
import { extractBrandTokens, isNoiseOrBrandPhrase } from './content-noise-filter';
import { evaluateTargetKeywordOnPage, getSignificantKeywordTokens } from './target-keyword-analyzer';

/**
 * Calculates Keyword Gap and Topic Overlap analysis across 2 to 5 competitor URLs.
 * Identifies specific gaps missing on "Your Page" (targetUrl, defaults to URL #1).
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
  const primaryTargetUrl = targetUrl || urls[0];
  const brandTokens = extractBrandTokens(validAudits);

  // Map to hold aggregated keyword metrics across all URLs
  const gapMap = new Map<
    string,
    {
      phrase: string;
      nGramType: '1-gram' | '2-gram' | '3-gram';
      presenceMap: { [url: string]: { count: number; density: number } };
    }
  >();

  const processGramList = (
    items: KeywordItem[],
    auditUrl: string,
    type: '1-gram' | '2-gram' | '3-gram'
  ) => {
    (items || []).forEach((item) => {
      const phrase = (item.phrase || '').trim();
      const key = phrase.toLowerCase();
      if (!key || key.length <= 1) return;

      const tokens = key.split(/\s+/).filter(Boolean);
      if (tokens.length === 0) return;

      // Filter out 1-gram stopwords or pure numeric tokens
      if (type === '1-gram') {
        if (STOP_WORDS.has(key) || /^\d+$/.test(key)) return;
      } else {
        // For multi-word phrases, the first and last word cannot be a stopword
        const first = tokens[0];
        const last = tokens[tokens.length - 1];
        if (STOP_WORDS.has(first) || STOP_WORDS.has(last)) return;
        // Must contain at least one non-numeric token
        if (tokens.every((t) => /^\d+$/.test(t))) return;
      }

      // Filter out extracted domain/brand tokens and UI/legal boilerplate phrases
      if (isNoiseOrBrandPhrase(key, brandTokens)) return;

      if (!gapMap.has(key)) {
        const presenceMap: { [url: string]: { count: number; density: number } } = {};
        urls.forEach((u) => {
          presenceMap[u] = { count: 0, density: 0 };
        });
        gapMap.set(key, { phrase: item.phrase, nGramType: type, presenceMap });
      }

      const existing = gapMap.get(key)!;
      existing.presenceMap[auditUrl] = {
        count: item.count,
        density: item.density,
      };
    });
  };

  validAudits.forEach((audit) => {
    const { keywords } = audit;
    processGramList(keywords.fullOneGram ?? keywords.oneGram, audit.url, '1-gram');
    processGramList(keywords.fullTwoGram ?? keywords.twoGram, audit.url, '2-gram');
    processGramList(keywords.fullThreeGram ?? keywords.threeGram, audit.url, '3-gram');
  });

  const allItems: KeywordGapItem[] = [];
  const commonCoreKeywords: KeywordGapItem[] = [];
  const keywordGaps: KeywordGapItem[] = [];
  const yourPageMissingGaps: KeywordGapItem[] = [];
  const totalCompetitors = urls.filter((u) => u !== primaryTargetUrl).length;

  gapMap.forEach((entry) => {
    const missingInUrls: string[] = [];
    let presentCount = 0;
    let maxDensity = 0;
    let competitorTotalDensity = 0;
    let topCompetitorUrl = urls[0];

    urls.forEach((u) => {
      const data = entry.presenceMap[u];
      if (data && data.density > 0) {
        presentCount++;
        if (data.density > maxDensity) {
          maxDensity = data.density;
          topCompetitorUrl = u;
        }
        if (u !== primaryTargetUrl) {
          competitorTotalDensity += data.density;
        }
      } else {
        missingInUrls.push(u);
      }
    });

    const isCommonCore =
      presentCount === urls.length ||
      (urls.length >= 3 && presentCount / urls.length >= 0.7);

    const targetData = entry.presenceMap[primaryTargetUrl] || { count: 0, density: 0 };
    const targetPageDensity = targetData.density;
    const targetPageCount = targetData.count;

    const gapThreshold =
      entry.nGramType === '1-gram'
        ? 0.6
        : entry.nGramType === '2-gram'
        ? 0.25
        : 0.12;

    const isTargetPageMissing = targetPageDensity === 0 && maxDensity >= gapThreshold;
    const avgCompetitorDensity = totalCompetitors > 0 ? competitorTotalDensity / totalCompetitors : 0;
    const isTargetPageUnderOptimized =
      targetPageDensity > 0 &&
      avgCompetitorDensity >= targetPageDensity * 1.5 &&
      avgCompetitorDensity >= gapThreshold;

    const gapItem: KeywordGapItem = {
      phrase: entry.phrase,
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

    allItems.push(gapItem);

    if (isCommonCore) {
      commonCoreKeywords.push(gapItem);
    }

    if (missingInUrls.length > 0 && maxDensity >= gapThreshold) {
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
      if (audit.url === primaryTargetUrl) {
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

  const keywordRelevanceBoost = (phrase: string): number => {
    if (targetTokens.length === 0) return 0;
    const lower = phrase.toLowerCase();
    return targetTokens.some((tok) => lower.includes(tok)) ? 1 : 0;
  };

  // Sort common core keywords by relevance + max density descending
  commonCoreKeywords.sort(
    (a, b) => keywordRelevanceBoost(b.phrase) - keywordRelevanceBoost(a.phrase) || b.maxDensity - a.maxDensity
  );

  // Sort keyword gaps by relevance + max density descending
  keywordGaps.sort(
    (a, b) => keywordRelevanceBoost(b.phrase) - keywordRelevanceBoost(a.phrase) || b.maxDensity - a.maxDensity
  );

  // Sort your page missing gaps by relevance + max density descending
  yourPageMissingGaps.sort(
    (a, b) => keywordRelevanceBoost(b.phrase) - keywordRelevanceBoost(a.phrase) || b.maxDensity - a.maxDensity
  );

  // Sort all items by relevance + max density
  allItems.sort(
    (a, b) => keywordRelevanceBoost(b.phrase) - keywordRelevanceBoost(a.phrase) || b.maxDensity - a.maxDensity
  );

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
