export interface MetaData {
  title: string;
  titleLength: number;
  titlePixelEstimate: number;
  titleTruncated: boolean;
  description: string;
  descriptionLength: number;
  descriptionTruncated: boolean;
  canonicalUrl: string | null;
  robotsDirective: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  hasJsonLdSchema: boolean;
  schemaTypes?: string[];
}

export interface HeadingItem {
  level: 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
  text: string;
  depth: number;
}

export interface ImageItem {
  src: string;
  alt: string;
  hasAlt: boolean;
  isWebpOrSvg: boolean;
}

export interface ImageAudit {
  totalImages: number;
  missingAltCount: number;
  webpOrSvgCount: number;
  imageList: ImageItem[];
}

export type AnchorCategory = 'Keyword-Rich' | 'Branded' | 'Generic';

export interface LinkItem {
  href: string;
  text: string;
  isExternal: boolean;
  isNofollow: boolean;
  isSponsored?: boolean;
  isUgc?: boolean;
  rel?: string;
  anchorCategory: AnchorCategory;
  isAffiliate: boolean;
  affiliateNetwork?: string | null;
}

export interface LinkAudit {
  totalLinks: number;
  internalCount: number;
  externalCount: number;
  nofollowCount: number;
  sponsoredCount?: number;
  untaggedAffiliateCount?: number;
  affiliateCount: number;
  anchorBreakdown: {
    keywordRichCount: number;
    brandedCount: number;
    genericCount: number;
  };
  affiliateNetworksDetected: string[];
  links: LinkItem[];
}

export interface KeywordItem {
  phrase: string;
  count: number;
  density: number;
  isStuffing: boolean; // density > 3.0%
}

export interface KeywordAnalysis {
  oneGram: KeywordItem[];
  twoGram: KeywordItem[];
  threeGram: KeywordItem[];
  // Full un-truncated keyword arrays used internally by keyword-gap analysis.
  // These are NOT sent to the UI — they exist only for accurate cross-page comparison.
  fullOneGram?: KeywordItem[];
  fullTwoGram?: KeywordItem[];
  fullThreeGram?: KeywordItem[];
}

export interface ReadabilityMetrics {
  fleschReadingEase: number;
  fleschGradeLevel: number;
  gradeLabel: string;
  toneLabel: 'Conversational' | 'Informative' | 'Technical' | 'Academic / Academic Paper';
  totalSentences: number;
  avgSentenceLength: number;
  avgSyllablesPerWord: number;
  complexWordsCount: number;
  complexWordsPercentage: number;
  totalWords?: number;
  readingTimeMinutes?: number;
  passiveVoiceCount?: number;
  passiveVoicePercentage?: number;
  hardSentences?: {
    text: string;
    wordCount: number;
    level: 'hard' | 'very-hard';
  }[];
  complexWordsSample?: string[];
}

export interface TechnicalAudit {
  ttfbMs: number;
  totalDownloadTimeMs: number;
  htmlSizeKb: number;
  domNodeCount: number;
  maxDomDepth: number;
  inlineScriptCount: number;
  inlineScriptSizeKb: number;
  inlineStyleCount: number;
  inlineStyleSizeKb: number;
  externalScriptCount: number;
  externalStyleCount: number;
  hasViewportMeta: boolean;
  hasHttps: boolean;
  hasCharsetMeta: boolean;
  httpStatusCode?: number;
  xRobotsTag?: string | null;
  contentEncoding?: string | null;
  hasHsts?: boolean;
  hreflangTags?: { lang: string; href: string }[];
  technicalScore: number; // 0 - 100
  technicalGrade: 'Fast & Optimized' | 'Moderate Overhead' | 'Heavy & Unoptimized';
  warnings: string[];
}

export interface RobotsValidationResult {
  status: 'ALLOWED' | 'BLOCKED' | 'NO_ROBOTS_TXT';
  robotsUrl: string;
  matchedRule?: string; // e.g., "Disallow: /admin/"
  sitemaps: string[];
  userAgentsFound: string[];
}

export interface TopicalEntity {
  name: string;
  category: 'BRAND' | 'TECHNICAL_TERM' | 'TOPIC_CONCEPT' | 'LOCATION';
  count: number;
  densityPercent: number;
}

export type PageFormatType =
  | 'LISTICLE_COMPARISON'
  | 'HOW_TO_GUIDE'
  | 'PRODUCT_LANDING'
  | 'TOOL_INTERACTIVE'
  | 'REFERENCE_ARTICLE';

export interface SearchIntentData {
  primaryIntent: 'INFORMATIONAL' | 'COMMERCIAL' | 'TRANSACTIONAL' | 'NAVIGATIONAL';
  pageFormat?: PageFormatType;
  confidencePercent: number; // 0 - 100
  intentSignalsFound: string[];
  topicalEntities: TopicalEntity[];
  recommendations: string[];
}

export interface ContentFormatSignals {
  tableCount: number;
  listCount: number;
  tocDetected: boolean;
  videoEmbedCount: number;
  hasAuthorSignal: boolean;
  freshnessDate: string | null;
}

export interface DomainAuthorityPoint {
  date: string;
  score: number;
}

export interface DomainAuthorityInfo {
  domain: string;
  evaluatedHost?: string;
  isSubdomainScore?: boolean;
  found?: boolean;
  pageRank: number; // 0 - 10 (OpenPageRank decimal)
  globalRank: number | null;
  referringDomains?: number | null;
  momentum6m?: number | null;
  momentum12m?: number | null;
  trendDirection?: 'rising' | 'stable' | 'declining';
  historyPoints?: DomainAuthorityPoint[];
  source: 'openpagerank';
}

export interface BulkDomainAuthorityItem {
  inputHost: string;
  found: boolean;
  isYourDomain: boolean;
  authority: DomainAuthorityInfo;
  cached: boolean;
}

export interface BulkDomainAuthoritySummary {
  totalValid: number;
  foundCount: number;
  unrankedCount: number;
  cachedCount: number;
  freshCount: number;
  medianPageRank: number | null;
  avgPageRank: number | null;
  avgReferringDomains: number | null;
  strongestHost: string | null;
  strongestPageRank: number | null;
  risingCount: number;
  decliningCount: number;
  yourHost: string | null;
  yourPageRank: number | null;
  gapVsMedian: number | null;
  gapVsStrongest: number | null;
  verdict: 'Favorable' | 'Competitive' | 'Authority-Heavy' | null;
}

export interface BulkDomainAuthorityResponse {
  success: true;
  results: BulkDomainAuthorityItem[];
  invalidInputs: string[];
  duplicatesRemoved: number;
  summary: BulkDomainAuthoritySummary;
  quota: {
    dailyUncachedLimit: number;
    uncachedUsedToday: number;
    uncachedRemainingToday: number;
    cachedHitsThisRun: number;
  };
}

export interface SpaDiagnostic {
  isClientRenderedSpa: boolean;
  frameworkDetected?: 'Next.js' | 'React SPA' | 'Vue / Nuxt' | 'Generic SPA';
  extractionMethod?: 'DOM' | '__NEXT_DATA__' | 'JSON-LD Schema' | 'Meta Fallback';
  spaWarning?: string;
}

export type KeywordMatchQuality = 'exact' | 'partial' | 'missing';

export interface TargetKeywordPageAnalysis {
  keyword: string;
  keywordScore: number; // 0 - 100
  status: 'Strong' | 'Partial' | 'Weak' | 'Missing';
  inTitle: boolean;
  titleMatch: KeywordMatchQuality;
  inH1: boolean;
  h1Match: KeywordMatchQuality;
  inMetaDescription: boolean;
  descriptionMatch: KeywordMatchQuality;
  inSubheadings: boolean;
  subheadingMatches: number;
  inUrlSlug: boolean;
  isRootUrl: boolean;
  inOpeningText: boolean;
  openingMatch: KeywordMatchQuality;
  bodyCount: number;
  bodyDensity: number; // %
  isStuffing: boolean;
  tokenCoveragePercent: number;
  missingSignals: string[];
}

export interface SinglePageAudit {
  url: string;
  fetchTimeMs: number;
  status: 'success' | 'error';
  errorMessage?: string;
  serpRank?: number;
  wordCount: number;
  characterCount: number;
  readingTimeMinutes: number;
  openingText?: string;
  targetKeywordAnalysis?: TargetKeywordPageAnalysis;
  meta: MetaData;
  headings: HeadingItem[];
  imageAudit: ImageAudit;
  linkAudit: LinkAudit;
  keywords: KeywordAnalysis;
  readability: ReadabilityMetrics;
  technicalAudit: TechnicalAudit;
  robotsValidation?: RobotsValidationResult;
  searchIntent?: SearchIntentData;
  contentFormat?: ContentFormatSignals;
  domainAuthority?: DomainAuthorityInfo;
  spaDiagnostic?: SpaDiagnostic;
}

export interface KeywordGapItem {
  phrase: string;
  nGramType: '1-gram' | '2-gram' | '3-gram';
  presenceMap: { [url: string]: { count: number; density: number } };
  isCommonCore: boolean; // Present across all/most competitors
  missingInUrls: string[]; // Competitor URLs lacking this phrase
  maxDensity: number;
  topCompetitorUrl: string;
  targetPageDensity?: number;
  targetPageCount?: number;
  isTargetPageMissing?: boolean; // Present in 1+ competitors, but 0 on Your Page
  isTargetPageUnderOptimized?: boolean; // Present on Your Page, but competitor avg is 1.5x+ higher
}

export interface KeywordGapAnalysis {
  totalUniqueKeywords: number;
  targetPageUrl?: string;
  targetKeywordSummary?: {
    keyword: string;
    targetPageCount: number;
    targetPageDensity: number;
    competitorMaxDensity: number;
    competitorAvgDensity: number;
    topCompetitorUrl: string;
    presenceMap: { [url: string]: { count: number; density: number } };
  };
  yourPageMissingGaps?: KeywordGapItem[];
  commonCoreKeywords: KeywordGapItem[];
  keywordGaps: KeywordGapItem[];
  allItems: KeywordGapItem[];
}

export interface BatchAuditResponse {
  timestamp: string;
  totalUrls: number;
  results: SinglePageAudit[];
}

export type OpportunityLevel = 'High' | 'Medium' | 'Low';

export interface SerpConsensusPattern {
  frequencyRatio: string; // e.g. "5/5", "4/5", "3/5"
  frequencyPercent: number; // e.g. 100, 80, 60
  patternType: 'TOPIC' | 'QUESTION' | 'STRUCTURE' | 'SCHEMA' | 'INTENT' | 'KEYWORD';
  title: string;
  description: string;
  isPresentOnTarget: boolean;
}

export interface EvidenceRecommendation {
  id: string;
  title: string;
  action: string;
  evidence: string; // e.g. "4/5 ranking pages cover this subtopic"
  businessImpact?: string; // 1-line plain-English commercial/ranking consequence
  isMissing: boolean;
  impact: 'HIGH' | 'MEDIUM' | 'LOW';
  effort: 'LOW' | 'MEDIUM' | 'HIGH';
  quadrant: 'DO_FIRST' | 'PLAN_THIS' | 'DO_NEXT' | 'OPTIONAL';
  category: 'TOPIC' | 'QUESTION' | 'STRUCTURE' | 'INTENT' | 'SCHEMA' | 'ONPAGE' | 'TECH';
}

export interface SerpAlignmentReport {
  alignmentScore: number; // 0 - 100 (Higher = Closer to SERP consensus)
  opportunityCount: number; // e.g. 7 meaningful opportunities found
  verdictHeadline: string;
  verdictSubtext: string;
  highImpactCount: number;
  improvementsCount: number;
  strengthsCount: number;
  targetUrl: string;
  targetKeyword?: string;
  auditMode?: AuditWorkspaceMode;
  peopleAlsoAsk?: SerpPaaItem[];
  wordCountBenchmark?: {
    median: number;
    q1: number;
    q3: number;
    targetMin: number;
    targetMax: number;
  };
  authorityComparison?: {
    targetPageRank?: number;
    competitorMedianPageRank: number;
    targetReferringDomains?: number | null;
    competitorMedianReferringDomains?: number | null;
    hasSignificantAuthorityGap: boolean;
    risingCompetitors?: Array<{ domain: string; momentum6m: number }>;
    summary: string;
  };
  targetKeywordBreakdown?: TargetKeywordPageAnalysis;
  competitorKeywordCoverage?: {
    keyword: string;
    competitorsInTitle: number;
    competitorsInH1: number;
    competitorsInDescription: number;
    competitorsInOpening: number;
    avgCompetitorDensity: number;
    avgCompetitorScore: number;
  };
  top3Opportunities: {
    title: string;
    category: string;
    evidenceText: string;
  }[];
  serpConsensusPatterns: SerpConsensusPattern[];
  technicalHygiene: {
    isCrawlable: boolean;
    isIndexable: boolean;
    hasHttps: boolean;
    hasCanonicalMatch: boolean;
    issues: string[];
  };
  evidenceActions: EvidenceRecommendation[];
  dontTouchStrengths: {
    title: string;
    reason: string;
  }[];
  topicCompatibility?: {
    isAligned: boolean;
    overlapPercent: number;
    mismatchedUrls: string[];
    warningMessage?: string;
  };
}

export type AuditWorkspaceMode = 'compare' | 'blueprint';

export type SerpProviderName = 'serpapi' | 'serper';

export interface SerpOrganicItem {
  position: number;
  title: string;
  link: string;
  displayDomain: string;
  snippet: string;
  isForumOrSocial: boolean;
}

export interface SerpPaaItem {
  question: string;
  snippet?: string;
  link?: string;
  title?: string;
}

export interface SerpLookupPayload {
  keyword: string;
  gl: string;
  providerUsed: SerpProviderName;
  organic: SerpOrganicItem[];
  peopleAlsoAsk: SerpPaaItem[];
}


