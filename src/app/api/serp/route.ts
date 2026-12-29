import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { verifySameOrigin } from '@/lib/csrf';
import { auditRateLimiter } from '@/lib/rate-limiter';
import { serpCache } from '@/lib/lru-cache';
import {
  fetchSerpResults,
  normalizeSerpCountry,
  SerpProviderError,
} from '@/lib/serp-provider';
import {
  getPersistentCachedSerpResult,
  setPersistentCachedSerpResult,
  getUserByEmail,
  getSiteConfigurations,
  reserveDistributedGuestSerpQuota,
  refundDistributedGuestSerpQuota,
} from '@/lib/db';
import {
  getUserSerpCredits,
  reserveUserSerpCredit,
  refundUserSerpCredit,
} from '@/lib/user-credits';
import { logToolUsage } from '@/lib/activity-logger';
import { SerpLookupPayload } from '@/types/seo';

const SERP_DB_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours

function buildSerpCacheKey(keyword: string, gl: string): string {
  const normKw = keyword.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${normKw}::${gl}`;
}

async function resolveCachedSerp(keyword: string, gl: string): Promise<SerpLookupPayload | null> {
  const cacheKey = buildSerpCacheKey(keyword, gl);
  const ramHit = serpCache.get(cacheKey);
  if (ramHit) return ramHit;

  const dbHit = await getPersistentCachedSerpResult(keyword, gl);
  if (dbHit && Array.isArray(dbHit.organic)) {
    serpCache.set(cacheKey, dbHit as SerpLookupPayload);
    return dbHit as SerpLookupPayload;
  }
  return null;
}

/**
 * GET /api/serp?keyword=...&gl=us&cacheOnly=1
 * - Returns cached SERP organic + People Also Ask data with 0 quota cost.
 * - Or returns current user's remaining daily keyword search quota when keyword is omitted.
 */
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const keyword = (url.searchParams.get('keyword') || '').trim();
    const gl = normalizeSerpCountry(url.searchParams.get('gl') || 'us');
    const session = await auth();
    const userEmail = session?.user?.email;

    const siteConfig = await getSiteConfigurations();
    const defaultLimit = siteConfig?.credits?.freeUserDailySerpCredits ?? 5;

    let quotaInfo = {
      remaining: defaultLimit,
      limit: defaultLimit,
      used: 0,
      isAuthenticated: false,
    };

    if (userEmail) {
      const dbUser = await getUserByEmail(userEmail);
      if (dbUser) {
        const credits = await getUserSerpCredits(userEmail);
        quotaInfo = {
          remaining: credits.remainingCredits,
          limit: credits.limit,
          used: credits.usedCredits,
          isAuthenticated: true,
        };
      }
    }

    if (!keyword) {
      return NextResponse.json({ quota: quotaInfo });
    }

    const cached = await resolveCachedSerp(keyword, gl);
    if (!cached) {
      return NextResponse.json({
        found: false,
        keyword,
        gl,
        organic: [],
        peopleAlsoAsk: [],
        quota: quotaInfo,
      });
    }

    return NextResponse.json({
      found: true,
      cached: true,
      ...cached,
      quota: quotaInfo,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to read SERP cache.' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/serp
 * Body: { keyword: string, gl?: string }
 * Cache-first unified SERP lookup with daily 5-search quota (admin-adjustable).
 */
export async function POST(req: NextRequest) {
  let clientIp = '';
  let reservedUserEmail: string | null = null;
  let reservedGuest = false;

  try {
    if (!verifySameOrigin(req)) {
      return NextResponse.json(
        { error: 'Cross-origin SERP lookup blocked by security policy.' },
        { status: 403 }
      );
    }

    clientIp = auditRateLimiter.getClientIp(req);

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const rawKeyword = typeof body.keyword === 'string' ? body.keyword.trim() : '';
    const gl = normalizeSerpCountry(typeof body.gl === 'string' ? body.gl : 'us');

    if (rawKeyword.length < 2 || rawKeyword.length > 160) {
      return NextResponse.json(
        { error: 'Please enter a valid target keyword (2 to 160 characters).' },
        { status: 400 }
      );
    }

    // 1. Burst rate limit protection
    const rateLimit = await auditRateLimiter.checkDistributed(clientIp, '/api/serp', 1);
    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: `Too many requests. Please wait ${Math.ceil(rateLimit.resetMs / 1000)}s and try again.`,
        },
        { status: 429 }
      );
    }

    const session = await auth();
    const userEmail = session?.user?.email;
    const siteConfig = await getSiteConfigurations();
    const guestDailyLimit = siteConfig?.credits?.freeUserDailySerpCredits ?? 5;

    // 2. Cache Check BEFORE consuming daily quota (saves SerpApi 250/mo allowance & rewards repeat searches)
    const cached = await resolveCachedSerp(rawKeyword, gl);
    if (cached) {
      logToolUsage(req, 'SERP Keyword Search (Cached)', rawKeyword).catch(() => {});

      let quota = {
        remaining: guestDailyLimit,
        limit: guestDailyLimit,
        used: 0,
        isAuthenticated: false,
      };
      if (userEmail) {
        const dbUser = await getUserByEmail(userEmail);
        if (dbUser) {
          const currentCredits = await getUserSerpCredits(userEmail);
          quota = {
            remaining: currentCredits.remainingCredits,
            limit: currentCredits.limit,
            used: currentCredits.usedCredits,
            isAuthenticated: true,
          };
        }
      }

      return NextResponse.json({
        ...cached,
        cached: true,
        quota,
      });
    }

    // 3. Reserve 1 daily keyword search credit (Authenticated user or Guest IP)
    let quotaAfterReservation = {
      remaining: guestDailyLimit,
      limit: guestDailyLimit,
      used: 0,
      isAuthenticated: false,
    };

    if (userEmail) {
      const dbUser = await getUserByEmail(userEmail);
      if (dbUser) {
        const reservation = await reserveUserSerpCredit(userEmail);
        if (!reservation.success) {
          return NextResponse.json(
            {
              error:
                reservation.error ||
                `Daily keyword search limit reached (${reservation.limit}/day). You can still compare pages directly using "By URLs" mode.`,
              quotaExceeded: true,
              quota: {
                remaining: reservation.remainingCredits,
                limit: reservation.limit,
                used: reservation.usedCredits,
                isAuthenticated: true,
              },
            },
            { status: 429 }
          );
        }
        reservedUserEmail = userEmail;
        quotaAfterReservation = {
          remaining: reservation.remainingCredits,
          limit: reservation.limit,
          used: reservation.usedCredits,
          isAuthenticated: true,
        };
      }
    }

    if (!reservedUserEmail) {
      const guestCheck = await reserveDistributedGuestSerpQuota(
        clientIp,
        guestDailyLimit,
        24 * 60 * 60 * 1000
      );
      if (!guestCheck.allowed) {
        return NextResponse.json(
          {
            error: `Daily free keyword search limit reached (${guestCheck.used}/${guestCheck.limit} searches today). Sign in for higher limits or use "By URLs" mode anytime.`,
            quotaExceeded: true,
            quota: {
              remaining: 0,
              limit: guestCheck.limit,
              used: guestCheck.used,
              isAuthenticated: false,
            },
          },
          { status: 429 }
        );
      }
      reservedGuest = true;
      quotaAfterReservation = {
        remaining: guestCheck.remaining,
        limit: guestCheck.limit,
        used: guestCheck.used,
        isAuthenticated: false,
      };
    }

    // 4. Execute live unified SERP query (SerpApi primary -> Serper.dev fallback)
    const serpResult = await fetchSerpResults({ keyword: rawKeyword, gl, hl: 'en' });

    if (!serpResult.organic || serpResult.organic.length === 0) {
      if (reservedUserEmail) await refundUserSerpCredit(reservedUserEmail).catch(() => {});
      if (reservedGuest) await refundDistributedGuestSerpQuota(clientIp).catch(() => {});
      return NextResponse.json(
        { error: `No Google organic results found for "${rawKeyword}". Try a broader keyword or switch to "By URLs" mode.` },
        { status: 404 }
      );
    }

    const payload: SerpLookupPayload = {
      keyword: rawKeyword,
      gl,
      providerUsed: serpResult.providerUsed,
      organic: serpResult.organic,
      peopleAlsoAsk: serpResult.peopleAlsoAsk,
    };

    // 5. Persist to LRU + 72h MySQL cache
    const cacheKey = buildSerpCacheKey(rawKeyword, gl);
    serpCache.set(cacheKey, payload);
    await setPersistentCachedSerpResult(
      rawKeyword,
      gl,
      serpResult.providerUsed,
      payload,
      SERP_DB_TTL_MS
    );

    logToolUsage(req, 'SERP Keyword Search', rawKeyword).catch(() => {});

    return NextResponse.json({
      ...payload,
      cached: false,
      quota: quotaAfterReservation,
    });
  } catch (err: any) {
    if (reservedUserEmail) {
      await refundUserSerpCredit(reservedUserEmail).catch(() => {});
    }
    if (reservedGuest && clientIp) {
      await refundDistributedGuestSerpQuota(clientIp).catch(() => {});
    }

    if (err instanceof SerpProviderError) {
      return NextResponse.json(
        { error: err.message, provider: err.provider },
        { status: err.statusCode >= 400 ? err.statusCode : 502 }
      );
    }

    console.error('[SERP API Error]:', err);
    return NextResponse.json(
      { error: err?.message || 'Failed to fetch SERP results.' },
      { status: 500 }
    );
  }
}
