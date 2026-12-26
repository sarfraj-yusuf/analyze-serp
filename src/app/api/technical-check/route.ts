import { NextRequest, NextResponse } from 'next/server';
import { scrapeURL } from '@/lib/scraper';
import { analyzePage } from '@/lib/analyzer';
import { validateRobotsTxt } from '@/lib/robots-validator';
import { validateSitemapsForUrl } from '@/lib/sitemap-validator';
import { diagnosticRateLimiter } from '@/lib/rate-limiter';
import { auditCache, bodyTextCache } from '@/lib/lru-cache';
import { evaluateTargetKeywordOnPage } from '@/lib/target-keyword-analyzer';
import { isValidUrl, normalizeUrl } from '@/lib/url-utils';
import { validateUrlSafety } from '@/lib/ssrf-protection';
import { verifySameOrigin } from '@/lib/csrf';
import { SinglePageAudit } from '@/types/seo';

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) {
      return NextResponse.json(
        { error: 'Cross-origin diagnostic request rejected.' },
        { status: 403 }
      );
    }

    const clientIp = diagnosticRateLimiter.getClientIp(req);
    const rateLimit = await diagnosticRateLimiter.checkDistributed(clientIp, '/api/technical-check', 1);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: `Rate limit exceeded. Retry in ${Math.ceil(rateLimit.resetMs / 1000)}s.` },
        { status: 429, headers: { 'Retry-After': String(Math.ceil(rateLimit.resetMs / 1000)) } }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const { url, keyword, includeSitemap = false, forceRefresh = false } = body as {
      url?: string;
      keyword?: string;
      includeSitemap?: boolean;
      forceRefresh?: boolean;
    };

    if (!url || typeof url !== 'string' || !isValidUrl(url)) {
      return NextResponse.json({ error: 'Valid HTTP/HTTPS website URL is required.' }, { status: 400 });
    }

    let canonicalUrl = normalizeUrl(url);
    try {
      canonicalUrl = new URL(canonicalUrl).href;
      await validateUrlSafety(canonicalUrl);
    } catch (secErr: any) {
      const msg = secErr?.message || 'URL rejected by security policy.';
      return NextResponse.json(
        { error: msg },
        { status: msg.toLowerCase().includes('blocked') ? 403 : 400 }
      );
    }

    const cleanKw = typeof keyword === 'string' && keyword.trim() ? keyword.trim() : '';
    let result: SinglePageAudit | null = !forceRefresh ? auditCache.get(canonicalUrl) : null;
    let bodyText: string | undefined = result ? bodyTextCache.get(canonicalUrl) || undefined : undefined;

    if (!result) {
      const [scraped, robotsValidation] = await Promise.all([
        scrapeURL(canonicalUrl, 0),
        validateRobotsTxt(canonicalUrl),
      ]);
      result = {
        ...analyzePage(scraped),
        robotsValidation,
      };
      bodyText = scraped.cleanBodyText || undefined;
      auditCache.set(canonicalUrl, result);
      if (bodyText) {
        bodyTextCache.set(canonicalUrl, bodyText);
      }
    }

    const finalResult: SinglePageAudit = cleanKw
      ? {
          ...result,
          targetKeywordAnalysis: evaluateTargetKeywordOnPage(result, cleanKw, bodyText),
        }
      : result;

    const sitemapAudit = includeSitemap
      ? await validateSitemapsForUrl(canonicalUrl, result.robotsValidation?.sitemaps || [])
      : undefined;

    return NextResponse.json({
      success: true,
      result: finalResult,
      sitemapAudit,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to inspect technical diagnostics.' },
      { status: 500 }
    );
  }
}
