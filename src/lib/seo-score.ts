import { SinglePageAudit } from '@/types/seo';
import { evaluateTargetKeywordOnPage } from './target-keyword-analyzer';

export interface CanonicalSeoScoreResult {
  overallScore: number; // 0 - 100
  onPageScore: number; // 0 - 100
  technicalScore: number; // 0 - 100
  keywordScore: number | null;
  status: 'Optimal' | 'Needs Work' | 'Critical';
  letterGrade: 'A+' | 'A' | 'B' | 'C' | 'D';
}

/**
 * Computes one unified canonical 0-100 SEO score across On-Page SEO (60%),
 * Technical Infrastructure (40%), and optional Target Keyword Optimization.
 */
export function computeCanonicalSeoScore(
  audit: SinglePageAudit,
  targetKeyword?: string
): CanonicalSeoScoreResult {
  if (!audit || audit.status === 'error') {
    return {
      overallScore: 0,
      onPageScore: 0,
      technicalScore: 0,
      keywordScore: null,
      status: 'Critical',
      letterGrade: 'D',
    };
  }

  const { meta, headings = [], wordCount = 0, imageAudit, keywords, readability, technicalAudit } = audit;

  // 1. On-Page & Content Health (0 - 100)
  let baseOnPage = 0;

  // Title Tag (15 pts)
  if (meta.titleLength > 0 && !meta.titleTruncated) {
    baseOnPage += 15;
  } else if (meta.titleLength > 0) {
    baseOnPage += 8;
  }

  // Meta Description (15 pts)
  if (meta.descriptionLength > 0 && !meta.descriptionTruncated) {
    baseOnPage += 15;
  } else if (meta.descriptionLength > 0) {
    baseOnPage += 8;
  }

  // Heading Structure (20 pts)
  const h1Count = headings.filter((h) => h.level === 'h1').length;
  const h2Count = headings.filter((h) => h.level === 'h2').length;
  if (h1Count === 1 && h2Count > 0) {
    baseOnPage += 20;
  } else if (h1Count === 1) {
    baseOnPage += 14;
  } else if (h1Count > 1) {
    baseOnPage += 10;
  }

  // Content Depth (15 pts)
  if (wordCount >= 800) {
    baseOnPage += 15;
  } else if (wordCount >= 450) {
    baseOnPage += 11;
  } else if (wordCount >= 250) {
    baseOnPage += 7;
  } else if (wordCount > 0) {
    baseOnPage += 3;
  }

  // Image Alt & Schema (15 pts: 10 images + 5 JSON-LD)
  if (!imageAudit || imageAudit.totalImages === 0 || imageAudit.missingAltCount === 0) {
    baseOnPage += 10;
  } else {
    const ratio = (imageAudit.totalImages - imageAudit.missingAltCount) / Math.max(1, imageAudit.totalImages);
    baseOnPage += Math.round(ratio * 10);
  }
  if (meta.hasJsonLdSchema) {
    baseOnPage += 5;
  }

  // Readability & Keyword Safety (20 pts: 10 readability + 10 no stuffing)
  const ease = readability?.fleschReadingEase ?? 60;
  if (ease >= 55) baseOnPage += 10;
  else if (ease >= 40) baseOnPage += 6;
  else baseOnPage += 3;

  const hasStuffing =
    (keywords?.oneGram || []).some((k) => k.isStuffing) ||
    (keywords?.twoGram || []).some((k) => k.density > 2.5) ||
    (keywords?.threeGram || []).some((k) => k.density > 2.5);
  baseOnPage += hasStuffing ? 3 : 10;

  let keywordScore: number | null = null;
  let onPageScore = Math.min(100, Math.max(0, baseOnPage));

  const trimmedKeyword = (targetKeyword || audit.targetKeywordAnalysis?.keyword || '').trim();
  if (trimmedKeyword) {
    const kwEval = evaluateTargetKeywordOnPage(audit, trimmedKeyword);
    keywordScore = kwEval.keywordScore;
    onPageScore = Math.min(100, Math.max(0, Math.round(onPageScore * 0.75 + kwEval.keywordScore * 0.25)));
  }

  // 2. Technical Health (0 - 100)
  const technicalScore = Math.min(100, Math.max(0, technicalAudit?.technicalScore ?? 70));

  // 3. Canonical Weighted Overall Score (60% On-Page, 40% Technical)
  const overallScore = Math.min(100, Math.max(0, Math.round(onPageScore * 0.6 + technicalScore * 0.4)));

  return {
    overallScore,
    onPageScore,
    technicalScore,
    keywordScore,
    status: getCanonicalSeoStatus(overallScore),
    letterGrade: getCanonicalLetterGrade(overallScore),
  };
}

export function getCanonicalSeoStatus(score: number): 'Optimal' | 'Needs Work' | 'Critical' {
  if (score >= 80) return 'Optimal';
  if (score >= 60) return 'Needs Work';
  return 'Critical';
}

export function getCanonicalLetterGrade(score: number): 'A+' | 'A' | 'B' | 'C' | 'D' {
  if (score >= 85) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 70) return 'B';
  if (score >= 60) return 'C';
  return 'D';
}
