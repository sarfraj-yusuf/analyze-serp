import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getSiteConfigurations } from '@/lib/db';
import { verifySameOrigin } from '@/lib/csrf';
import { diagnosticRateLimiter } from '@/lib/rate-limiter';
import {
  discoverCandidateUrlsForInspection,
  fetchGscPerformance,
  fetchGscSitemaps,
  fetchGscSites,
  getValidGscAccessToken,
  GscCoverageScanReport,
  inspectGscUrlBatch,
  siteUrlToBaseOrigin,
} from '@/lib/gsc-client';

export async function POST(req: NextRequest) {
  try {
    const originCheck = verifySameOrigin(req);
    if (!originCheck.valid) {
      return NextResponse.json(
        { error: originCheck.reason || 'Forbidden: Cross-site request rejected.' },
        { status: 403 }
      );
    }

    const siteConfig = await getSiteConfigurations();
    if (!siteConfig.featureFlags.gscIntegration) {
      return NextResponse.json(
        {
          error: 'Google Search Console integration is temporarily paused by an administrator.',
          featureDisabled: true,
        },
        { status: 503 }
      );
    }

    const clientIp = diagnosticRateLimiter.getClientIp(req);
    const rateLimit = await diagnosticRateLimiter.checkDistributed(clientIp, '/api/gsc/coverage', 1);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Retry in ${Math.ceil(rateLimit.resetMs / 1000)}s.` },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(rateLimit.resetMs / 1000)) } }
      );
    }

    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const accessToken = await getValidGscAccessToken(session.user.email);
    if (!accessToken) {
      return NextResponse.json(
        { error: 'Google Search Console is not connected.' },
        { status: 400 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const requestedSite = typeof body.siteUrl === 'string' ? body.siteUrl.trim() : '';
    const customUrls = Array.isArray(body.customUrls)
      ? body.customUrls.filter((u): u is string => typeof u === 'string').slice(0, 15)
      : [];
    const pagesWithImpressionsFromClient = Array.isArray(body.pagesWithImpressions)
      ? body.pagesWithImpressions.filter((u): u is string => typeof u === 'string')
      : null;
    const limit = typeof body.limit === 'number' ? Math.max(1, Math.min(15, body.limit)) : 12;

    const sites = await fetchGscSites(accessToken);
    if (sites.length === 0) {
      return NextResponse.json(
        { error: 'No verified Search Console properties found on this Google account.' },
        { status: 404 }
      );
    }

    const selectedSite =
      sites.find((s) => s.siteUrl === requestedSite)?.siteUrl || sites[0].siteUrl;

    const [sitemaps, pagesWithImpressions] = await Promise.all([
      fetchGscSitemaps(accessToken, selectedSite),
      pagesWithImpressionsFromClient
        ? Promise.resolve(pagesWithImpressionsFromClient)
        : fetchGscPerformance(accessToken, selectedSite, 28)
            .then((p) => p.pagesWithImpressions)
            .catch(() => [] as string[]),
    ]);

    const discovery = await discoverCandidateUrlsForInspection({
      siteUrl: selectedSite,
      sitemaps,
      pagesWithImpressions,
      customUrls,
      limit,
    });

    const inspected = await inspectGscUrlBatch({
      accessToken,
      siteUrl: selectedSite,
      urls: discovery.candidateUrls,
      zeroImpressionSet: discovery.zeroImpressionSet,
      concurrency: 4,
    });

    const byCoverageState: Record<string, number> = {};
    let indexedCount = 0;
    let notIndexedCount = 0;
    let errorCount = 0;

    for (const item of inspected) {
      const stateLabel = item.coverageState || 'Unknown';
      byCoverageState[stateLabel] = (byCoverageState[stateLabel] || 0) + 1;
      if (item.statusCategory === 'indexed') indexedCount += 1;
      else if (item.statusCategory === 'error') errorCount += 1;
      else notIndexedCount += 1;
    }

    const report: GscCoverageScanReport = {
      siteUrl: selectedSite,
      baseOrigin: siteUrlToBaseOrigin(selectedSite),
      sitemaps,
      totalSitemapUrls: discovery.totalSitemapUrls,
      zeroImpressionCandidates: discovery.zeroImpressionCount,
      scannedCount: inspected.length,
      indexedCount,
      notIndexedCount,
      errorCount,
      byCoverageState,
      inspected,
      scannedAt: new Date().toISOString(),
      sourceNote: discovery.sourceNote,
    };

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to scan Search Console index coverage.' },
      { status: 500 }
    );
  }
}
