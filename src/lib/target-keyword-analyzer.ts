import { STOP_WORDS } from './stopwords';
import {
  KeywordMatchQuality,
  SinglePageAudit,
  TargetKeywordPageAnalysis,
} from '@/types/seo';

/**
 * Normalizes text for boundary-safe phrase and token matching.
 */
export function normalizeKeywordText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[''ʼ`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts significant non-stopword tokens for partial-match evaluation.
 * Falls back to all alphanumeric tokens if the query consists purely of stopwords.
 */
export function getSignificantKeywordTokens(keyword: string): string[] {
  const words = normalizeKeywordText(keyword).split(' ').filter(Boolean);
  if (words.length === 0) return [];
  const filtered = words.filter((w) => w.length > 1 && !STOP_WORDS.has(w));
  return filtered.length > 0 ? filtered : words;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Counts exact whole-phrase occurrences in already-normalized text.
 */
export function countNormalizedPhrase(normalizedHaystack: string, normalizedPhrase: string): number {
  if (!normalizedHaystack || !normalizedPhrase) return 0;
  const regex = new RegExp(`(?:^|\\s)${escapeRegExp(normalizedPhrase)}(?=\\s|$)`, 'g');
  const matches = normalizedHaystack.match(regex);
  return matches ? matches.length : 0;
}

/**
 * Evaluates whether text contains an exact phrase, partial token coverage, or neither.
 */
function matchFieldText(
  rawText: string | undefined | null,
  normalizedKeyword: string,
  significantTokens: string[]
): KeywordMatchQuality {
  if (!rawText || !normalizedKeyword) return 'missing';
  const normalized = normalizeKeywordText(rawText);
  if (!normalized) return 'missing';

  if (countNormalizedPhrase(normalized, normalizedKeyword) > 0) {
    return 'exact';
  }

  if (significantTokens.length === 0) return 'missing';

  const haystackTokens = new Set(normalized.split(' ').filter(Boolean));
  const matchedCount = significantTokens.filter((t) => haystackTokens.has(t)).length;

  // Single-token queries must match the exact token (possibly plural/stem prefix only if >=4 chars)
  if (significantTokens.length === 1) {
    const single = significantTokens[0];
    if (single.length >= 4) {
      for (const tok of haystackTokens) {
        if (tok === `${single}s` || tok === `${single}es` || `${tok}s` === single) {
          return 'partial';
        }
      }
    }
    return 'missing';
  }

  const requiredPartialCount =
    significantTokens.length === 2
      ? 2
      : Math.max(2, Math.ceil(significantTokens.length * 0.7));

  return matchedCount >= requiredPartialCount ? 'partial' : 'missing';
}

function resolveSlugInfo(pageUrl: string): { isRootUrl: boolean; slugText: string } {
  try {
    const parsed = new URL(pageUrl);
    const cleanPath = parsed.pathname.replace(/^\/+|\/+$/g, '');
    return {
      isRootUrl: cleanPath.length === 0,
      slugText: cleanPath,
    };
  } catch {
    return { isRootUrl: false, slugText: pageUrl };
  }
}

function estimateBodyFromNGrams(
  audit: SinglePageAudit,
  normalizedKeyword: string,
  rawTokensCount: number
): { count: number; density: number } | null {
  const kwList = audit.keywords;
  if (!kwList) return null;

  const pools =
    rawTokensCount === 1
      ? [kwList.fullOneGram || [], kwList.oneGram || []]
      : rawTokensCount === 2
      ? [kwList.fullTwoGram || [], kwList.twoGram || []]
      : rawTokensCount === 3
      ? [kwList.fullThreeGram || [], kwList.threeGram || []]
      : [];

  for (const pool of pools) {
    const hit = pool.find((item) => normalizeKeywordText(item.phrase) === normalizedKeyword);
    if (hit) {
      return { count: hit.count, density: hit.density };
    }
  }

  return null;
}

/**
 * Evaluates a target keyword deterministically across on-page SEO signals,
 * body mentions/density, opening paragraph prominence, and URL slug.
 */
export function evaluateTargetKeywordOnPage(
  audit: SinglePageAudit,
  targetKeyword: string,
  fullBodyText?: string
): TargetKeywordPageAnalysis {
  const trimmedKeyword = (targetKeyword || '').trim();
  const normalizedKeyword = normalizeKeywordText(trimmedKeyword);
  const rawTokens = normalizedKeyword.split(' ').filter(Boolean);
  const significantTokens = getSignificantKeywordTokens(trimmedKeyword);

  // If the exact same keyword was already evaluated server-side with full body text,
  // preserve its bodyCount/bodyDensity when client components re-run without fullBodyText.
  const precomputedMatch =
    audit.targetKeywordAnalysis &&
    normalizeKeywordText(audit.targetKeywordAnalysis.keyword) === normalizedKeyword
      ? audit.targetKeywordAnalysis
      : null;

  const titleMatch = matchFieldText(audit.meta?.title, normalizedKeyword, significantTokens);
  const h1List = (audit.headings || []).filter((h) => h.level === 'h1').map((h) => h.text);
  const h1Match = matchFieldText(h1List.join(' | '), normalizedKeyword, significantTokens);

  const subheadings = (audit.headings || []).filter((h) => h.level === 'h2' || h.level === 'h3');
  let subheadingMatches = 0;
  for (const sh of subheadings) {
    const q = matchFieldText(sh.text, normalizedKeyword, significantTokens);
    if (q !== 'missing') subheadingMatches++;
  }

  const descriptionMatch = matchFieldText(
    audit.meta?.description,
    normalizedKeyword,
    significantTokens
  );

  const { isRootUrl, slugText } = resolveSlugInfo(audit.url);
  const slugMatch: KeywordMatchQuality = isRootUrl
    ? 'exact'
    : matchFieldText(slugText, normalizedKeyword, significantTokens);

  const openingSource =
    (fullBodyText
      ? fullBodyText.trim().split(/\s+/).slice(0, 110).join(' ')
      : audit.openingText) || '';
  const openingMatch = matchFieldText(openingSource, normalizedKeyword, significantTokens);

  // Body count & density resolution
  let bodyCount = 0;
  let bodyDensity = 0;

  if (fullBodyText && normalizedKeyword) {
    const normBody = normalizeKeywordText(fullBodyText);
    bodyCount = countNormalizedPhrase(normBody, normalizedKeyword);
    const totalWords = Math.max(1, audit.wordCount || normBody.split(' ').filter(Boolean).length);
    bodyDensity = parseFloat(((bodyCount / totalWords) * 100).toFixed(2));
  } else if (precomputedMatch) {
    bodyCount = precomputedMatch.bodyCount;
    bodyDensity = precomputedMatch.bodyDensity;
  } else if (normalizedKeyword) {
    const ngramHit = estimateBodyFromNGrams(audit, normalizedKeyword, rawTokens.length);
    if (ngramHit) {
      bodyCount = ngramHit.count;
      bodyDensity = ngramHit.density;
    } else if (openingMatch === 'exact') {
      // At least 1 exact occurrence confirmed in opening body excerpt
      bodyCount = countNormalizedPhrase(normalizeKeywordText(openingSource), normalizedKeyword);
      const totalWords = Math.max(1, audit.wordCount || 1);
      bodyDensity = parseFloat(((bodyCount / totalWords) * 100).toFixed(2));
    }
  }

  // Overall significant-token coverage across page signals + N-grams/body
  const tokenSurfaceParts = [
    audit.meta?.title || '',
    audit.meta?.description || '',
    ...(audit.headings || []).map((h) => h.text),
    openingSource,
    fullBodyText || '',
    ...((audit.keywords?.fullOneGram || audit.keywords?.oneGram || []).map((k) => k.phrase)),
  ];
  const combinedTokenSet = new Set(
    normalizeKeywordText(tokenSurfaceParts.join(' ')).split(' ').filter(Boolean)
  );
  const coveredTokens =
    significantTokens.length > 0
      ? significantTokens.filter((t) => combinedTokenSet.has(t)).length
      : 0;
  const tokenCoveragePercent =
    significantTokens.length > 0
      ? Math.round((coveredTokens / significantTokens.length) * 100)
      : 0;

  // Stuffing guard: 1-grams > 3.0% or multi-word > 2.5% (and at least 3 mentions)
  const stuffingThreshold = rawTokens.length === 1 ? 3.0 : 2.5;
  const isStuffing = bodyCount >= 3 && bodyDensity > stuffingThreshold;

  // Weighted keyword score (0 - 100)
  let keywordScore = 0;
  keywordScore += titleMatch === 'exact' ? 25 : titleMatch === 'partial' ? 16 : 0;
  keywordScore += h1Match === 'exact' ? 20 : h1Match === 'partial' ? 12 : 0;
  keywordScore += openingMatch === 'exact' ? 15 : openingMatch === 'partial' ? 9 : 0;
  keywordScore += subheadingMatches > 0 ? 10 : 0;
  keywordScore += descriptionMatch === 'exact' ? 5 : descriptionMatch === 'partial' ? 3 : 0;
  keywordScore += isRootUrl
    ? 5
    : slugMatch === 'exact'
    ? 5
    : slugMatch === 'partial'
    ? 3
    : 0;

  if (isStuffing) {
    keywordScore += 8;
  } else if (bodyCount >= 2 || bodyDensity >= 0.25) {
    keywordScore += 20;
  } else if (bodyCount === 1) {
    keywordScore += 14;
  } else if (tokenCoveragePercent >= 66) {
    keywordScore += 7;
  }

  keywordScore = Math.min(100, Math.max(0, keywordScore));

  const status: TargetKeywordPageAnalysis['status'] =
    keywordScore >= 75
      ? 'Strong'
      : keywordScore >= 45
      ? 'Partial'
      : keywordScore >= 20
      ? 'Weak'
      : 'Missing';

  const inTitle = titleMatch !== 'missing';
  const inH1 = h1Match !== 'missing';
  const inMetaDescription = descriptionMatch !== 'missing';
  const inSubheadings = subheadingMatches > 0;
  const inUrlSlug = slugMatch !== 'missing';
  const inOpeningText = openingMatch !== 'missing';

  const missingSignals: string[] = [];
  if (!inTitle) missingSignals.push('Title tag');
  if (!inH1) missingSignals.push('H1 heading');
  if (!inOpeningText) missingSignals.push('First 100 words');
  if (bodyCount === 0) missingSignals.push('Body copy');
  if (!inSubheadings) missingSignals.push('H2/H3 subheadings');
  if (!inMetaDescription) missingSignals.push('Meta description');
  if (!isRootUrl && !inUrlSlug) missingSignals.push('URL slug');

  return {
    keyword: trimmedKeyword,
    keywordScore,
    status,
    inTitle,
    titleMatch,
    inH1,
    h1Match,
    inMetaDescription,
    descriptionMatch,
    inSubheadings,
    subheadingMatches,
    inUrlSlug,
    isRootUrl,
    inOpeningText,
    openingMatch,
    bodyCount,
    bodyDensity,
    isStuffing,
    tokenCoveragePercent,
    missingSignals,
  };
}
