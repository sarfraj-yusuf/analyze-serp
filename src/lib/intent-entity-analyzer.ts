import {
  SearchIntentData,
  TopicalEntity,
  KeywordAnalysis,
  HeadingItem,
  ContentFormatSignals,
  PageFormatType,
} from '@/types/seo';
import { isNoiseOrBrandPhrase } from './content-noise-filter';

export interface IntentAnalysisOptions {
  url?: string;
  contentFormat?: ContentFormatSignals;
  cleanBodyText?: string;
  schemaTypes?: string[];
}

/**
 * Multi-signal deterministic Search Intent & Page Format Classifier.
 * Evaluates URL path, Title, H1/H2s, N-grams, schema types, and page structure.
 */
export function analyzeSearchIntentAndEntities(
  title: string,
  headings: HeadingItem[],
  keywords: KeywordAnalysis,
  options?: IntentAnalysisOptions
): SearchIntentData {
  const urlLower = (options?.url || '').toLowerCase();
  const titleLower = (title || '').toLowerCase();
  const h1Lower = headings
    .filter((h) => h.level === 'h1')
    .map((h) => h.text.toLowerCase())
    .join(' ');
  const h2TextLower = headings
    .filter((h) => h.level === 'h2' || h.level === 'h3')
    .map((h) => h.text.toLowerCase())
    .join(' ');
  const bodySnippet = (options?.cleanBodyText || '').slice(0, 4000).toLowerCase();

  const combinedText = [
    titleLower,
    h1Lower,
    h2TextLower,
    ...(keywords.oneGram || []).map((k) => k.phrase),
    ...(keywords.twoGram || []).map((k) => k.phrase),
  ]
    .join(' ')
    .toLowerCase();

  const signalsFound: string[] = [];

  // 1. Weighted Search Intent Indicators
  const infoPatterns = ['how to', 'what is', 'guide', 'tutorial', 'examples', 'definition', 'tips', 'why', 'overview', 'step by step', 'explained', 'checklist'];
  const commercialPatterns = ['best', 'vs', 'versus', 'review', 'top ', 'compare', 'comparison', 'pricing', 'alternative', 'pros and cons', 'ranked', 'tested'];
  const transPatterns = ['buy', 'order', 'discount', 'coupon', 'checkout', 'download', 'sign up', 'get started', 'free trial', 'hire', 'book a demo'];
  const navPatterns = ['login', 'signin', 'official', 'portal', 'dashboard', 'account'];

  let infoScore = 0;
  let commScore = 0;
  let transScore = 0;
  let navScore = 0;

  const boostFromTitleOrUrl = (pattern: string) =>
    (titleLower.includes(pattern) ? 2.5 : 0) +
    (h1Lower.includes(pattern) ? 2.0 : 0) +
    (urlLower.includes(pattern.replace(/\s+/g, '-')) ? 2.0 : 0);

  infoPatterns.forEach((p) => {
    if (combinedText.includes(p)) {
      infoScore += (combinedText.split(p).length - 1) + boostFromTitleOrUrl(p);
      if (signalsFound.length < 6) signalsFound.push(`Informational: "${p}"`);
    }
  });

  commercialPatterns.forEach((p) => {
    if (combinedText.includes(p)) {
      commScore += (combinedText.split(p).length - 1) * 1.5 + boostFromTitleOrUrl(p);
      if (signalsFound.length < 6) signalsFound.push(`Commercial: "${p}"`);
    }
  });

  transPatterns.forEach((p) => {
    if (combinedText.includes(p)) {
      transScore += (combinedText.split(p).length - 1) * 1.8 + boostFromTitleOrUrl(p);
      if (signalsFound.length < 6) signalsFound.push(`Transactional: "${p}"`);
    }
  });

  navPatterns.forEach((p) => {
    if (combinedText.includes(p)) {
      navScore += (combinedText.split(p).length - 1) * 1.5 + boostFromTitleOrUrl(p);
      if (signalsFound.length < 6) signalsFound.push(`Navigational: "${p}"`);
    }
  });

  // Structural & price cues
  const hasPriceSignals = /(?:\$\d+|\d+\/mo|per month|free plan|pricing)/i.test(`${titleLower} ${h2TextLower} ${bodySnippet.slice(0, 1500)}`);
  if (hasPriceSignals) {
    commScore += 2.0;
  }
  if ((options?.contentFormat?.tableCount || 0) >= 1 && commScore > 0) {
    commScore += 1.5;
  }

  let primaryIntent: SearchIntentData['primaryIntent'] = 'INFORMATIONAL';
  let maxScore = infoScore;

  if (commScore > maxScore) {
    primaryIntent = 'COMMERCIAL';
    maxScore = commScore;
  }
  if (transScore > maxScore) {
    primaryIntent = 'TRANSACTIONAL';
    maxScore = transScore;
  }
  if (navScore > maxScore && navScore > 4) {
    primaryIntent = 'NAVIGATIONAL';
    maxScore = navScore;
  }

  const totalScores = infoScore + commScore + transScore + navScore || 1;
  const confidencePercent = Math.min(96, Math.max(55, Math.round((maxScore / totalScores) * 100) + 12));

  // 2. Page Format Classification
  const schemaSet = new Set((options?.schemaTypes || []).map((s) => s.toLowerCase()));
  const titleAndH1 = `${titleLower} ${h1Lower}`;
  let pageFormat: PageFormatType = 'REFERENCE_ARTICLE';

  if (/\b(tool|calculator|checker|generator|analyzer|simulator|converter|tester)\b/i.test(`${titleAndH1} ${urlLower}`)) {
    pageFormat = 'TOOL_INTERACTIVE';
  } else if (
    /\b(best|top\s*\d+|\d+\s+best|vs\.?|versus|alternatives?|compar(e|ison)|review|tested)\b/i.test(titleAndH1) ||
    /\/(best-|vs-|alternatives|compare)/i.test(urlLower)
  ) {
    pageFormat = 'LISTICLE_COMPARISON';
  } else if (
    /\b(how to|step[- ]by[- ]step|tutorial|guide|checklist|walkthrough)\b/i.test(titleAndH1) ||
    schemaSet.has('howto')
  ) {
    pageFormat = 'HOW_TO_GUIDE';
  } else if (
    schemaSet.has('product') ||
    schemaSet.has('softwareapplication') ||
    (/\/(pricing|product|features|solutions)\b/i.test(urlLower) && transScore + commScore > infoScore)
  ) {
    pageFormat = 'PRODUCT_LANDING';
  }

  // 3. Clean Topical Entity Extraction (Noise-filtered & Heading-prioritized)
  const topicalEntities: TopicalEntity[] = [];
  const emptyBrandSet = new Set<string>();
  const headingAllLower = `${titleLower} ${h1Lower} ${h2TextLower}`;

  const addEntity = (name: string, category: TopicalEntity['category'], count: number, density: number) => {
    if (isNoiseOrBrandPhrase(name, emptyBrandSet)) return;
    if (!topicalEntities.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
      topicalEntities.push({
        name,
        category,
        count,
        densityPercent: density,
      });
    }
  };

  const prioritizedTwoGrams = [...(keywords.twoGram || [])].sort((a, b) => {
    const aInHead = headingAllLower.includes(a.phrase.toLowerCase()) ? 1 : 0;
    const bInHead = headingAllLower.includes(b.phrase.toLowerCase()) ? 1 : 0;
    return bInHead - aInHead || b.count - a.count;
  });

  const prioritizedThreeGrams = [...(keywords.threeGram || [])].sort((a, b) => {
    const aInHead = headingAllLower.includes(a.phrase.toLowerCase()) ? 1 : 0;
    const bInHead = headingAllLower.includes(b.phrase.toLowerCase()) ? 1 : 0;
    return bInHead - aInHead || b.count - a.count;
  });

  prioritizedTwoGrams.slice(0, 8).forEach((item) => {
    addEntity(item.phrase, 'TOPIC_CONCEPT', item.count, item.density);
  });

  prioritizedThreeGrams.slice(0, 8).forEach((item) => {
    addEntity(item.phrase, 'TECHNICAL_TERM', item.count, item.density);
  });

  // 4. Actionable Recommendations based on intent & format
  const recommendations: string[] = [];

  if (primaryIntent === 'INFORMATIONAL') {
    recommendations.push('Structure content with clear H2/H3 subheadings and bullet lists to satisfy quick-answer user queries.');
    recommendations.push('Include an FAQ section or Table of Contents to target Google Featured Snippets and People Also Ask.');
  } else if (primaryIntent === 'COMMERCIAL') {
    recommendations.push('Include comparison tables, pros/cons breakdowns, and clear evaluation criteria to match commercial buyers.');
    recommendations.push('Add clear Call-To-Action (CTA) links and pricing context without burying key answers.');
  } else if (primaryIntent === 'TRANSACTIONAL') {
    recommendations.push('Surface pricing, trust signals, and primary CTA buttons cleanly above the fold.');
    recommendations.push('Optimize page speed and Product/SoftwareApplication schema for rich SERP features.');
  } else {
    recommendations.push('Ensure official brand title tags, logo schema, and direct navigation links are prominent.');
  }

  return {
    primaryIntent,
    pageFormat,
    confidencePercent,
    intentSignalsFound: signalsFound.slice(0, 5),
    topicalEntities: topicalEntities.slice(0, 8),
    recommendations,
  };
}
