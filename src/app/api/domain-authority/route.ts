import { NextRequest, NextResponse } from 'next/server';
import { verifySameOrigin } from '@/lib/csrf';
import { diagnosticRateLimiter } from '@/lib/rate-limiter';
import { logToolUsage } from '@/lib/activity-logger';
import {
  consumeDistributedRateLimitBucket,
  peekDistributedRateLimitBucket,
} from '@/lib/db';
import {
  extractAuthorityHost,
  inspectDomainAuthorityHosts,
  isAuthorityLookupConfigured,
  resolveCachedAuthorityMap,
} from '@/lib/authority-client';
import {
  BulkDomainAuthorityItem,
  BulkDomainAuthorityResponse,
  BulkDomainAuthoritySummary,
} from '@/types/seo';

const MAX_BATCH_DOMAINS = 25;
const DAILY_UNCACHED_DOMAIN_LIMIT = 100;
const DAY_WINDOW_MS = 24 * 60 * 60 * 1000;

const globalForDaQuota = globalThis as unknown as {
  guestDaDailyQuota?: Map<string, { hits: number; resetAt: number }>;
};

function getMemoryDailyBucket(
  ip: string,
  cost: number,
  consume: boolean
): { success: boolean; used: number; remaining: number; limit: number } {
  if (!globalForDaQuota.guestDaDailyQuota) {
    globalForDaQuota.guestDaDailyQuota = new Map();
  }
  const map = globalForDaQuota.guestDaDailyQuota;
  const now = Date.now();
  const existing = map.get(ip);
  let hits = 0;
  let resetAt = now + DAY_WINDOW_MS;

  if (existing && existing.resetAt > now) {
    hits = existing.hits;
    resetAt = existing.resetAt;
  }

  if (consume) {
    if (hits + cost > DAILY_UNCACHED_DOMAIN_LIMIT) {
      return {
        success: false,
        used: hits,
        remaining: Math.max(0, DAILY_UNCACHED_DOMAIN_LIMIT - hits),
        limit: DAILY_UNCACHED_DOMAIN_LIMIT,
      };
    }
    hits += cost;
    map.set(ip, { hits, resetAt });
  }

  return {
    success: true,
    used: hits,
    remaining: Math.max(0, DAILY_UNCACHED_DOMAIN_LIMIT - hits),
    limit: DAILY_UNCACHED_DOMAIN_LIMIT,
  };
}

function computeMedian(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median =
    sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Number(median.toFixed(2));
}

function parseRawDomainTokens(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .flatMap((entry) => String(entry ?? '').split(/[\r\n,\s]+/))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[\r\n,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) {
      return NextResponse.json(
        { error: 'Cross-origin authority lookup rejected.' },
        { status: 403 }
      );
    }

    const clientIp = diagnosticRateLimiter.getClientIp(req);
    const rateLimit = await diagnosticRateLimiter.checkDistributed(
      clientIp,
      '/api/domain-authority',
      1
    );
    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: `Rate limit exceeded. Retry in ${Math.ceil(rateLimit.resetMs / 1000)}s.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(Math.ceil(rateLimit.resetMs / 1000)) },
        }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const rawTokens = parseRawDomainTokens(body.domains);
    const rawYourDomain = typeof body.yourDomain === 'string' ? body.yourDomain.trim() : '';
    const forceRefresh = Boolean(body.forceRefresh);

    let yourHost: string | null = null;
    if (rawYourDomain) {
      yourHost = extractAuthorityHost(rawYourDomain);
      if (!yourHost) {
        return NextResponse.json(
          {
            error:
              'Please enter a valid domain or URL in the "Your Domain" field (e.g., yoursite.com).',
          },
          { status: 400 }
        );
      }
    }

    const invalidInputs: string[] = [];
    const seenHosts = new Set<string>();
    const validHosts: string[] = [];
    let duplicatesRemoved = 0;

    if (yourHost) {
      seenHosts.add(yourHost);
      validHosts.push(yourHost);
    }

    for (const token of rawTokens) {
      const host = extractAuthorityHost(token);
      if (!host) {
        invalidInputs.push(token);
        continue;
      }
      if (seenHosts.has(host)) {
        duplicatesRemoved += 1;
        continue;
      }
      seenHosts.add(host);
      validHosts.push(host);
    }

    if (validHosts.length === 0) {
      return NextResponse.json(
        {
          error:
            'Please enter at least 1 valid domain name or URL (for example: example.com).',
          invalidInputs,
        },
        { status: 400 }
      );
    }

    if (validHosts.length > MAX_BATCH_DOMAINS) {
      return NextResponse.json(
        {
          error: `Up to ${MAX_BATCH_DOMAINS} unique domains can be checked per batch (${validHosts.length} detected).`,
        },
        { status: 400 }
      );
    }

    if (!isAuthorityLookupConfigured()) {
      return NextResponse.json(
        {
          error:
            'Domain Authority service is not configured yet (OPENPAGERANK_API_KEY missing).',
        },
        { status: 503 }
      );
    }

    // Check RAM + 7-day MySQL cache BEFORE consuming daily uncached quota
    const preResolved = await resolveCachedAuthorityMap(validHosts, forceRefresh);
    const uncachedCount = preResolved.uncachedHosts.length;

    const bucketKey = `da_daily:${clientIp.slice(0, 100)}`;
    let quotaUsed = 0;
    let quotaRemaining = DAILY_UNCACHED_DOMAIN_LIMIT;

    if (uncachedCount > 0) {
      const dist = await consumeDistributedRateLimitBucket(
        bucketKey,
        DAILY_UNCACHED_DOMAIN_LIMIT,
        DAY_WINDOW_MS,
        uncachedCount
      );
      if (dist) {
        if (!dist.success) {
          return NextResponse.json(
            {
              error: `Daily uncached domain quota reached (${dist.remaining} of ${DAILY_UNCACHED_DOMAIN_LIMIT} remaining today). Cached domains remain unlimited.`,
              quotaExceeded: true,
            },
            { status: 429 }
          );
        }
        quotaRemaining = dist.remaining;
        quotaUsed = DAILY_UNCACHED_DOMAIN_LIMIT - dist.remaining;
      } else {
        const mem = getMemoryDailyBucket(clientIp, uncachedCount, true);
        if (!mem.success) {
          return NextResponse.json(
            {
              error: `Daily uncached domain quota reached (${mem.remaining} of ${DAILY_UNCACHED_DOMAIN_LIMIT} remaining today). Cached domains remain unlimited.`,
              quotaExceeded: true,
            },
            { status: 429 }
          );
        }
        quotaRemaining = mem.remaining;
        quotaUsed = mem.used;
      }
    } else {
      const peek = await peekDistributedRateLimitBucket(bucketKey, DAILY_UNCACHED_DOMAIN_LIMIT);
      if (peek) {
        quotaUsed = peek.used;
        quotaRemaining = peek.remaining;
      } else {
        const mem = getMemoryDailyBucket(clientIp, 0, false);
        quotaUsed = mem.used;
        quotaRemaining = mem.remaining;
      }
    }

    const { resultsByHost, cachedHosts } = await inspectDomainAuthorityHosts(validHosts, {
      forceRefresh,
      preResolved,
    });

    const results: BulkDomainAuthorityItem[] = validHosts.map((host) => {
      const info = resultsByHost.get(host);
      const found = Boolean(info && info.found !== false && info.pageRank > 0);
      return {
        inputHost: host,
        found,
        isYourDomain: Boolean(yourHost && host === yourHost),
        cached: cachedHosts.has(host),
        authority: info || {
          domain: host,
          evaluatedHost: host,
          isSubdomainScore: false,
          found: false,
          pageRank: 0,
          globalRank: null,
          referringDomains: null,
          momentum6m: null,
          momentum12m: null,
          trendDirection: 'stable',
          historyPoints: [],
          source: 'openpagerank',
        },
      };
    });

    const ranked = results.filter((r) => r.found);
    const rankedScores = ranked.map((r) => r.authority.pageRank);
    const medianPageRank = computeMedian(rankedScores);
    const avgPageRank =
      rankedScores.length > 0
        ? Number((rankedScores.reduce((sum, v) => sum + v, 0) / rankedScores.length).toFixed(2))
        : null;

    const refValues = ranked
      .map((r) => r.authority.referringDomains)
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    const avgReferringDomains =
      refValues.length > 0
        ? Math.round(refValues.reduce((sum, v) => sum + v, 0) / refValues.length)
        : null;

    const sortedByRank = [...ranked].sort((a, b) => b.authority.pageRank - a.authority.pageRank);
    const strongest = sortedByRank[0] || null;

    const risingCount = ranked.filter((r) => r.authority.trendDirection === 'rising').length;
    const decliningCount = ranked.filter((r) => r.authority.trendDirection === 'declining').length;

    const yourItem = yourHost ? results.find((r) => r.isYourDomain) : undefined;
    const yourPageRank = yourItem ? (yourItem.found ? yourItem.authority.pageRank : 0) : null;

    const rivalRanked = yourHost ? ranked.filter((r) => !r.isYourDomain) : ranked;
    const rivalMedian = computeMedian(rivalRanked.map((r) => r.authority.pageRank));
    const rivalStrongest =
      [...rivalRanked].sort((a, b) => b.authority.pageRank - a.authority.pageRank)[0] || null;

    const gapVsMedian =
      yourPageRank !== null && rivalMedian !== null
        ? Number((yourPageRank - rivalMedian).toFixed(2))
        : null;
    const gapVsStrongest =
      yourPageRank !== null && rivalStrongest
        ? Number((yourPageRank - rivalStrongest.authority.pageRank).toFixed(2))
        : null;

    let verdict: BulkDomainAuthoritySummary['verdict'] = null;
    if (gapVsMedian !== null) {
      if (gapVsMedian >= -0.35) {
        verdict = 'Favorable';
      } else if (gapVsMedian >= -1.5) {
        verdict = 'Competitive';
      } else {
        verdict = 'Authority-Heavy';
      }
    }

    const summary: BulkDomainAuthoritySummary = {
      totalValid: results.length,
      foundCount: ranked.length,
      unrankedCount: results.length - ranked.length,
      cachedCount: results.filter((r) => r.cached).length,
      freshCount: results.filter((r) => !r.cached).length,
      medianPageRank,
      avgPageRank,
      avgReferringDomains,
      strongestHost: strongest ? strongest.inputHost : null,
      strongestPageRank: strongest ? strongest.authority.pageRank : null,
      risingCount,
      decliningCount,
      yourHost,
      yourPageRank,
      gapVsMedian,
      gapVsStrongest,
      verdict,
    };

    logToolUsage(req, 'Domain Authority Checker', validHosts.slice(0, 3).join(', ')).catch(
      () => {}
    );

    const payload: BulkDomainAuthorityResponse = {
      success: true,
      results,
      invalidInputs: invalidInputs.slice(0, 15),
      duplicatesRemoved,
      summary,
      quota: {
        dailyUncachedLimit: DAILY_UNCACHED_DOMAIN_LIMIT,
        uncachedUsedToday: quotaUsed,
        uncachedRemainingToday: quotaRemaining,
        cachedHitsThisRun: summary.cachedCount,
      },
    };

    return NextResponse.json(payload);
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to inspect domain authority metrics.' },
      { status: 500 }
    );
  }
}
