import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { scrapeURL } from '@/lib/scraper';
import { analyzePageContrast, ContrastReportData } from '@/lib/contrast-analyzer';
import { fetchLighthouseContrastAudit } from '@/lib/pagespeed';
import { diagnosticRateLimiter } from '@/lib/rate-limiter';
import { safeFetchWithSsrf } from '@/lib/ssrf-protection';
import { isValidUrl, normalizeUrl } from '@/lib/url-utils';
import { LRUCache } from '@/lib/lru-cache';

const contrastCache = new LRUCache<ContrastReportData>(100, 15 * 60 * 1000);

async function fetchStylesheetText(sheetUrl: string, timeoutMs: number = 3000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await safeFetchWithSsrf(sheetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/css,*/*;q=0.1',
      },
      maxRedirects: 3,
    });
    if (!res.ok) return '';
    const text = await res.text();
    return text.slice(0, 200000);
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  try {
    const clientIp = diagnosticRateLimiter.getClientIp(req);
    const rateLimit = diagnosticRateLimiter.check(clientIp, '/api/contrast');

    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please try again in a few seconds.' },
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
      return NextResponse.json({ error: 'Invalid JSON request payload.' }, { status: 400 });
    }

    const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
    const includeLighthouse = Boolean(body.includeLighthouse);
    const forceRefresh = Boolean(body.forceRefresh);

    if (!rawUrl || !isValidUrl(rawUrl)) {
      return NextResponse.json(
        { error: 'Please enter a valid website URL (e.g. https://example.com).' },
        { status: 400 }
      );
    }

    if (rawUrl.length > 2000) {
      return NextResponse.json(
        { error: 'URL exceeds maximum allowed length.' },
        { status: 400 }
      );
    }

    const normalizedUrl = normalizeUrl(rawUrl);
    const cacheKey = `${normalizedUrl.toLowerCase()}::lh=${includeLighthouse}`;

    if (!forceRefresh) {
      const cached = contrastCache.get(cacheKey);
      if (cached) {
        return NextResponse.json({
          success: true,
          report: cached,
          isCached: true,
        });
      }
    }

    let scraped;
    try {
      scraped = await scrapeURL(normalizedUrl);
    } catch (scrapeErr: any) {
      const msg = scrapeErr?.message || 'Unable to fetch target website.';
      const isBlocked = msg.startsWith('Blocked');
      return NextResponse.json(
        { error: msg },
        { status: isBlocked ? 403 : 422 }
      );
    }

    const finalUrl = scraped.finalUrl || normalizedUrl;

    // Extract up to 6 external stylesheet URLs in document order
    const $ = cheerio.load(scraped.html);
    const stylesheetHrefs: string[] = [];
    const seenSheets = new Set<string>();

    $('link[rel="stylesheet"], link[rel~="stylesheet"]').each((_, el) => {
      const href = $(el).attr('href')?.trim();
      const media = ($(el).attr('media') || '').toLowerCase();
      if (media && media.includes('print')) return;
      if (href && !href.startsWith('data:') && stylesheetHrefs.length < 6) {
        try {
          const resolved = new URL(href, finalUrl).toString();
          if (!seenSheets.has(resolved)) {
            seenSheets.add(resolved);
            stylesheetHrefs.push(resolved);
          }
        } catch {
          // Ignore invalid stylesheet URL
        }
      }
    });

    const cssFetchPromise = (async (): Promise<string> => {
      if (stylesheetHrefs.length === 0) return '';
      const fetched = await Promise.allSettled(
        stylesheetHrefs.map((sheetUrl) => fetchStylesheetText(sheetUrl, 3000))
      );

      const sheets = fetched.map((r, i) => ({
        url: stylesheetHrefs[i],
        css: r.status === 'fulfilled' ? r.value : '',
      }));

      // Resolve up to 3 top-level @import stylesheets one level deep
      const importUrls: string[] = [];
      for (const s of sheets) {
        if (!s.css || importUrls.length >= 3) continue;
        const importMatches = s.css.matchAll(/@import\s+(?:url\(\s*)?['"]?([^'")\s]+)['"]?\s*\)?[^;]*;/gi);
        for (const m of importMatches) {
          if (importUrls.length >= 3) break;
          try {
            const resolvedImport = new URL(m[1], s.url).toString();
            if (!seenSheets.has(resolvedImport)) {
              seenSheets.add(resolvedImport);
              importUrls.push(resolvedImport);
            }
          } catch {
            // Ignore malformed @import URL
          }
        }
      }

      let importedCss = '';
      if (importUrls.length > 0) {
        const importResults = await Promise.allSettled(
          importUrls.map((u) => fetchStylesheetText(u, 2500))
        );
        importedCss = importResults
          .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
          .map((r) => r.value)
          .join('\n');
      }

      return [importedCss, ...sheets.map((s) => s.css)].filter(Boolean).join('\n');
    })();

    const lighthousePromise = includeLighthouse
      ? fetchLighthouseContrastAudit(finalUrl)
      : Promise.resolve(undefined);

    const [externalCss, lighthouseAudit] = await Promise.all([
      cssFetchPromise,
      lighthousePromise,
    ]);

    const report = analyzePageContrast(scraped.html, finalUrl, externalCss);
    if (lighthouseAudit) {
      report.lighthouseAudit = lighthouseAudit;
    }

    // Never poison 15m cache when user explicitly asked for Chrome Lighthouse and it was unavailable
    if (!includeLighthouse || lighthouseAudit?.status !== 'unavailable') {
      contrastCache.set(cacheKey, report);
    }

    return NextResponse.json({
      success: true,
      report,
      isCached: false,
    });
  } catch (error: any) {
    console.error('Error in /api/contrast route:', error);
    return NextResponse.json(
      { error: error?.message || 'Unexpected error while analyzing color contrast.' },
      { status: 500 }
    );
  }
}
