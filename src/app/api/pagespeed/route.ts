import { NextRequest, NextResponse } from 'next/server';
import { fetchGooglePageSpeedData, CoreWebVitalsData } from '@/lib/pagespeed';
import { pageSpeedRateLimiter } from '@/lib/rate-limiter';
import { validateUrlSafety } from '@/lib/ssrf-protection';
import { LRUCache } from '@/lib/lru-cache';
import { getSiteConfigurations } from '@/lib/db';

// 1-Hour Bounded LRU Cache (max 200 entries, 1-hour TTL)
const pageSpeedCache = new LRUCache<CoreWebVitalsData>(200, 60 * 60 * 1000);

export async function POST(req: NextRequest) {
  try {
    const siteConfig = await getSiteConfigurations();
    if (!siteConfig.featureFlags.pageSpeedAudit) {
      return NextResponse.json(
        {
          error: 'PageSpeed & Core Web Vitals checks are temporarily paused by an administrator.',
          featureDisabled: true,
        },
        { status: 503 }
      );
    }

    const clientIp = pageSpeedRateLimiter.getClientIp(req);
    const rateLimit = pageSpeedRateLimiter.check(clientIp, '/api/pagespeed');

    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'PageSpeed rate limit exceeded. Please wait a few seconds before testing another URL.' },
        {
          status: 429,
          headers: {
            'Retry-After': String(Math.ceil(rateLimit.resetMs / 1000)),
          },
        }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const { url, strategy = 'mobile', forceRefresh = false } = body as {
      url?: string;
      strategy?: string;
      forceRefresh?: boolean;
    };

    if (!url || typeof url !== 'string' || !url.trim()) {
      return NextResponse.json(
        { error: 'Valid URL parameter is required' },
        { status: 400 }
      );
    }

    const trimmedUrl = url.trim();
    if (trimmedUrl.length > 2000) {
      return NextResponse.json(
        { error: 'URL exceeds maximum allowed length.' },
        { status: 400 }
      );
    }

    const normalizedUrl = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`;
    try {
      await validateUrlSafety(normalizedUrl);
    } catch (secErr: any) {
      const msg = secErr?.message || 'URL is invalid or blocked by security rules.';
      return NextResponse.json(
        { error: msg },
        { status: msg.toLowerCase().includes('blocked') ? 403 : 400 }
      );
    }

    const cleanStrategy = strategy === 'desktop' ? 'desktop' : 'mobile';
    const cacheKey = `${normalizedUrl.toLowerCase()}::${cleanStrategy}`;

    // Check 1-Hour Bounded LRU cache (unless forceRefresh is explicitly requested)
    if (!forceRefresh) {
      const cached = pageSpeedCache.get(cacheKey);
      if (cached) {
        return NextResponse.json({
          ...cached,
          isCached: true,
        });
      }
    }

    // Fetch live Google PageSpeed Insights data using normalized URL
    const data = await fetchGooglePageSpeedData(normalizedUrl, cleanStrategy);

    if (!data) {
      return NextResponse.json(
        { error: 'Failed to fetch PageSpeed data from Google Insights API' },
        { status: 502 }
      );
    }

    // Save to Bounded LRU cache (automatically evicts oldest when exceeding 200 items)
    pageSpeedCache.set(cacheKey, data);

    return NextResponse.json({
      ...data,
      isCached: false,
    });
  } catch (error) {
    console.error('Error in /api/pagespeed route:', error);
    return NextResponse.json(
      { error: 'Internal Server Error while fetching Core Web Vitals' },
      { status: 500 }
    );
  }
}
