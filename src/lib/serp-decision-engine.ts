import {
  SinglePageAudit,
  SerpAlignmentReport,
  SerpConsensusPattern,
  EvidenceRecommendation,
  TargetKeywordPageAnalysis,
  AuditWorkspaceMode,
  SerpPaaItem,
  PageFormatType,
} from '@/types/seo';
import { analyzeKeywordGaps } from './keyword-gap';
import { evaluateTargetKeywordOnPage } from './target-keyword-analyzer';
import {
  extractBrandTokens,
  isNoiseOrBrandPhrase,
  extractPageTopicTokens,
  computeTopicOverlapPercent,
} from './content-noise-filter';
import {
  computeDistributionStats,
  computeContinuousDepthScore,
  computeSerpRankWeight,
} from './math-stats';
import { computeHybridHeadingSimilarity } from './text-normalizer';
import { urlsMatch } from './url-utils';

function normalizeHeadingText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const FORMAT_LABELS: Record<PageFormatType, string> = {
  LISTICLE_COMPARISON: 'Comparison / Listicle Guide',
  HOW_TO_GUIDE: 'Step-by-Step How-To Guide',
  PRODUCT_LANDING: 'Product / Pricing Landing Page',
  TOOL_INTERACTIVE: 'Interactive Tool / Calculator',
  REFERENCE_ARTICLE: 'Informational Article',
};

function getFormatLabel(format?: string): string {
  if (format && format in FORMAT_LABELS) {
    return FORMAT_LABELS[format as PageFormatType];
  }
  return FORMAT_LABELS.REFERENCE_ARTICLE;
}

const RICH_SCHEMA_TYPES = [
  'Article',
  'BlogPosting',
  'NewsArticle',
  'Product',
  'SoftwareApplication',
  'FAQPage',
  'HowTo',
  'Review',
  'AggregateRating',
];

/**
 * Tier-1 Mathematical Decision Engine:
 * Uses Median/IQR benchmarks, BM25 zone-weighted keyword gaps, hybrid stemmed+concept
 * heading clustering, content format & schema @type parity, SERP rank weighting,
 * and optional Open PageRank domain authority signals.
 */
export function analyzeSerpAlignment(
  results: SinglePageAudit[],
  targetUrlInput?: string,
  targetKeywordInput?: string,
  options?: { mode?: AuditWorkspaceMode; peopleAlsoAsk?: SerpPaaItem[] }
): SerpAlignmentReport {
  const auditMode: AuditWorkspaceMode = options?.mode || 'compare';
  const peopleAlsoAsk: SerpPaaItem[] = options?.peopleAlsoAsk || [];
  const validResults = results.filter((r) => r.status === 'success');

  if (validResults.length === 0) {
    return {
      alignmentScore: 0,
      opportunityCount: 0,
      verdictHeadline: 'No valid audit data available.',
      verdictSubtext: 'Please check URL inputs and retry.',
      highImpactCount: 0,
      improvementsCount: 0,
      strengthsCount: 0,
      targetUrl: targetUrlInput || '',
      targetKeyword: targetKeywordInput || '',
      auditMode,
      peopleAlsoAsk,
      top3Opportunities: [],
      serpConsensusPatterns: [],
      technicalHygiene: {
        isCrawlable: false,
        isIndexable: false,
        hasHttps: false,
        hasCanonicalMatch: false,
        issues: ['Failed to load web pages.'],
      },
      evidenceActions: [],
      dontTouchStrengths: [],
    };
  }

  const matchedTarget = targetUrlInput
    ? validResults.find((r) => urlsMatch(r.url, targetUrlInput))
    : undefined;
  const targetAudit = matchedTarget || validResults[0];
  const competitors = validResults.filter((r) => !urlsMatch(r.url, targetAudit.url));

  const totalAuditsCount = validResults.length;
  const compCount = competitors.length;
  const trimmedTargetKeyword = (targetKeywordInput || '').trim();

  // ── 0. TARGET KEYWORD EVALUATION ──
  const targetKeywordBreakdown: TargetKeywordPageAnalysis | undefined = trimmedTargetKeyword
    ? evaluateTargetKeywordOnPage(targetAudit, trimmedTargetKeyword)
    : undefined;
  const competitorBreakdowns: TargetKeywordPageAnalysis[] = trimmedTargetKeyword
    ? competitors.map((c) => evaluateTargetKeywordOnPage(c, trimmedTargetKeyword))
    : [];

  const competitorKeywordCoverage =
    trimmedTargetKeyword && compCount > 0
      ? {
          keyword: trimmedTargetKeyword,
          competitorsInTitle: competitorBreakdowns.filter((b) => b.inTitle).length,
          competitorsInH1: competitorBreakdowns.filter((b) => b.inH1).length,
          competitorsInDescription: competitorBreakdowns.filter((b) => b.inMetaDescription).length,
          competitorsInOpening: competitorBreakdowns.filter((b) => b.inOpeningText).length,
          avgCompetitorDensity: parseFloat(
            (
              competitorBreakdowns.reduce((acc, b) => acc + b.bodyDensity, 0) / compCount
            ).toFixed(2)
          ),
          avgCompetitorScore: Math.round(
            competitorBreakdowns.reduce((acc, b) => acc + b.keywordScore, 0) / compCount
          ),
        }
      : undefined;

  // ── 1. TECHNICAL HYGIENE & CRAWLABILITY ──
  const techIssues: string[] = [];
  const isCrawlable = targetAudit.status === 'success' && targetAudit.wordCount > 0;
  const robotsStatus = targetAudit.robotsValidation?.status;
  const xRobotsBlocked = Boolean(
    targetAudit.technicalAudit?.xRobotsTag &&
      /\b(?:noindex|none)\b/i.test(targetAudit.technicalAudit.xRobotsTag)
  );
  const metaRobotsBlocked = Boolean(
    targetAudit.meta.robotsDirective &&
      /\b(?:noindex|none)\b/i.test(targetAudit.meta.robotsDirective)
  );
  const isIndexable = robotsStatus !== 'BLOCKED' && !metaRobotsBlocked && !xRobotsBlocked;
  const hasHttps = targetAudit.technicalAudit?.hasHttps ?? targetAudit.url.startsWith('https://');
  let hasCanonicalMatch = true;
  if (targetAudit.meta.canonicalUrl) {
    try {
      const targetHost = new URL(targetAudit.url).hostname.replace(/^www\./i, '');
      const canonicalHost = new URL(targetAudit.meta.canonicalUrl).hostname.replace(/^www\./i, '');
      hasCanonicalMatch = targetHost === canonicalHost;
    } catch {
      hasCanonicalMatch = false;
    }
  }

  if (!isCrawlable) techIssues.push('Page HTML payload is empty or blocked from scraping.');
  if (!isIndexable) techIssues.push('Robots directive or robots.txt prohibits indexing (noindex/disallow).');
  if (!hasHttps) techIssues.push('Page lacks SSL/HTTPS security protocol.');
  if (!hasCanonicalMatch) techIssues.push('Canonical tag points to an external domain.');

  const technicalHygiene = {
    isCrawlable,
    isIndexable,
    hasHttps,
    hasCanonicalMatch,
    issues: techIssues,
  };

  // ── 2. OUTLIER-RESISTANT DISTRIBUTION STATS (MEDIAN + IQR) ──
  const benchmarkPool = compCount > 0 ? competitors : validResults;
  const wordStats = computeDistributionStats(benchmarkPool.map((c) => c.wordCount || 0));
  const targetWordMin = Math.max(300, Math.round(Math.min(wordStats.q1 || wordStats.median * 0.8, wordStats.median * 0.85)));
  const targetWordMax = Math.max(targetWordMin + 200, Math.round(Math.max(wordStats.q3, wordStats.median * 1.25)));
  const wordCountBenchmark = {
    median: Math.round(wordStats.median),
    q1: Math.round(wordStats.q1),
    q3: Math.round(wordStats.q3),
    targetMin: targetWordMin,
    targetMax: targetWordMax,
  };

  // ── 3. SERP PATTERN CONSENSUS EXTRACTION ──
  const serpConsensusPatterns: SerpConsensusPattern[] = [];

  // A. Search Intent & Page Format Consensus (rank-weighted)
  const intentWeights: Record<string, number> = {};
  const formatWeights: Record<string, number> = {};
  validResults.forEach((r) => {
    const rw = computeSerpRankWeight(r.serpRank);
    const intent = r.searchIntent?.primaryIntent || 'INFORMATIONAL';
    const format = r.searchIntent?.pageFormat || 'REFERENCE_ARTICLE';
    intentWeights[intent] = (intentWeights[intent] || 0) + rw;
    formatWeights[format] = (formatWeights[format] || 0) + rw;
  });

  const dominantIntent =
    Object.entries(intentWeights).sort((a, b) => b[1] - a[1])[0]?.[0] || 'INFORMATIONAL';
  const intentMatchCount = validResults.filter(
    (r) => (r.searchIntent?.primaryIntent || 'INFORMATIONAL') === dominantIntent
  ).length;
  const dominantIntentRatio = Math.round((intentMatchCount / totalAuditsCount) * 100);
  const targetIntent = targetAudit.searchIntent?.primaryIntent || 'INFORMATIONAL';
  const isIntentMatched = targetIntent === dominantIntent;

  serpConsensusPatterns.push({
    frequencyRatio: `${intentMatchCount}/${totalAuditsCount}`,
    frequencyPercent: dominantIntentRatio,
    patternType: 'INTENT',
    title: `${dominantIntent.charAt(0) + dominantIntent.slice(1).toLowerCase()} Search Intent Focus`,
    description: `${intentMatchCount} of ${totalAuditsCount} pages match ${dominantIntent.toLowerCase()} search intent.`,
    isPresentOnTarget: isIntentMatched,
  });

  // Page Format Consensus
  const compFormatCounts: Record<string, number> = {};
  benchmarkPool.forEach((r) => {
    const fmt = r.searchIntent?.pageFormat || 'REFERENCE_ARTICLE';
    compFormatCounts[fmt] = (compFormatCounts[fmt] || 0) + 1;
  });
  const dominantFormatEntry = Object.entries(compFormatCounts).sort((a, b) => b[1] - a[1])[0];
  const dominantFormat = (dominantFormatEntry?.[0] || 'REFERENCE_ARTICLE') as PageFormatType;
  const dominantFormatCount = dominantFormatEntry?.[1] || 0;
  const targetFormat = targetAudit.searchIntent?.pageFormat || 'REFERENCE_ARTICLE';
  const isFormatMatched = targetFormat === dominantFormat || dominantFormatCount < Math.ceil(benchmarkPool.length * 0.5);

  if (compCount > 0 && dominantFormatCount >= Math.ceil(compCount * 0.5)) {
    serpConsensusPatterns.push({
      frequencyRatio: `${dominantFormatCount}/${compCount}`,
      frequencyPercent: Math.round((dominantFormatCount / compCount) * 100),
      patternType: 'INTENT',
      title: `Dominant Page Format: ${getFormatLabel(dominantFormat)}`,
      description: `${dominantFormatCount} of ${compCount} competitors rank as a ${getFormatLabel(dominantFormat).toLowerCase()}.`,
      isPresentOnTarget: isFormatMatched,
    });
  }

  // B. Median Content Depth Benchmark
  const depthScore = computeContinuousDepthScore(targetAudit.wordCount || 0, wordStats);
  const targetHasSufficientDepth = (targetAudit.wordCount || 0) >= targetWordMin;
  const compAboveMinCount = competitors.filter((c) => (c.wordCount || 0) >= targetWordMin).length;

  let compFaqCount = 0;
  let compSchemaCount = 0;
  let compRichSchemaCount = 0;
  let compTableCount = 0;
  let compListCount = 0;
  let compTocCount = 0;
  let compAuthorCount = 0;
  let compFreshnessCount = 0;

  const richSchemaFreq = new Map<string, number>();

  competitors.forEach((c) => {
    const hasFaqHeading = c.headings.some((h) => /faq|frequently asked|questions/i.test(h.text));
    if (hasFaqHeading) compFaqCount++;
    if (c.meta.hasJsonLdSchema) compSchemaCount++;

    const types = c.meta.schemaTypes || [];
    const richTypes = types.filter((t) => RICH_SCHEMA_TYPES.includes(t));
    if (richTypes.length > 0) compRichSchemaCount++;
    richTypes.forEach((t) => richSchemaFreq.set(t, (richSchemaFreq.get(t) || 0) + 1));

    if ((c.contentFormat?.tableCount || 0) >= 1) compTableCount++;
    if ((c.contentFormat?.listCount || 0) >= 2) compListCount++;
    if (c.contentFormat?.tocDetected) compTocCount++;
    if (c.contentFormat?.hasAuthorSignal) compAuthorCount++;
    if (c.contentFormat?.freshnessDate) compFreshnessCount++;
  });

  const targetHasFaq = targetAudit.headings.some((h) => /faq|frequently asked|questions/i.test(h.text));
  const targetRichTypes = (targetAudit.meta.schemaTypes || []).filter((t) => RICH_SCHEMA_TYPES.includes(t));
  const topCompetitorRichSchema = Array.from(richSchemaFreq.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];

  if (compCount > 0) {
    serpConsensusPatterns.push({
      frequencyRatio: `${compAboveMinCount}/${compCount}`,
      frequencyPercent: Math.round((compAboveMinCount / compCount) * 100),
      patternType: 'STRUCTURE',
      title: `Median Content Depth (${wordCountBenchmark.median.toLocaleString()} words)`,
      description: `Competitor IQR target range: ${targetWordMin.toLocaleString()}–${targetWordMax.toLocaleString()} words (your page: ${(targetAudit.wordCount || 0).toLocaleString()}w).`,
      isPresentOnTarget: targetHasSufficientDepth,
    });

    if (compFaqCount >= 1 || targetHasFaq) {
      serpConsensusPatterns.push({
        frequencyRatio: `${compFaqCount}/${compCount}`,
        frequencyPercent: Math.round((compFaqCount / compCount) * 100),
        patternType: 'STRUCTURE',
        title: 'Dedicated FAQ / User Question Section',
        description: `${compFaqCount} of ${compCount} competitors feature a structured FAQ section.`,
        isPresentOnTarget: targetHasFaq,
      });
    }

    if (compTableCount >= Math.ceil(compCount * 0.5) || (targetAudit.contentFormat?.tableCount || 0) >= 1) {
      serpConsensusPatterns.push({
        frequencyRatio: `${compTableCount}/${compCount}`,
        frequencyPercent: Math.round((compTableCount / compCount) * 100),
        patternType: 'STRUCTURE',
        title: 'Structured Comparison / Data Tables',
        description: `${compTableCount} of ${compCount} competitors use HTML tables to summarize comparisons or specs.`,
        isPresentOnTarget: (targetAudit.contentFormat?.tableCount || 0) >= 1,
      });
    }

    if (compListCount >= Math.ceil(compCount * 0.5)) {
      serpConsensusPatterns.push({
        frequencyRatio: `${compListCount}/${compCount}`,
        frequencyPercent: Math.round((compListCount / compCount) * 100),
        patternType: 'STRUCTURE',
        title: 'Scannable Lists & Step Breakdowns',
        description: `${compListCount} of ${compCount} competitors structure key takeaways with multi-item lists.`,
        isPresentOnTarget: (targetAudit.contentFormat?.listCount || 0) >= 2,
      });
    }

    serpConsensusPatterns.push({
      frequencyRatio: `${compRichSchemaCount || compSchemaCount}/${compCount}`,
      frequencyPercent: Math.round(((compRichSchemaCount || compSchemaCount) / compCount) * 100),
      patternType: 'SCHEMA',
      title: topCompetitorRichSchema
        ? `Rich JSON-LD Schema (e.g. ${topCompetitorRichSchema})`
        : 'JSON-LD Structured Data Schema',
      description: topCompetitorRichSchema
        ? `${compRichSchemaCount} of ${compCount} competitors ship rich-result JSON-LD (${Array.from(richSchemaFreq.keys()).slice(0, 3).join(', ')}).`
        : `${compSchemaCount} of ${compCount} competitors implement JSON-LD schema markup.`,
      isPresentOnTarget: topCompetitorRichSchema ? targetRichTypes.length > 0 : targetAudit.meta.hasJsonLdSchema,
    });

    if (compAuthorCount >= Math.ceil(compCount * 0.5) || compFreshnessCount >= Math.ceil(compCount * 0.5)) {
      const eeatCompCount = Math.max(compAuthorCount, compFreshnessCount);
      const targetHasEeat = Boolean(
        targetAudit.contentFormat?.hasAuthorSignal || targetAudit.contentFormat?.freshnessDate
      );
      serpConsensusPatterns.push({
        frequencyRatio: `${eeatCompCount}/${compCount}`,
        frequencyPercent: Math.round((eeatCompCount / compCount) * 100),
        patternType: 'STRUCTURE',
        title: 'E-E-A-T Author & Freshness Signals',
        description: `${compAuthorCount}/${compCount} expose author attribution and ${compFreshnessCount}/${compCount} expose visible/schema update dates.`,
        isPresentOnTarget: targetHasEeat,
      });
    }

    const compHeadingHierarchyCount = competitors.filter(
      (c) => c.headings.some((h) => h.level === 'h2') && c.headings.some((h) => h.level === 'h3')
    ).length;
    const targetHasHierarchy =
      targetAudit.headings.some((h) => h.level === 'h2') && targetAudit.headings.some((h) => h.level === 'h3');

    serpConsensusPatterns.push({
      frequencyRatio: `${compHeadingHierarchyCount}/${compCount}`,
      frequencyPercent: Math.round((compHeadingHierarchyCount / compCount) * 100),
      patternType: 'STRUCTURE',
      title: 'Multi-Tier Heading Structure (H2 & H3)',
      description: `${compHeadingHierarchyCount} of ${compCount} competitors organize content with structured H2 sections and nested H3 subheadings.`,
      isPresentOnTarget: targetHasHierarchy,
    });

    const compAltCoverageCount = competitors.filter(
      (c) => c.imageAudit.totalImages > 0 && c.imageAudit.missingAltCount === 0
    ).length;
    const targetHasAltCoverage = targetAudit.imageAudit.totalImages === 0 || targetAudit.imageAudit.missingAltCount === 0;

    serpConsensusPatterns.push({
      frequencyRatio: `${compAltCoverageCount}/${compCount}`,
      frequencyPercent: Math.round((compAltCoverageCount / compCount) * 100),
      patternType: 'STRUCTURE',
      title: 'Descriptive Image Alt Text Attributes',
      description: `${compAltCoverageCount} of ${compCount} competitors maintain complete descriptive ALT attributes across all images.`,
      isPresentOnTarget: targetHasAltCoverage,
    });
  }

  // F. Target Keyword Placement Consensus
  if (trimmedTargetKeyword && targetKeywordBreakdown && competitorKeywordCoverage && compCount > 0) {
    serpConsensusPatterns.push({
      frequencyRatio: `${competitorKeywordCoverage.competitorsInTitle}/${compCount}`,
      frequencyPercent: Math.round((competitorKeywordCoverage.competitorsInTitle / compCount) * 100),
      patternType: 'KEYWORD',
      title: `Target Keyword in Title Tag ("${trimmedTargetKeyword}")`,
      description: `${competitorKeywordCoverage.competitorsInTitle} of ${compCount} competitors include your target keyword in their SEO title tag.`,
      isPresentOnTarget: targetKeywordBreakdown.inTitle,
    });

    serpConsensusPatterns.push({
      frequencyRatio: `${competitorKeywordCoverage.competitorsInH1}/${compCount}`,
      frequencyPercent: Math.round((competitorKeywordCoverage.competitorsInH1 / compCount) * 100),
      patternType: 'KEYWORD',
      title: `Target Keyword in H1 Heading`,
      description: `${competitorKeywordCoverage.competitorsInH1} of ${compCount} competitors use "${trimmedTargetKeyword}" (or all core terms) in their main H1 heading.`,
      isPresentOnTarget: targetKeywordBreakdown.inH1,
    });

    serpConsensusPatterns.push({
      frequencyRatio: `${competitorKeywordCoverage.competitorsInOpening}/${compCount}`,
      frequencyPercent: Math.round((competitorKeywordCoverage.competitorsInOpening / compCount) * 100),
      patternType: 'KEYWORD',
      title: `Target Keyword in Opening Copy`,
      description: `${competitorKeywordCoverage.competitorsInOpening} of ${compCount} competitors introduce the target keyword within the first ~100 words.`,
      isPresentOnTarget: targetKeywordBreakdown.inOpeningText,
    });
  }

  // ── 4. EVIDENCE-BASED ACTION RECOMMENDATIONS (IMPACT x EFFORT) ──
  const evidenceActions: EvidenceRecommendation[] = [];

  if (trimmedTargetKeyword && targetKeywordBreakdown) {
    if (!targetKeywordBreakdown.inTitle) {
      evidenceActions.push({
        id: 'target-kw-title',
        title: `Add "${trimmedTargetKeyword}" to Title Tag`,
        action: `Place "${trimmedTargetKeyword}" near the start of your <title> tag while staying under 60 characters.`,
        evidence: competitorKeywordCoverage
          ? `${competitorKeywordCoverage.competitorsInTitle}/${compCount} ranking competitors include this keyword in their title tag.`
          : 'Target keyword is currently missing from your page title tag.',
        businessImpact: 'Title tag relevance is one of the strongest direct ranking and SERP click-through signals for your target query.',
        isMissing: true,
        impact: 'HIGH',
        effort: 'LOW',
        quadrant: 'DO_FIRST',
        category: 'ONPAGE',
      });
    }

    if (!targetKeywordBreakdown.inH1) {
      evidenceActions.push({
        id: 'target-kw-h1',
        title: `Include "${trimmedTargetKeyword}" in H1 Heading`,
        action: `Update your primary H1 heading to clearly feature "${trimmedTargetKeyword}".`,
        evidence: competitorKeywordCoverage
          ? `${competitorKeywordCoverage.competitorsInH1}/${compCount} competitors feature this keyword in their H1.`
          : 'Target keyword is missing from your main H1 heading.',
        businessImpact: 'Confirms to both search crawlers and arriving visitors that the page directly answers the target search query.',
        isMissing: true,
        impact: 'HIGH',
        effort: 'LOW',
        quadrant: 'DO_FIRST',
        category: 'ONPAGE',
      });
    }

    if (targetKeywordBreakdown.bodyCount === 0) {
      evidenceActions.push({
        id: 'target-kw-body',
        title: `Mention "${trimmedTargetKeyword}" in Body Copy`,
        action: `Use "${trimmedTargetKeyword}" naturally 2-4 times inside relevant paragraphs and at least one H2 subheading.`,
        evidence: competitorKeywordCoverage
          ? `Your page has 0 exact mentions vs competitor average density of ${competitorKeywordCoverage.avgCompetitorDensity}%.`
          : 'Exact target keyword phrase was not found in the main body copy.',
        businessImpact: 'Without natural body usage, search engines struggle to match the page cleanly to the query.',
        isMissing: true,
        impact: 'HIGH',
        effort: 'LOW',
        quadrant: 'DO_FIRST',
        category: 'TOPIC',
      });
    } else if (targetKeywordBreakdown.isStuffing) {
      evidenceActions.push({
        id: 'target-kw-stuffing',
        title: `Reduce Repetitive Usage of "${trimmedTargetKeyword}"`,
        action: `Replace some repeated mentions (${targetKeywordBreakdown.bodyCount} times, ${targetKeywordBreakdown.bodyDensity}%) with natural synonyms and related entities.`,
        evidence: `Target keyword density (${targetKeywordBreakdown.bodyDensity}%) exceeds safe SEO guidelines.`,
        businessImpact: 'Protects the page from keyword-stuffing filters and improves human readability.',
        isMissing: true,
        impact: 'MEDIUM',
        effort: 'LOW',
        quadrant: 'DO_FIRST',
        category: 'ONPAGE',
      });
    }

    if (!targetKeywordBreakdown.inOpeningText) {
      evidenceActions.push({
        id: 'target-kw-opening',
        title: `Use "${trimmedTargetKeyword}" in First 100 Words`,
        action: `Introduce "${trimmedTargetKeyword}" within your opening paragraph to establish topical relevance immediately.`,
        evidence: competitorKeywordCoverage
          ? `${competitorKeywordCoverage.competitorsInOpening}/${compCount} competitors mention the target keyword early on the page.`
          : 'Target keyword is missing from the opening ~100 words.',
        businessImpact: 'Early keyword prominence reinforces relevance for crawlers and lowers pogo-sticking.',
        isMissing: true,
        impact: 'MEDIUM',
        effort: 'LOW',
        quadrant: 'DO_NEXT',
        category: 'ONPAGE',
      });
    }

    if (!targetKeywordBreakdown.inMetaDescription) {
      evidenceActions.push({
        id: 'target-kw-desc',
        title: `Add "${trimmedTargetKeyword}" to Meta Description`,
        action: `Rewrite your meta description to include "${trimmedTargetKeyword}" alongside a clear benefit or call to action.`,
        evidence: competitorKeywordCoverage
          ? `${competitorKeywordCoverage.competitorsInDescription}/${compCount} competitors bold this keyword in their SERP meta snippet.`
          : 'Target keyword is absent from your meta description.',
        businessImpact: 'Google bolds matching query terms in meta descriptions, lifting organic CTR.',
        isMissing: true,
        impact: 'MEDIUM',
        effort: 'LOW',
        quadrant: 'DO_NEXT',
        category: 'ONPAGE',
      });
    }
  }

  // Action 1: Intent or Page Format Mismatch
  if (!isIntentMatched) {
    evidenceActions.push({
      id: 'intent-mismatch',
      title: 'Align Content Search Intent',
      action: `Refactor page structure from ${targetIntent.toLowerCase()} to ${dominantIntent.toLowerCase()} focus to match user expectation.`,
      evidence: `${intentMatchCount}/${totalAuditsCount} ranking pages target ${dominantIntent.toLowerCase()} intent.`,
      businessImpact: 'Prevents immediate visitor bounce-backs caused by mismatched search intent.',
      isMissing: true,
      impact: 'HIGH',
      effort: 'HIGH',
      quadrant: 'PLAN_THIS',
      category: 'INTENT',
    });
  } else if (!isFormatMatched && compCount > 0) {
    evidenceActions.push({
      id: 'format-mismatch',
      title: `Adapt Page Format to ${getFormatLabel(dominantFormat)}`,
      action: `Your page reads as a ${getFormatLabel(targetFormat).toLowerCase()}, whereas ${dominantFormatCount}/${compCount} competitors rank using a ${getFormatLabel(dominantFormat).toLowerCase()} layout.`,
      evidence: `${dominantFormatCount}/${compCount} ranking competitors share the ${getFormatLabel(dominantFormat)} format.`,
      businessImpact: 'Matching the winning SERP format strongly improves engagement and ranking probability.',
      isMissing: true,
      impact: 'HIGH',
      effort: 'HIGH',
      quadrant: 'PLAN_THIS',
      category: 'INTENT',
    });
  }

  // Action 2: Sub-topic Gaps (Hybrid Stemmed + Concept-Clustered Heading Themes, Rank-Weighted)
  const brandTokens = extractBrandTokens(validResults);

  const headingClusters: {
    theme: string;
    originalText: string;
    competitorUrls: Set<string>;
    weightSum: number;
  }[] = [];

  competitors.forEach((comp) => {
    const rw = computeSerpRankWeight(comp.serpRank);
    comp.headings
      .filter((h) => h.level === 'h2' || h.level === 'h3')
      .forEach((h) => {
        const norm = normalizeHeadingText(h.text);
        if (norm.length < 5) return;
        if (isNoiseOrBrandPhrase(norm, brandTokens)) return;

        const matched = headingClusters.find(
          (c) => computeHybridHeadingSimilarity(c.theme, norm) >= 0.48
        );
        if (matched) {
          if (!matched.competitorUrls.has(comp.url)) {
            matched.competitorUrls.add(comp.url);
            matched.weightSum += rw;
          }
        } else {
          headingClusters.push({
            theme: norm,
            originalText: h.text,
            competitorUrls: new Set([comp.url]),
            weightSum: rw,
          });
        }
      });
  });

  const minCompThreshold = Math.max(2, Math.ceil(compCount * 0.5));
  const commonHeadingThemes = headingClusters
    .filter((c) => c.competitorUrls.size >= (compCount >= 2 ? minCompThreshold : 1))
    .sort((a, b) => b.weightSum - a.weightSum);

  const missingThemes = commonHeadingThemes.filter(
    (theme) =>
      !targetAudit.headings.some(
        (th) => computeHybridHeadingSimilarity(normalizeHeadingText(th.text), theme.theme) >= 0.48
      )
  );

  missingThemes.slice(0, 6).forEach((theme, idx) => {
    const ratioStr = `${Math.min(compCount, theme.competitorUrls.size)}/${compCount} ranking competitors`;
    const isTopPriority = idx < 2;

    evidenceActions.push({
      id: `subtopic-gap-${idx}`,
      title: `Add Subtopic: "${theme.originalText}"`,
      action: `Add a dedicated H2 section covering "${theme.originalText}" with clear supporting details.`,
      evidence: `${ratioStr} cover this subtopic section.`,
      businessImpact: 'Closing consensus subtopic gaps keeps readers on your page instead of bouncing back to SERPs.',
      isMissing: true,
      impact: isTopPriority ? 'HIGH' : 'MEDIUM',
      effort: 'LOW',
      quadrant: isTopPriority ? 'DO_FIRST' : 'DO_NEXT',
      category: 'TOPIC',
    });
  });

  // Action 3: BM25 & Zone-Weighted Keyword Salience Gaps
  const gapAnalysis = analyzeKeywordGaps(validResults, targetAudit.url, trimmedTargetKeyword || undefined);
  const topMissingGaps = (gapAnalysis.yourPageMissingGaps || []).slice(0, 6);

  topMissingGaps.forEach((gap, idx) => {
    const compPresenceCount = Object.entries(gap.presenceMap).filter(
      ([url, p]) => url !== targetAudit.url && p.count > 0
    ).length;

    const impact: 'HIGH' | 'MEDIUM' | 'LOW' = idx < 2 ? 'HIGH' : idx < 4 ? 'MEDIUM' : 'LOW';
    const quadrant: 'DO_FIRST' | 'DO_NEXT' = idx < 2 ? 'DO_FIRST' : 'DO_NEXT';

    evidenceActions.push({
      id: `keyword-gap-${idx}`,
      title: `Integrate Core Term: "${gap.phrase}"`,
      action: gap.isTargetPageUnderOptimized
        ? `Increase natural usage of "${gap.phrase}" (currently ${gap.targetPageCount || 0}x) in relevant H2s and body paragraphs.`
        : `Naturally include "${gap.phrase}" in relevant paragraphs or section headings.`,
      evidence: `Present in ${compPresenceCount}/${compCount} competitors (weighted salience benchmark).`,
      businessImpact: 'Strengthens topical completeness on terms shared across top-ranking SERP leaders.',
      isMissing: true,
      impact,
      effort: 'LOW',
      quadrant,
      category: 'QUESTION',
    });
  });

  // Action 4: Word Depth Gap (Median/IQR-based)
  if (compCount > 0 && !targetHasSufficientDepth && wordCountBenchmark.median > 0) {
    const deficit = Math.max(0, targetWordMin - (targetAudit.wordCount || 0));
    if (deficit >= 150) {
      evidenceActions.push({
        id: 'content-depth-gap',
        title: `Expand Content Depth by ~${deficit.toLocaleString()} Words`,
        action: `Aim for ${targetWordMin.toLocaleString()}–${targetWordMax.toLocaleString()} words (competitor median: ${wordCountBenchmark.median.toLocaleString()}w) by fleshing out missing subtopics and examples.`,
        evidence: `Your page (${(targetAudit.wordCount || 0).toLocaleString()}w) sits below the competitor Q1 benchmark (${targetWordMin.toLocaleString()}w).`,
        businessImpact: 'Matching competitor informational depth prevents thin-content filtering on broad queries.',
        isMissing: true,
        impact: 'MEDIUM',
        effort: 'MEDIUM',
        quadrant: 'PLAN_THIS',
        category: 'STRUCTURE',
      });
    }
  }

  // Action 5: FAQ Module & Live People Also Ask
  if (compFaqCount >= 1 && !targetHasFaq) {
    evidenceActions.push({
      id: 'faq-section-gap',
      title: 'Add User FAQ Section',
      action: 'Expose 3-5 common user questions in an FAQ H2 section with optional FAQPage semantic markup.',
      evidence: `${compFaqCount}/${compCount} ranking pages include an FAQ section.`,
      businessImpact: 'Strengthens topical depth for long-tail queries and AI answer engine extraction.',
      isMissing: true,
      impact: 'MEDIUM',
      effort: 'LOW',
      quadrant: 'DO_NEXT',
      category: 'STRUCTURE',
    });
  }

  if (auditMode === 'compare' && peopleAlsoAsk.length > 0) {
    const targetHeadingNorms = targetAudit.headings.map((h) => normalizeHeadingText(h.text));
    const missingPaa = peopleAlsoAsk
      .filter((item) => {
        const qNorm = normalizeHeadingText(item.question);
        return !targetHeadingNorms.some((th) => computeHybridHeadingSimilarity(th, qNorm) >= 0.48);
      })
      .slice(0, 3);

    missingPaa.forEach((paa, idx) => {
      evidenceActions.push({
        id: `serp-paa-${idx}`,
        title: `Answer SERP Question: "${paa.question}"`,
        action: `Add an H2/H3 heading answering "${paa.question}" directly in 40–60 crisp words.`,
        evidence: trimmedTargetKeyword
          ? `Live Google "People Also Ask" question for "${trimmedTargetKeyword}".`
          : 'Live Google "People Also Ask" question for this topic.',
        businessImpact: 'Directly targets Google People Also Ask boxes and increases AI citation eligibility.',
        isMissing: true,
        impact: idx === 0 ? 'HIGH' : 'MEDIUM',
        effort: 'LOW',
        quadrant: idx === 0 ? 'DO_FIRST' : 'DO_NEXT',
        category: 'QUESTION',
      });
    });
  }

  // Action 6: Comparison Tables & Format Enhancements
  if (compCount > 0 && compTableCount >= Math.ceil(compCount * 0.5) && (targetAudit.contentFormat?.tableCount || 0) === 0) {
    evidenceActions.push({
      id: 'table-format-gap',
      title: 'Add a Summary Comparison Table',
      action: 'Include a structured HTML comparison or feature matrix table so scanners and Google can parse key differences immediately.',
      evidence: `${compTableCount}/${compCount} ranking competitors include structured data tables.`,
      businessImpact: 'Improves scannability and increases eligibility for table-based Featured Snippets.',
      isMissing: true,
      impact: 'MEDIUM',
      effort: 'LOW',
      quadrant: 'DO_NEXT',
      category: 'STRUCTURE',
    });
  }

  // Action 7: Specific JSON-LD Schema @type Parity
  if (compCount > 0 && topCompetitorRichSchema && targetRichTypes.length === 0) {
    evidenceActions.push({
      id: 'schema-markup-gap',
      title: `Implement ${topCompetitorRichSchema} JSON-LD Schema`,
      action: `Add valid ${topCompetitorRichSchema} (and optional FAQPage) JSON-LD structured data matching ranking competitors.`,
      evidence: `${compRichSchemaCount}/${compCount} ranking competitors use rich schema (${Array.from(richSchemaFreq.keys()).slice(0, 3).join(', ')}).`,
      businessImpact: 'Provides explicit machine-readable context for Google Rich Results and AI search engines.',
      isMissing: true,
      impact: 'MEDIUM',
      effort: 'LOW',
      quadrant: 'DO_NEXT',
      category: 'SCHEMA',
    });
  } else if (compSchemaCount >= 1 && !targetAudit.meta.hasJsonLdSchema) {
    evidenceActions.push({
      id: 'schema-markup-gap',
      title: 'Implement JSON-LD Schema Markup',
      action: 'Add structured Article or semantic schema code to enhance machine understanding.',
      evidence: `${compSchemaCount}/${compCount} ranking pages implement JSON-LD schema.`,
      businessImpact: 'Improves entity clarity for search crawlers and AI answer engines.',
      isMissing: true,
      impact: 'MEDIUM',
      effort: 'LOW',
      quadrant: 'DO_NEXT',
      category: 'SCHEMA',
    });
  }

  // Action 8: E-E-A-T Author & Freshness Signals
  if (
    compCount > 0 &&
    (compAuthorCount >= Math.ceil(compCount * 0.5) || compFreshnessCount >= Math.ceil(compCount * 0.5)) &&
    !targetAudit.contentFormat?.hasAuthorSignal &&
    !targetAudit.contentFormat?.freshnessDate
  ) {
    evidenceActions.push({
      id: 'eeat-freshness-gap',
      title: 'Add Author Attribution & Visible Update Date',
      action: 'Expose a clear author byline and updated/published date (plus JSON-LD author & dateModified fields).',
      evidence: `${compAuthorCount}/${compCount} competitors signal author identity and ${compFreshnessCount}/${compCount} display content dates.`,
      businessImpact: 'Reinforces E-E-A-T credibility and freshness signals for competitive SERPs.',
      isMissing: true,
      impact: 'LOW',
      effort: 'LOW',
      quadrant: 'DO_NEXT',
      category: 'ONPAGE',
    });
  }

  // Action 9: Readability Adjustment (Median-based)
  const compEaseStats = computeDistributionStats(
    competitors.map((c) => c.readability?.fleschReadingEase || 60)
  );
  const medianCompReadability = Math.round(compEaseStats.median || 60);
  const targetReadability = targetAudit.readability?.fleschReadingEase || 60;

  if (compCount > 0 && targetReadability < medianCompReadability - 15) {
    evidenceActions.push({
      id: 'readability-gap',
      title: 'Simplify Writing Tone & Readability',
      action: `Shorten complex sentences to lift reading ease from ${targetReadability}/100 closer to SERP median (~${medianCompReadability}/100).`,
      evidence: `Competitor pages median ${medianCompReadability}/100 reading ease.`,
      businessImpact: 'Lower reading strain lifts reader comprehension and dwell time.',
      isMissing: true,
      impact: 'MEDIUM',
      effort: 'MEDIUM',
      quadrant: 'DO_NEXT',
      category: 'ONPAGE',
    });
  }

  // ── 5. STRENGTHS ISOLATION ("DON'T WASTE TIME CHANGING THESE") ──
  const dontTouchStrengths: { title: string; reason: string }[] = [];

  const ttfbStats = computeDistributionStats(
    competitors.map((c) => c.technicalAudit?.ttfbMs || 300)
  );
  const medianCompTtfb = Math.round(ttfbStats.median || 300);
  const targetTtfb = targetAudit.technicalAudit?.ttfbMs || 200;

  if (targetTtfb <= medianCompTtfb + 50) {
    dontTouchStrengths.push({
      title: `Server Speed & TTFB (${targetTtfb}ms)`,
      reason: `Your server response matches or beats the competitor median (${medianCompTtfb}ms). No hosting changes needed.`,
    });
  }

  if (
    targetAudit.meta.titleLength >= 35 &&
    targetAudit.meta.titleLength <= 65 &&
    !targetAudit.meta.titleTruncated &&
    (!targetKeywordBreakdown || targetKeywordBreakdown.inTitle)
  ) {
    dontTouchStrengths.push({
      title: `Page Title Length (${targetAudit.meta.titleLength} chars)`,
      reason: targetKeywordBreakdown
        ? `Your title tag length is optimal (<600px) and includes "${trimmedTargetKeyword}". No rewrite needed.`
        : 'Your title tag length is optimal for Google SERP displays (<600px). No rewrite needed.',
    });
  }

  const targetH1Count = targetAudit.headings.filter((h) => h.level === 'h1').length;
  if (targetH1Count === 1 && (!targetKeywordBreakdown || targetKeywordBreakdown.inH1)) {
    dontTouchStrengths.push({
      title: 'Main Heading (H1) Focus',
      reason: targetKeywordBreakdown
        ? `Single clean H1 tag detected containing "${trimmedTargetKeyword}".`
        : 'Single clean H1 tag detected matching primary search topic.',
    });
  }

  if (targetKeywordBreakdown && targetKeywordBreakdown.keywordScore >= 80 && !targetKeywordBreakdown.isStuffing) {
    dontTouchStrengths.push({
      title: `Strong Target Keyword Alignment (${targetKeywordBreakdown.keywordScore}/100)`,
      reason: `"${trimmedTargetKeyword}" is well-placed across core SEO elements (${targetKeywordBreakdown.bodyCount} mentions, ${targetKeywordBreakdown.bodyDensity}% density).`,
    });
  }

  if (targetHasSufficientDepth && compCount > 0) {
    dontTouchStrengths.push({
      title: `Content Depth (${(targetAudit.wordCount || 0).toLocaleString()} words)`,
      reason: `Meets the competitor median benchmark (${wordCountBenchmark.median.toLocaleString()}w). Focus on subtopic precision rather than adding fluff.`,
    });
  }

  if (targetAudit.imageAudit.totalImages > 0 && targetAudit.imageAudit.missingAltCount === 0) {
    dontTouchStrengths.push({
      title: 'Image Alt Text Coverage',
      reason: `All ${targetAudit.imageAudit.totalImages} images include descriptive ALT tags.`,
    });
  }

  // ── 6. TOPIC / CATEGORY COMPATIBILITY GUARD ──
  let topicCompatibility: SerpAlignmentReport['topicCompatibility'] = undefined;
  if (compCount > 0) {
    const targetTopicTokens = extractPageTopicTokens(targetAudit, brandTokens);
    const mismatchedUrls: string[] = [];
    let overlapSum = 0;

    competitors.forEach((comp) => {
      const compTokens = extractPageTopicTokens(comp, brandTokens);
      const overlap = computeTopicOverlapPercent(targetTopicTokens, compTokens);
      overlapSum += overlap;
      if (overlap < 10) {
        mismatchedUrls.push(comp.url);
      }
    });

    const avgOverlap = Math.round(overlapSum / compCount);
    const isAligned = mismatchedUrls.length === 0;
    let warningMessage: string | undefined;

    if (!isAligned) {
      const hostList = mismatchedUrls
        .map((u) => {
          try {
            return new URL(u).hostname.replace(/^www\./, '');
          } catch {
            return u;
          }
        })
        .join(', ');
      warningMessage = `Low topic overlap (${avgOverlap}%) with ${hostList}. These pages may target different categories or topics, so keyword and subtopic suggestions could be less relevant.`;
    }

    topicCompatibility = {
      isAligned,
      overlapPercent: avgOverlap,
      mismatchedUrls,
      warningMessage,
    };
  }

  // ── 7. OPEN PAGERANK AUTHORITY COMPARISON (WHEN CONFIGURED) ──
  let authorityComparison: SerpAlignmentReport['authorityComparison'] = undefined;
  const isBlueprintMode = auditMode === 'blueprint';
  const authPool = isBlueprintMode ? validResults : compCount > 0 ? competitors : validResults;
  const compRanks = authPool
    .map((c) => c.domainAuthority?.pageRank)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (compRanks.length > 0) {
    const authStats = computeDistributionStats(compRanks);
    const compMedianPR = Number(authStats.median.toFixed(2));
    const targetPR = !isBlueprintMode ? targetAudit.domainAuthority?.pageRank : undefined;
    const gap = typeof targetPR === 'number' ? compMedianPR - targetPR : 0;
    const hasSignificantAuthorityGap = typeof targetPR === 'number' && gap >= 1.5;

    const compRefDomainValues = authPool
      .map((c) => c.domainAuthority?.referringDomains)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const competitorMedianReferringDomains =
      compRefDomainValues.length > 0
        ? Math.round(computeDistributionStats(compRefDomainValues).median)
        : null;
    const targetReferringDomains = !isBlueprintMode
      ? (targetAudit.domainAuthority?.referringDomains ?? null)
      : null;

    const risingCompetitors = authPool
      .filter((c) => (c.domainAuthority?.momentum6m ?? 0) >= 0.15)
      .map((c) => ({
        domain: c.domainAuthority?.evaluatedHost || c.domainAuthority?.domain || c.url,
        momentum6m: Number((c.domainAuthority?.momentum6m ?? 0).toFixed(2)),
      }))
      .sort((a, b) => b.momentum6m - a.momentum6m)
      .slice(0, 3);

    const refDomainSnippet =
      competitorMedianReferringDomains !== null
        ? typeof targetReferringDomains === 'number'
          ? ` Referring domains: ${targetReferringDomains.toLocaleString()} vs ${competitorMedianReferringDomains.toLocaleString()} SERP median.`
          : ` SERP median: ${competitorMedianReferringDomains.toLocaleString()} referring domains.`
        : '';

    const momentumSnippet =
      risingCompetitors.length > 0
        ? ` Fast-rising rival: ${risingCompetitors[0].domain} (+${risingCompetitors[0].momentum6m} PR in 6m).`
        : '';

    let summary = `SERP median Open PageRank is ${compMedianPR}/10.${refDomainSnippet}${momentumSnippet}`;
    if (typeof targetPR === 'number') {
      summary = hasSignificantAuthorityGap
        ? `Your Open PageRank (${targetPR}/10) trails SERP median (${compMedianPR}/10) — prioritize long-tail People Also Ask answers & deeper subtopic coverage.${refDomainSnippet}${momentumSnippet}`
        : `Your Open PageRank (${targetPR}/10) is competitive with the SERP median (${compMedianPR}/10).${refDomainSnippet}${momentumSnippet}`;
    }

    authorityComparison = {
      targetPageRank: targetPR,
      competitorMedianPageRank: compMedianPR,
      targetReferringDomains,
      competitorMedianReferringDomains,
      hasSignificantAuthorityGap,
      risingCompetitors: risingCompetitors.length > 0 ? risingCompetitors : undefined,
      summary,
    };
  }

  // ── 8. CALIBRATED SERP PARITY SCORE (0 - 100) ──
  const missingThemesCount = missingThemes.length;
  const topicSubScore =
    commonHeadingThemes.length > 0
      ? Math.max(0, 100 - (missingThemesCount / commonHeadingThemes.length) * 100)
      : depthScore;

  const entitySubScore = Math.max(0, 100 - topMissingGaps.length * 14);
  const intentFormatSubScore = isIntentMatched
    ? isFormatMatched
      ? 100
      : 65
    : 35;

  let structSubScore = depthScore;
  if (compFaqCount >= 1 && !targetHasFaq) structSubScore -= 20;
  if (compRichSchemaCount >= 1 && targetRichTypes.length === 0) structSubScore -= 18;
  else if (compSchemaCount >= 1 && !targetAudit.meta.hasJsonLdSchema) structSubScore -= 15;
  if (compTableCount >= Math.ceil(Math.max(1, compCount) * 0.5) && (targetAudit.contentFormat?.tableCount || 0) === 0) {
    structSubScore -= 12;
  }
  structSubScore = Math.max(0, Math.min(100, structSubScore));

  let onpageSubScore = 100;
  if (targetAudit.meta.titleLength === 0) onpageSubScore -= 40;
  else if (targetAudit.meta.titleTruncated) onpageSubScore -= 20;
  if (targetAudit.meta.descriptionLength === 0) onpageSubScore -= 35;

  const techSubScore = isCrawlable && isIndexable && hasHttps && hasCanonicalMatch ? 100 : 40;

  const rawScore = targetKeywordBreakdown
    ? Math.round(
        targetKeywordBreakdown.keywordScore * 0.22 +
          topicSubScore * 0.22 +
          entitySubScore * 0.22 +
          intentFormatSubScore * 0.14 +
          structSubScore * 0.12 +
          onpageSubScore * 0.04 +
          techSubScore * 0.04
      )
    : Math.round(
        topicSubScore * 0.26 +
          entitySubScore * 0.26 +
          intentFormatSubScore * 0.18 +
          structSubScore * 0.18 +
          onpageSubScore * 0.06 +
          techSubScore * 0.06
      );

  const alignmentScore = Math.min(100, Math.max(0, rawScore));

  // ── 9. VERDICT HEADLINE & SUBTEXT ──
  const highImpactActions = evidenceActions.filter((a) => a.impact === 'HIGH');
  const improvementsActions = evidenceActions.filter((a) => a.impact === 'MEDIUM');

  let verdictHeadline = '';
  let verdictSubtext = '';

  if (targetKeywordBreakdown && targetKeywordBreakdown.keywordScore < 50) {
    verdictHeadline = `Weak on-page optimization for "${trimmedTargetKeyword}".`;
    const missingText =
      targetKeywordBreakdown.missingSignals.length > 0
        ? targetKeywordBreakdown.missingSignals.slice(0, 3).join(', ')
        : 'key page elements';
    verdictSubtext = `Missing "${trimmedTargetKeyword}" in ${missingText} (Keyword Score: ${targetKeywordBreakdown.keywordScore}/100).`;
  } else if (alignmentScore >= 85) {
    verdictHeadline = targetKeywordBreakdown
      ? `Your page is strongly aligned with ranking SERP standards for "${trimmedTargetKeyword}".`
      : 'Your page is strongly aligned with ranking SERP standards.';
    verdictSubtext = authorityComparison?.hasSignificantAuthorityGap
      ? authorityComparison.summary
      : 'Your page covers most competitor subtopics, format patterns, and intent signals.';
  } else if (!isIntentMatched) {
    verdictHeadline = 'Search Intent Mismatch Detected.';
    verdictSubtext = `Competitors rank with ${dominantIntent.toLowerCase()} pages, while your page targets ${targetIntent.toLowerCase()} intent.`;
  } else if (!isFormatMatched && compCount > 0) {
    verdictHeadline = `Page Format Mismatch vs ${getFormatLabel(dominantFormat)}s.`;
    verdictSubtext = `${dominantFormatCount}/${compCount} ranking competitors use a ${getFormatLabel(dominantFormat).toLowerCase()} layout.`;
  } else if (missingThemesCount > 0) {
    verdictHeadline = 'Intent matches, but competitors cover more consensus subtopics & formats.';
    verdictSubtext = `Your page covers ${commonHeadingThemes.length - missingThemesCount} of ${commonHeadingThemes.length} consensus subtopics (median depth: ${wordCountBenchmark.median.toLocaleString()}w).`;
  } else {
    verdictHeadline = 'Term salience & structural format gaps detected vs ranking pages.';
    verdictSubtext = 'Integrate missing high-consensus terms, structured tables/lists, and FAQ answers.';
  }

  const top3Opportunities = evidenceActions.slice(0, 3).map((a) => ({
    title: a.title,
    category: a.category,
    evidenceText: a.evidence,
  }));

  return {
    alignmentScore,
    opportunityCount: evidenceActions.length,
    verdictHeadline,
    verdictSubtext,
    highImpactCount: highImpactActions.length,
    improvementsCount: improvementsActions.length,
    strengthsCount: dontTouchStrengths.length,
    targetUrl: targetAudit.url,
    targetKeyword: trimmedTargetKeyword,
    auditMode,
    peopleAlsoAsk,
    wordCountBenchmark,
    authorityComparison,
    targetKeywordBreakdown,
    competitorKeywordCoverage,
    top3Opportunities,
    serpConsensusPatterns,
    technicalHygiene,
    evidenceActions,
    dontTouchStrengths,
    topicCompatibility,
  };
}
