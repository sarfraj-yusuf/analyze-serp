import { NextRequest, NextResponse } from 'next/server';
import { runBoundedSiteCrawl } from '@/lib/site-crawler';
import { auditRateLimiter } from '@/lib/rate-limiter';
import { verifySameOrigin } from '@/lib/csrf';
import { isValidUrl, normalizeUrl } from '@/lib/url-utils';
import { validateUrlSafety } from '@/lib/ssrf-protection';
import { auth } from '@/auth';
import { saveCrawlJobRecord, getSiteConfigurations } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) {
      return NextResponse.json({ error: 'Cross-origin crawl request rejected.' }, { status: 403 });
    }

    const siteConfig = await getSiteConfigurations();
    if (!siteConfig.featureFlags.siteCrawler) {
      return NextResponse.json(
        {
          error: 'Deep Site Crawler is temporarily paused by an administrator.',
          featureDisabled: true,
        },
        { status: 503 }
      );
    }

    const clientIp = auditRateLimiter.getClientIp(req);
    const rateLimit = await auditRateLimiter.checkDistributed(clientIp, '/api/crawl', 3);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: `Crawl rate limit exceeded. Wait ${Math.ceil(rateLimit.resetMs / 1000)}s before starting another site crawl.` },
        { status: 429 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const { url, maxPages = 15 } = body as { url?: string; maxPages?: number };
    if (!url || typeof url !== 'string' || !isValidUrl(url)) {
      return NextResponse.json({ error: 'Valid seed HTTP/HTTPS URL is required.' }, { status: 400 });
    }

    const normalizedSeed = normalizeUrl(url);
    try {
      await validateUrlSafety(normalizedSeed);
    } catch (secErr: any) {
      const msg = secErr?.message || 'Seed URL rejected by security policy.';
      return NextResponse.json(
        { error: msg },
        { status: msg.toLowerCase().includes('blocked') ? 403 : 400 }
      );
    }

    const clampedMaxPages = Math.max(3, Math.min(25, Math.floor(Number(maxPages) || 15)));
    const crawlReport = await runBoundedSiteCrawl(normalizedSeed, {
      maxPages: clampedMaxPages,
      maxDurationMs: 20000,
    });

    const session = await auth();
    saveCrawlJobRecord({
      id: `crawl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      user_email: session?.user?.email || null,
      seed_url: crawlReport.seedUrl,
      status: 'completed',
      pages_crawled: crawlReport.pagesCrawled,
      orphans_count: crawlReport.orphanSitemapUrls.length,
      broken_count: crawlReport.brokenPages.length,
      duplicates_count:
        crawlReport.duplicateTitles.length +
        crawlReport.duplicateDescriptions.length +
        crawlReport.duplicateH1s.length,
      summary_json: JSON.stringify({
        sitemapUrlCount: crawlReport.sitemapUrlCount,
        depthDistribution: crawlReport.depthDistribution,
      }),
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      report: crawlReport,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to complete bounded site crawl.' },
      { status: 500 }
    );
  }
}
