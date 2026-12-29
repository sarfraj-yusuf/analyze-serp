import {
  SinglePageAudit,
  SerpAlignmentReport,
  SerpConsensusPattern,
  EvidenceRecommendation,
  TargetKeywordPageAnalysis,
  AuditWorkspaceMode,
  SerpPaaItem,
} from '@/types/seo';
import { analyzeKeywordGaps } from './keyword-gap';
import { evaluateTargetKeywordOnPage } from './target-keyword-analyzer';
import {
  extractBrandTokens,
  isNoiseOrBrandPhrase,
  extractPageTopicTokens,
  computeTopicOverlapPercent,
} from './content-noise-filter';

/**
 * Normalizes heading text for thematic clustering
 */
function normalizeHeadingText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Calculates thematic overlap between two heading strings
 */
function calculateSimilarity(str1: string, str2: string): number {
  const words1 = new Set(str1.split(' ').filter((w) => w.length > 2));
  const words2 = new Set(str2.split(' ').filter((w) => w.length > 2));
  if (words1.size === 0 || words2.size === 0) return 0;

  let intersection = 0;
  words1.forEach((w) => {
    if (words2.has(w)) intersection++;
  });

  return (2.0 * intersection) / (words1.size + words2.size);
}

/**
 * Main Decision Engine: Analyzes SERP competitor consensus vs Your Page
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

  const primaryTargetUrl = targetUrlInput || validResults[0].url;
  const targetAudit = validResults.find((r) => r.url === primaryTargetUrl) || validResults[0];
  const competitors = validResults.filter((r) => r.url !== targetAudit.url);

  const totalAuditsCount = validResults.length;
  const compCount = competitors.length;
  const trimmedTargetKeyword = (targetKeywordInput || '').trim();

  // ── 0. TARGET KEYWORD EVALUATION (WHEN TARGET KEYWORD IS PROVIDED) ──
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

  // ── 1. TECHNICAL HYGIENE & CRAWLABILITY CHECK ──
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
  const hasCanonicalMatch = !targetAudit.meta.canonicalUrl || targetAudit.meta.canonicalUrl.includes(new URL(targetAudit.url).hostname);

  if (!isCrawlable) techIssues.push('Page HTML payload is empty or blocked from scraping.');
  if (!isIndexable) techIssues.push('Robots directive or robots.txt prohibits indexing (noindex/disallow).');
  if (!hasHttps) techIssues.push('Page lacks SSL/HTTPS security protocol.');
  if (!hasCanonicalMatch) techIssues.push('Canonical tag points to an external URL or domain mismatch.');

  const technicalHygiene = {
    isCrawlable,
    isIndexable,
    hasHttps,
    hasCanonicalMatch,
    issues: techIssues,
  };

  // ── 2. SERP PATTERN CONSENSUS EXTRACTION ──
  const serpConsensusPatterns: SerpConsensusPattern[] = [];

  // A. Search Intent Consensus
  const intentCounts: Record<string, number> = {};
  validResults.forEach((r) => {
    const intent = r.searchIntent?.primaryIntent || 'INFORMATIONAL';
    intentCounts[intent] = (intentCounts[intent] || 0) + 1;
  });

  const dominantIntent = Object.entries(intentCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'INFORMATIONAL';
  const dominantIntentRatio = Math.round((intentCounts[dominantIntent] / totalAuditsCount) * 100);
  const targetIntent = targetAudit.searchIntent?.primaryIntent || 'INFORMATIONAL';
  const isIntentMatched = targetIntent === dominantIntent;

  serpConsensusPatterns.push({
    frequencyRatio: `${intentCounts[dominantIntent]}/${totalAuditsCount}`,
    frequencyPercent: dominantIntentRatio,
    patternType: 'INTENT',
    title: `${dominantIntent.charAt(0) + dominantIntent.slice(1).toLowerCase()} Search Intent Focus`,
    description: `${intentCounts[dominantIntent]} of ${totalAuditsCount} pages target ${dominantIntent.toLowerCase()} user queries.`,
    isPresentOnTarget: isIntentMatched,
  });

  // B. Content Word Count Depth Consensus
  const avgCompWords = compCount > 0
    ? Math.round(competitors.reduce((acc, c) => acc + (c.wordCount || 0), 0) / compCount)
    : 1000;
  const compAboveDepthCount = competitors.filter((c) => (c.wordCount || 0) >= 800).length;
  const targetHasSufficientDepth = (targetAudit.wordCount || 0) >= avgCompWords * 0.8;

  // C. Structural Elements (FAQ & Schema)
  let compFaqCount = 0;
  let compSchemaCount = 0;
  competitors.forEach((c) => {
    const hasFaqHeading = c.headings.some((h) => /faq|frequently asked|questions/i.test(h.text));
    if (hasFaqHeading) compFaqCount++;
    if (c.meta.hasJsonLdSchema) compSchemaCount++;
  });

  const targetHasFaq = targetAudit.headings.some((h) => /faq|frequently asked|questions/i.test(h.text));

  if (compCount > 0) {
    serpConsensusPatterns.push({
      frequencyRatio: `${compAboveDepthCount}/${compCount}`,
      frequencyPercent: Math.round((compAboveDepthCount / compCount) * 100),
      patternType: 'STRUCTURE',
      title: 'Content Depth & Word Count Benchmark',
      description: `Competitors average ${avgCompWords.toLocaleString()} words (target page: ${(targetAudit.wordCount || 0).toLocaleString()} words).`,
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

    serpConsensusPatterns.push({
      frequencyRatio: `${compSchemaCount}/${compCount}`,
      frequencyPercent: Math.round((compSchemaCount / compCount) * 100),
      patternType: 'SCHEMA',
      title: 'JSON-LD Structured Data Schema',
      description: `${compSchemaCount} of ${compCount} competitors implement JSON-LD schema markup.`,
      isPresentOnTarget: targetAudit.meta.hasJsonLdSchema,
    });

    // D. Multi-Tier Heading Hierarchy (H2 & H3 Depth)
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

    // E. Image Alt Text Coverage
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

  // F. Target Keyword Placement Consensus (when Target Keyword is specified)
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

  // ── 3. EVIDENCE-BASED ACTION RECOMMENDATIONS (IMPACT x EFFORT) ──
  const evidenceActions: EvidenceRecommendation[] = [];

  // Action 0: Direct Target Keyword Placement & Density Actions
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
        businessImpact: 'Without natural body usage, search engines rely purely on indirect synonyms and struggle to rank the page for exact searches.',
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
        businessImpact: 'Early keyword prominence reinforces relevance for crawlers and lowers pogo-sticking when users scan the intro.',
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
        businessImpact: 'Google bolds matching query terms in meta descriptions, lifting organic click-through rate from SERPs.',
        isMissing: true,
        impact: 'MEDIUM',
        effort: 'LOW',
        quadrant: 'DO_NEXT',
        category: 'ONPAGE',
      });
    }
  }

  // Action 1: Intent Mismatch
  if (!isIntentMatched) {
    evidenceActions.push({
      id: 'intent-mismatch',
      title: 'Align Content Search Intent',
      action: `Refactor page structure from ${targetIntent.toLowerCase()} to ${dominantIntent.toLowerCase()} focus to match user expectation.`,
      evidence: `${intentCounts[dominantIntent]}/${totalAuditsCount} ranking pages target ${dominantIntent.toLowerCase()} intent.`,
      businessImpact: 'Prevents immediate visitor bounce-backs caused by mismatched search intent, protecting search engagement metrics and dwell time.',
      isMissing: true,
      impact: 'HIGH',
      effort: 'HIGH',
      quadrant: 'PLAN_THIS',
      category: 'INTENT',
    });
  }

  // Action 2: Sub-topic Gaps (Heading Themes)
  const brandTokens = extractBrandTokens(validResults);

  const headingClusters: { theme: string; originalText: string; competitorUrls: Set<string> }[] = [];

  competitors.forEach((comp) => {
    comp.headings
      .filter((h) => h.level === 'h2' || h.level === 'h3')
      .forEach((h) => {
        const norm = normalizeHeadingText(h.text);
        if (norm.length < 5) return;
        if (isNoiseOrBrandPhrase(norm, brandTokens)) return;

        const matched = headingClusters.find((c) => calculateSimilarity(c.theme, norm) > 0.45);
        if (matched) {
          matched.competitorUrls.add(comp.url);
        } else {
          headingClusters.push({
            theme: norm,
            originalText: h.text,
            competitorUrls: new Set([comp.url]),
          });
        }
      });
  });

  // Filter themes present in >= 2 competitors or >= 50% of competitors
  const minCompThreshold = Math.max(2, Math.ceil(compCount * 0.5));
  const commonHeadingThemes = headingClusters.filter(
    (c) => c.competitorUrls.size >= (compCount >= 2 ? minCompThreshold : 1)
  );

  const missingThemes = commonHeadingThemes.filter(
    (theme) => !targetAudit.headings.some((th) => calculateSimilarity(normalizeHeadingText(th.text), theme.theme) > 0.4)
  );

  missingThemes.forEach((theme, idx) => {
    const ratioStr = `${Math.min(compCount, theme.competitorUrls.size)}/${compCount} ranking competitors`;
    const isTopPriority = idx < 2;

    evidenceActions.push({
      id: `subtopic-gap-${idx}`,
      title: `Add Subtopic: "${theme.originalText}"`,
      action: `Add a dedicated H2 section covering "${theme.originalText}" with supporting details.`,
      evidence: `${ratioStr} cover this subtopic section.`,
      businessImpact: 'Answering this expected subtopic keeps potential customers on your page rather than bouncing back to Google to check a competitor.',
      isMissing: true,
      impact: isTopPriority ? 'HIGH' : 'MEDIUM',
      effort: 'LOW',
      quadrant: isTopPriority ? 'DO_FIRST' : 'DO_NEXT',
      category: 'TOPIC',
    });
  });

  // Action 3: Keyword Gaps (Entities & Questions)
  const gapAnalysis = analyzeKeywordGaps(validResults, targetAudit.url, trimmedTargetKeyword || undefined);
  const topMissingGaps = (gapAnalysis.yourPageMissingGaps || []).slice(0, 6);

  topMissingGaps.forEach((gap, idx) => {
    const compPresenceCount = Object.entries(gap.presenceMap).filter(
      ([url, p]) => url !== targetAudit.url && p.count > 0
    ).length;
    let impact: 'HIGH' | 'MEDIUM' | 'LOW' = 'MEDIUM';
    let quadrant: 'DO_FIRST' | 'DO_NEXT' | 'PLAN_THIS' | 'OPTIONAL' = 'DO_NEXT';

    if (idx < 2) {
      impact = 'HIGH';
      quadrant = 'DO_FIRST';
    } else if (idx < 4) {
      impact = 'MEDIUM';
      quadrant = 'DO_NEXT';
    } else {
      impact = 'LOW';
      quadrant = 'DO_NEXT';
    }

    evidenceActions.push({
      id: `keyword-gap-${idx}`,
      title: `Integrate Core Entity: "${gap.phrase}"`,
      action: `Naturally include "${gap.phrase}" in relevant paragraphs or section headings.`,
      evidence: `Used frequently across ${compPresenceCount} competitors (max density ${gap.maxDensity}%).`,
      businessImpact: 'Builds Google topical authority score so your content can outrank established domain competitors for core entity terms.',
      isMissing: true,
      impact,
      effort: 'LOW',
      quadrant,
      category: 'QUESTION',
    });
  });

  // Action 4: FAQ Module & Live People Also Ask Questions
  if (compFaqCount >= 1 && !targetHasFaq) {
    evidenceActions.push({
      id: 'faq-section-gap',
      title: 'Add User FAQ Section',
      action: 'Expose 3-5 common user questions in an FAQ H2 section with optional FAQPage semantic markup.',
      evidence: `${compFaqCount}/${compCount} ranking pages include an FAQ section.`,
      businessImpact: 'Strengthens topical depth for long-tail query matching and provides clear Q&A entity structure for search crawlers and AI answer engines.',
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
        return !targetHeadingNorms.some((th) => calculateSimilarity(th, qNorm) > 0.5);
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
        businessImpact: 'Directly targets Google People Also Ask boxes and increases eligibility for AI answer citations.',
        isMissing: true,
        impact: idx === 0 ? 'HIGH' : 'MEDIUM',
        effort: 'LOW',
        quadrant: idx === 0 ? 'DO_FIRST' : 'DO_NEXT',
        category: 'QUESTION',
      });
    });
  }

  // Action 5: Schema Markup
  if (compSchemaCount >= 1 && !targetAudit.meta.hasJsonLdSchema) {
    evidenceActions.push({
      id: 'schema-markup-gap',
      title: 'Implement JSON-LD Schema Markup',
      action: 'Add structured Article or semantic schema code to enhance machine understanding and rich result eligibility.',
      evidence: `${compSchemaCount}/${compCount} ranking pages implement JSON-LD schema.`,
      businessImpact: 'Provides explicit machine-readable context for search engines and AI crawlers, enabling eligible rich snippet features (such as Article badges and author credentials).',
      isMissing: true,
      impact: 'MEDIUM',
      effort: 'LOW',
      quadrant: 'DO_NEXT',
      category: 'SCHEMA',
    });
  }

  // Action 6: Readability Adjustment
  const avgCompReadability = competitors.length > 0
    ? Math.round(competitors.reduce((acc, c) => acc + (c.readability?.fleschReadingEase || 60), 0) / competitors.length)
    : 60;
  const targetReadability = targetAudit.readability?.fleschReadingEase || 60;

  if (targetReadability < avgCompReadability - 15) {
    evidenceActions.push({
      id: 'readability-gap',
      title: 'Simplify Writing Tone & Readability',
      action: `Shorten complex sentences to improve reading ease from ${targetReadability}/100 closer to SERP level (~${avgCompReadability}/100).`,
      evidence: `Competitor pages average ${avgCompReadability}/100 reading ease (${competitors[0]?.readability?.gradeLabel || 'Standard'}).`,
      businessImpact: 'Lower reading strain increases average time-on-page and significantly lifts reader comprehension and lead conversion rates.',
      isMissing: true,
      impact: 'MEDIUM',
      effort: 'MEDIUM',
      quadrant: 'DO_NEXT',
      category: 'ONPAGE',
    });
  }

  // ── 4. STRENGTHS ISOLATION ("DON'T WASTE TIME CHANGING THESE") ──
  const dontTouchStrengths: { title: string; reason: string }[] = [];

  // Check Speed / TTFB
  const avgCompTtfb = competitors.length > 0
    ? Math.round(competitors.reduce((acc, c) => acc + (c.technicalAudit?.ttfbMs || 300), 0) / competitors.length)
    : 300;
  const targetTtfb = targetAudit.technicalAudit?.ttfbMs || 200;

  if (targetTtfb <= avgCompTtfb + 50) {
    dontTouchStrengths.push({
      title: `Server Speed & TTFB (${targetTtfb}ms)`,
      reason: `Your server response time is faster or equal to competitor average (${avgCompTtfb}ms). Do not waste time changing hosting or CDNs.`,
    });
  }

  // Check Title Tag (only mark "No rewrite needed" if target keyword is already covered or unset)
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

  // Check H1 Tag (only mark strong if target keyword is covered when set)
  const targetH1Count = targetAudit.headings.filter((h) => h.level === 'h1').length;
  if (targetH1Count === 1 && (!targetKeywordBreakdown || targetKeywordBreakdown.inH1)) {
    dontTouchStrengths.push({
      title: 'Main Heading (H1) Focus',
      reason: targetKeywordBreakdown
        ? `Single clean H1 tag detected containing "${trimmedTargetKeyword}".`
        : 'Single clean H1 tag detected matching primary search topic.',
    });
  }

  // Check Target Keyword Optimization Strength
  if (targetKeywordBreakdown && targetKeywordBreakdown.keywordScore >= 80 && !targetKeywordBreakdown.isStuffing) {
    dontTouchStrengths.push({
      title: `Strong Target Keyword Alignment (${targetKeywordBreakdown.keywordScore}/100)`,
      reason: `"${trimmedTargetKeyword}" is well-placed across core SEO elements (${targetKeywordBreakdown.bodyCount} body mentions, ${targetKeywordBreakdown.bodyDensity}% density).`,
    });
  }

  // Check HTML Payload Weight (SSL is already verified in Technical Hygiene)
  const targetHtmlKb = Math.round(targetAudit.technicalAudit?.htmlSizeKb || 0);
  if (targetHtmlKb > 0 && targetHtmlKb <= 120) {
    dontTouchStrengths.push({
      title: `HTML Payload Weight (${targetHtmlKb} KB)`,
      reason: 'Your HTML document weight is lightweight and transfers quickly over mobile connections. No bloated markup cleanup required.',
    });
  } else if (
    targetAudit.meta.descriptionLength >= 110 &&
    targetAudit.meta.descriptionLength <= 165 &&
    !targetAudit.meta.descriptionTruncated &&
    (!targetKeywordBreakdown || targetKeywordBreakdown.inMetaDescription)
  ) {
    dontTouchStrengths.push({
      title: `Meta Description Length (${targetAudit.meta.descriptionLength} chars)`,
      reason: 'Your meta description length is calibrated within Google’s 120–160 character boundary. No rewrite needed.',
    });
  }

  // Check Image Alt Text
  if (targetAudit.imageAudit.totalImages > 0 && targetAudit.imageAudit.missingAltCount === 0) {
    dontTouchStrengths.push({
      title: 'Image Alt Text Coverage',
      reason: `All ${targetAudit.imageAudit.totalImages} images include descriptive ALT tags. No image alt updates required.`,
    });
  }

  // ── 5. TOPIC / CATEGORY COMPATIBILITY GUARD ──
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

  // ── 6. SERP ALIGNMENT SCORE CALCULATION (0 - 100) ──
  const missingThemesCount = missingThemes.length;
  const fallbackTopicScore = topicCompatibility
    ? Math.min(85, Math.max(20, topicCompatibility.overlapPercent * 2 + (targetHasSufficientDepth ? 25 : 0)))
    : (targetHasSufficientDepth ? 75 : 45);
  const topicSubScore = commonHeadingThemes.length > 0
    ? Math.max(0, 100 - (missingThemesCount / commonHeadingThemes.length) * 100)
    : fallbackTopicScore;

  const entitySubScore = Math.max(0, 100 - topMissingGaps.length * 15);
  const intentSubScore = isIntentMatched ? 100 : 35;

  let structSubScore = 100;
  if (compFaqCount >= 1 && !targetHasFaq) structSubScore -= 40;
  if (compSchemaCount >= 1 && !targetAudit.meta.hasJsonLdSchema) structSubScore -= 30;

  let onpageSubScore = 100;
  if (targetAudit.meta.titleLength === 0) onpageSubScore -= 35;
  else if (targetAudit.meta.titleTruncated) onpageSubScore -= 25;
  if (targetAudit.meta.descriptionLength === 0) onpageSubScore -= 40;

  const techSubScore = isCrawlable && isIndexable && hasHttps && hasCanonicalMatch ? 100 : 40;

  const rawScore = targetKeywordBreakdown
    ? Math.round(
        targetKeywordBreakdown.keywordScore * 0.25 +
          topicSubScore * 0.20 +
          entitySubScore * 0.20 +
          intentSubScore * 0.15 +
          structSubScore * 0.10 +
          onpageSubScore * 0.05 +
          techSubScore * 0.05
      )
    : Math.round(
        topicSubScore * 0.25 +
          entitySubScore * 0.25 +
          intentSubScore * 0.20 +
          structSubScore * 0.15 +
          onpageSubScore * 0.10 +
          techSubScore * 0.05
      );

  const alignmentScore = Math.min(100, Math.max(0, rawScore));

  // ── 7. VERDICT HEADLINE & SUBTEXT GENERATION ──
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
    verdictSubtext = `Your page is missing "${trimmedTargetKeyword}" in ${missingText} (Keyword Score: ${targetKeywordBreakdown.keywordScore}/100).`;
  } else if (alignmentScore >= 85) {
    verdictHeadline = targetKeywordBreakdown
      ? `Your page is strongly aligned with ranking SERP standards for "${trimmedTargetKeyword}".`
      : 'Your page is strongly aligned with ranking SERP standards.';
    verdictSubtext = 'Your page covers most competitor subtopics, keyword placements, and intent signals.';
  } else if (!isIntentMatched) {
    verdictHeadline = 'Search Intent Mismatch Detected.';
    verdictSubtext = `Competitors rank with ${dominantIntent.toLowerCase()} guides, while your page targets ${targetIntent.toLowerCase()} format.`;
  } else if (missingThemesCount > 0) {
    verdictHeadline = 'Your page matches search intent, but competitors cover more subtopics & user questions.';
    verdictSubtext = `Top-ranking pages cover ${commonHeadingThemes.length - missingThemesCount} of ${commonHeadingThemes.length} subtopic themes found across competitors.`;
  } else {
    verdictHeadline = 'Content depth & entity coverage gaps detected vs ranking pages.';
    verdictSubtext = 'Enhance key paragraphs with core missing entities and structured Q&A sections.';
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
