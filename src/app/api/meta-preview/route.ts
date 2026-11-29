import { NextRequest, NextResponse } from 'next/server';
import { scrapeURL } from '@/lib/scraper';
import { auditRateLimiter } from '@/lib/rate-limiter';
import { isValidUrl, normalizeUrl } from '@/lib/url-utils';

export async function POST(req: NextRequest) {
  try {
    const clientIp = auditRateLimiter.getClientIp(req);
    const rateLimit = auditRateLimiter.check(clientIp, '/api/meta-preview', 1);

    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: `Rate limit exceeded. Please try again in ${Math.ceil(rateLimit.resetMs / 1000)} seconds.`,
        },
        { status: 429 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    if (!rawUrl || !isValidUrl(rawUrl)) {
      return NextResponse.json(
        { error: 'Please enter a valid website URL (e.g. https://example.com).' },
        { status: 400 }
      );
    }

    const normalized = normalizeUrl(rawUrl);
    const scraped = await scrapeURL(normalized);
    const finalUrl = scraped.finalUrl || normalized;

    let resolvedOgImage = scraped.meta?.ogImage || '';
    if (resolvedOgImage && !/^https?:\/\//i.test(resolvedOgImage)) {
      try {
        resolvedOgImage = new URL(resolvedOgImage, finalUrl).href;
      } catch {
        // Keep raw value if URL resolution fails
      }
    }

    return NextResponse.json({
      url: finalUrl,
      title: scraped.meta?.title || scraped.meta?.ogTitle || '',
      description: scraped.meta?.description || scraped.meta?.ogDescription || '',
      ogImage: resolvedOgImage,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch URL metadata.';
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
