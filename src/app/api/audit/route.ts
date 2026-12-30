import { NextRequest, NextResponse } from 'next/server';
import { scrapeURL } from '@/lib/scraper';
import { analyzePage } from '@/lib/analyzer';
import { validateRobotsTxt } from '@/lib/robots-validator';
import { SinglePageAudit, BatchAuditResponse } from '@/types/seo';
import { auditRateLimiter } from '@/lib/rate-limiter';
import { auditCache, bodyTextCache } from '@/lib/lru-cache';
import { evaluateTargetKeywordOnPage } from '@/lib/target-keyword-analyzer';
import { freemiumLimiter } from '@/lib/freemium-limiter';
import { logToolUsage } from '@/lib/activity-logger';
import { auth } from '@/auth';
import {
  saveUserAudit,
  saveUserAuditSnapshot,
  getUserByEmail,
  getPersistentCachedUrlAudit,
  setPersistentCachedUrlAudit,
  getSiteConfigurations,
} from '@/lib/db';
import {
  reserveUserAuditQuota,
  refundUserAuditQuota,
  getUserAuditQuota,
} from '@/lib/user-credits';
import { verifySameOrigin } from '@/lib/csrf';
import { computeCanonicalSeoScore } from '@/lib/seo-score';
import { isValidUrl, normalizeUrl } from '@/lib/url-utils';
import { fetchDomainAuthorityBatch } from '@/lib/authority-client';

function canonicalizeAuditUrl(rawUrl: string): string {
  const normalized = normalizeUrl(rawUrl);
  try {
    return new URL(normalized).href;
  } catch {
    return normalized;
  }
}

export async function POST(req: NextRequest) {
  let clientIp = '';
  let targetUrls: string[] = [];
  let reservedCount = 0;
  let userEmail: string | null | undefined = undefined;
  let isDbUser = false;
  let userAuditReservation: { success: boolean; remainingCredits: number; limit: number } | null = null;
  let guestReservation: {
    allowed: boolean;
    used: number;
    limit: number;
    remaining: number;
    cooldownSeconds: number;
  } | null = null;

  try {
    if (!verifySameOrigin(req)) {
      return NextResponse.json(
        { error: 'Cross-origin audit request blocked by security policy.' },
        { status: 403 }
      );
    }

    clientIp = auditRateLimiter.getClientIp(req);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const { urls, keyword, forceRefresh = false, ranks } = body as {
      urls: string[];
      keyword?: string;
      forceRefresh?: boolean;
      ranks?: (number | null)[];
    };

    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      return NextResponse.json(
        { error: 'Please provide at least one valid URL to analyze.' },
        { status: 400 }
      );
    }

    // Limit to maximum 5 URLs per request and validate URL syntax before quota reservation
    const rawLimited = urls
      .slice(0, 5)
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter(Boolean);

    if (rawLimited.length === 0) {
      return NextResponse.json(
        { error: 'Please provide at least one valid URL string.' },
        { status: 400 }
      );
    }

    if (rawLimited.length > 1) {
      const siteConfig = await getSiteConfigurations();
      if (!siteConfig.featureFlags.bulkCompetitorAudit) {
        return NextResponse.json(
          {
            error:
              'Multi-URL competitor audit mode is temporarily paused by an administrator. Single-URL audits remain available.',
            featureDisabled: true,
          },
          { status: 503 }
        );
      }
    }

    for (const u of rawLimited) {
      if (u.length > 2000 || !isValidUrl(u)) {
        return NextResponse.json(
          { error: `Invalid URL format: "${u.slice(0, 80)}". Please provide valid HTTP/HTTPS website URLs.` },
          { status: 400 }
        );
      }
    }

    targetUrls = rawLimited.map(canonicalizeAuditUrl);

    // 1. Resolve cache BEFORE charging quota (unless forceRefresh is requested)
    const cachedEntries = await Promise.all(
      targetUrls.map(async (normalizedUrl): Promise<{ audit: SinglePageAudit; bodyText?: string } | null> => {
        if (forceRefresh) return null;
        const ramAudit = auditCache.get(normalizedUrl);
        if (ramAudit) {
          return {
            audit: ramAudit,
            bodyText: bodyTextCache.get(normalizedUrl) || undefined,
          };
        }
        const dbCached = await getPersistentCachedUrlAudit(normalizedUrl);
        if (dbCached && dbCached.audit && dbCached.audit.status === 'success') {
          auditCache.set(normalizedUrl, dbCached.audit);
          if (dbCached.bodyText) {
            bodyTextCache.set(normalizedUrl, dbCached.bodyText);
          }
          return {
            audit: dbCached.audit as SinglePageAudit,
            bodyText: dbCached.bodyText || undefined,
          };
        }
        return null;
      })
    );

    const uncachedCount = cachedEntries.filter((e) => e === null).length;

    // 2. IP Rate Limiting Check (weighted by uncached URLs when cache hits, min 1 check)
    const rateLimit = await auditRateLimiter.checkDistributed(
      clientIp,
      '/api/audit',
      Math.max(1, uncachedCount)
    );

    if (!rateLimit.success) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Too many audit requests from your IP. Please try again in ${Math.ceil(rateLimit.resetMs / 1000)} seconds.` },
        {
          status: 429,
          headers: {
            'X-RateLimit-Limit': String(rateLimit.limit),
            'X-RateLimit-Remaining': '0',
            'Retry-After': String(Math.ceil(rateLimit.resetMs / 1000)),
          },
        }
      );
    }

    // Log tool usage asynchronously
    logToolUsage(req, 'Competitor Audit', targetUrls[0] || undefined).catch(() => {});

    // 3. Authentication & Account-based vs Guest Quota Check (only deduct for uncached URLs!)
    const session = await auth();
    userEmail = session?.user?.email;

    if (userEmail) {
      const dbUser = await getUserByEmail(userEmail);
      if (dbUser) {
        isDbUser = true;

        if (session?.user?.status === 'suspended' || dbUser.status === 'suspended') {
          return NextResponse.json(
            { error: 'Your account has been suspended by an administrator. Please contact support.', isSuspended: true },
            { status: 403 }
          );
        }

        if (uncachedCount > 0) {
          const reservation = await reserveUserAuditQuota(userEmail, uncachedCount);
          if (!reservation.success) {
            return NextResponse.json(
              {
                error: reservation.error || 'Daily limit reached. Credits reset tomorrow.',
                isQuotaExceeded: true,
                cooldownSeconds: 0,
              },
              {
                status: 403,
                headers: {
                  'X-Quota-Limit': String(reservation.limit),
                  'X-Quota-Remaining': '0',
                },
              }
            );
          }
          userAuditReservation = reservation;
          reservedCount = uncachedCount;
        } else {
          const currentQuota = await getUserAuditQuota(userEmail, 0);
          userAuditReservation = {
            success: true,
            remainingCredits: currentQuota.remainingCredits,
            limit: currentQuota.limit,
          };
          reservedCount = 0;
        }
      }
    }

    if (!isDbUser) {
      if (uncachedCount > 0) {
        const quotaReservation = await freemiumLimiter.reserveDistributed(clientIp, uncachedCount);
        if (!quotaReservation.allowed) {
          return NextResponse.json(
            {
              error: `Guest burst limit reached (${quotaReservation.used}/${quotaReservation.limit} URLs in 120s window). Wait ${quotaReservation.cooldownSeconds || 120} seconds or sign in for 20 free daily audits with cloud history.`,
              isQuotaExceeded: true,
              cooldownSeconds: quotaReservation.cooldownSeconds || 120,
            },
            {
              status: 403,
              headers: {
                'X-Quota-Limit': String(quotaReservation.limit),
                'X-Quota-Remaining': '0',
                'Retry-After': String(quotaReservation.cooldownSeconds || 120),
              },
            }
          );
        }
        guestReservation = quotaReservation;
        reservedCount = uncachedCount;
      } else {
        guestReservation = await freemiumLimiter.checkDistributed(clientIp, 0);
        reservedCount = 0;
      }
    }

    const normalizedTargetKeyword = typeof keyword === 'string' && keyword.trim() ? keyword.trim() : '';
    const parsedRanks: (number | undefined)[] = Array.isArray(ranks)
      ? ranks.map((r) => (typeof r === 'number' && Number.isFinite(r) && r > 0 ? Math.round(r) : undefined))
      : [];

    // Fetch domain authority (Open PageRank if configured) concurrently with page scraping
    const authorityPromise = fetchDomainAuthorityBatch(targetUrls).catch(() => new Map());

    let uncachedFailedCount = 0;
    const auditPromises = targetUrls.map(async (normalizedUrl, idx): Promise<SinglePageAudit> => {
      const preCached = cachedEntries[idx];
      if (preCached) {
        if (!normalizedTargetKeyword) return preCached.audit;
        return {
          ...preCached.audit,
          targetKeywordAnalysis: evaluateTargetKeywordOnPage(
            preCached.audit,
            normalizedTargetKeyword,
            preCached.bodyText
          ),
        };
      }

      try {
        const [scraped, robotsValidation] = await Promise.all([
          scrapeURL(normalizedUrl, idx),
          validateRobotsTxt(normalizedUrl),
        ]);

        const baseAuditResult: SinglePageAudit = {
          ...analyzePage(scraped),
          robotsValidation,
        };

        // Store keyword-agnostic base audit and normalized body text in RAM + MySQL persistent cache
        auditCache.set(normalizedUrl, baseAuditResult);
        if (scraped.cleanBodyText) {
          bodyTextCache.set(normalizedUrl, scraped.cleanBodyText);
        }
        setPersistentCachedUrlAudit(normalizedUrl, baseAuditResult, scraped.cleanBodyText || '').catch(() => {});

        if (!normalizedTargetKeyword) {
          return baseAuditResult;
        }

        return {
          ...baseAuditResult,
          targetKeywordAnalysis: evaluateTargetKeywordOnPage(
            baseAuditResult,
            normalizedTargetKeyword,
            scraped.cleanBodyText
          ),
        };
      } catch (err: any) {
        uncachedFailedCount++;
        return {
          url: normalizedUrl,
          fetchTimeMs: 0,
          status: 'error',
          errorMessage: err.message || 'Failed to fetch or parse website content.',
          wordCount: 0,
          characterCount: 0,
          readingTimeMinutes: 0,
          meta: {
            title: '',
            titleLength: 0,
            titlePixelEstimate: 0,
            titleTruncated: false,
            description: '',
            descriptionLength: 0,
            descriptionTruncated: false,
            canonicalUrl: null,
            robotsDirective: null,
            ogTitle: null,
            ogDescription: null,
            ogImage: null,
            hasJsonLdSchema: false,
          },
          headings: [],
          imageAudit: { totalImages: 0, missingAltCount: 0, webpOrSvgCount: 0, imageList: [] },
          linkAudit: {
            totalLinks: 0,
            internalCount: 0,
            externalCount: 0,
            nofollowCount: 0,
            affiliateCount: 0,
            anchorBreakdown: { keywordRichCount: 0, brandedCount: 0, genericCount: 0 },
            affiliateNetworksDetected: [],
            links: [],
          },
          keywords: { oneGram: [], twoGram: [], threeGram: [] },
          readability: {
            fleschReadingEase: 0,
            fleschGradeLevel: 0,
            gradeLabel: 'N/A',
            toneLabel: 'Informative',
            totalSentences: 0,
            avgSentenceLength: 0,
            avgSyllablesPerWord: 0,
            complexWordsCount: 0,
            complexWordsPercentage: 0,
          },
          technicalAudit: {
            ttfbMs: 0,
            totalDownloadTimeMs: 0,
            htmlSizeKb: 0,
            domNodeCount: 0,
            maxDomDepth: 0,
            inlineScriptCount: 0,
            inlineScriptSizeKb: 0,
            inlineStyleCount: 0,
            inlineStyleSizeKb: 0,
            externalScriptCount: 0,
            externalStyleCount: 0,
            hasViewportMeta: false,
            hasHttps: false,
            hasCharsetMeta: false,
            technicalScore: 0,
            technicalGrade: 'Heavy & Unoptimized',
            warnings: [],
          },
        };
      }
    });

    const [rawResults, authorityMap] = await Promise.all([
      Promise.all(auditPromises),
      authorityPromise,
    ]);

    const results: SinglePageAudit[] = rawResults.map((res, idx) => {
      if (res.status !== 'success') return res;
      const serpRank = parsedRanks[idx];
      const domainAuthority = authorityMap.get(targetUrls[idx]) || authorityMap.get(res.url);
      if (serpRank === undefined && !domainAuthority) return res;
      return {
        ...res,
        ...(serpRank !== undefined ? { serpRank } : {}),
        ...(domainAuthority ? { domainAuthority } : {}),
      };
    });

    // If verified DB user, persist unified audit session history and full multi-URL snapshot with canonical score
    if (isDbUser && userEmail) {
      try {
        const successfulResults = results.filter((r) => r.status === 'success');
        if (successfulResults.length > 0) {
          const primaryResult = results[0].status === 'success' ? results[0] : successfulResults[0];
          const competitorResults = results.filter((r) => r !== primaryResult && r.status === 'success');
          const competitorUrls = competitorResults.map((r) => r.url);

          const targetKw =
            typeof keyword === 'string' && keyword.trim()
              ? keyword.trim()
              : primaryResult.keywords?.oneGram?.[0]?.phrase || undefined;

          const canonicalScore = computeCanonicalSeoScore(
            primaryResult,
            normalizedTargetKeyword || undefined
          ).overallScore;

          const now = Date.now();
          const dateLabel = new Date(now).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });

          const sessionId = `audit-sess-${now}-${Math.random().toString(36).slice(2, 7)}`;

          // 1. Save unified audit session to user_audit_history
          await saveUserAudit({
            user_email: userEmail,
            url: primaryResult.url,
            title: primaryResult.meta?.title || 'Audited Webpage',
            score: canonicalScore,
            word_count: primaryResult.wordCount,
            status: primaryResult.status,
            competitor_urls: competitorUrls.length > 0 ? JSON.stringify(competitorUrls) : null,
            competitor_count: competitorUrls.length,
            target_keyword: targetKw || null,
            session_id: sessionId,
          });

          // 2. Save full multi-URL snapshot to user_audit_snapshots
          const snapshotLabel =
            competitorUrls.length > 0
              ? `Competitor Audit vs ${competitorUrls.length} Rivals (${dateLabel})`
              : `Audit (${dateLabel})`;

          await saveUserAuditSnapshot({
            user_email: userEmail,
            url: primaryResult.url,
            label: snapshotLabel,
            score: canonicalScore,
            target_keyword: targetKw || null,
            snapshot_json: JSON.stringify({
              version: 2,
              id: `snap-${now}-${Math.random().toString(36).slice(2, 7)}`,
              sessionId,
              primaryUrl: primaryResult.url,
              urls: targetUrls,
              targetKeyword: targetKw,
              timestamp: now,
              score: canonicalScore,
              audit: primaryResult, // For backwards compatibility with single-URL inspectors
              results: results, // Preserves complete cohort of all audited URLs!
              isCloudSynced: true,
            }),
          });
        }
      } catch (auditSaveErr) {
        console.error('[User Audit History Save Warning]:', auditSaveErr);
      }
    }

    // Reconcile Quota: Only refund failed uncached URLs (bounded by reservedCount)
    const refundCount = Math.min(reservedCount, uncachedFailedCount);

    let updatedQuotaLimit = 20;
    let updatedQuotaRemaining = 20;

    if (isDbUser && userEmail && userAuditReservation) {
      if (refundCount > 0) {
        await refundUserAuditQuota(userEmail, refundCount);
      }
      updatedQuotaLimit = userAuditReservation.limit;
      updatedQuotaRemaining = Math.max(0, userAuditReservation.remainingCredits + refundCount);
      userAuditReservation = null;
    } else if (guestReservation) {
      if (refundCount > 0) {
        await freemiumLimiter.refundDistributed(clientIp, refundCount);
      }
      const updatedGuestQuota = await freemiumLimiter.checkDistributed(clientIp, 0);
      updatedQuotaLimit = updatedGuestQuota.limit;
      updatedQuotaRemaining = updatedGuestQuota.remaining;
      guestReservation = null;
    }

    const responsePayload: BatchAuditResponse = {
      timestamp: new Date().toISOString(),
      totalUrls: results.length,
      results,
    };

    return NextResponse.json(responsePayload, {
      headers: {
        'X-RateLimit-Limit': String(rateLimit.limit),
        'X-RateLimit-Remaining': String(rateLimit.remaining),
        'X-Daily-Quota-Limit': String(updatedQuotaLimit),
        'X-Daily-Quota-Remaining': String(updatedQuotaRemaining),
      },
    });
  } catch (error: any) {
    if (isDbUser && userEmail && userAuditReservation && reservedCount > 0) {
      await refundUserAuditQuota(userEmail, reservedCount).catch(() => {});
    } else if (guestReservation && clientIp && reservedCount > 0) {
      await freemiumLimiter.refundDistributed(clientIp, reservedCount).catch(() => {});
    }

    return NextResponse.json(
      { error: error.message || 'Internal Server Error processing SEO audit request.' },
      { status: 500 }
    );
  }
}
