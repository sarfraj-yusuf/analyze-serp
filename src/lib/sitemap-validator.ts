import * as cheerio from 'cheerio';
import { validateUrlSafety, safeFetchWithSsrf } from './ssrf-protection';
import { probeSingleLinkStatus } from './broken-link-checker';

export interface SitemapAuditResult {
  found: boolean;
  sitemapUrl: string;
  isIndex: boolean;
  childSitemapsCount: number;
  urlCount: number;
  hasLastmod: boolean;
  sampleUrlsChecked: number;
  brokenSampleUrls: Array<{ url: string; statusCode: number; error?: string }>;
  discoveredUrls: string[];
  issues: string[];
}

export function parseSitemapXmlContent(xml: string, baseOrigin: string): {
  isIndex: boolean;
  childSitemaps: string[];
  urls: Array<{ loc: string; hasLastmod: boolean }>;
} {
  const $ = cheerio.load(xml, { xmlMode: true });
  const childSitemaps: string[] = [];
  const urls: Array<{ loc: string; hasLastmod: boolean }> = [];

  $('sitemap > loc').each((_, el) => {
    const loc = $(el).text().trim();
    if (loc && /^https?:\/\//i.test(loc)) {
      childSitemaps.push(loc);
    }
  });

  $('url').each((_, el) => {
    const loc = $(el).find('loc').first().text().trim();
    const lastmod = $(el).find('lastmod').first().text().trim();
    if (loc && /^https?:\/\//i.test(loc)) {
      urls.push({ loc, hasLastmod: Boolean(lastmod) });
    }
  });

  // Fallback for non-strict XML tags
  if (childSitemaps.length === 0 && urls.length === 0) {
    $('loc').each((_, el) => {
      const loc = $(el).text().trim();
      if (loc && (/^https?:\/\//i.test(loc) || loc.startsWith('/'))) {
        try {
          urls.push({ loc: new URL(loc, baseOrigin).href, hasLastmod: false });
        } catch {}
      }
    });
  }

  return {
    isIndex: childSitemaps.length > 0,
    childSitemaps,
    urls,
  };
}

async function fetchXmlText(url: string): Promise<string | null> {
  try {
    await validateUrlSafety(url);
    const res = await safeFetchWithSsrf(url, {
      method: 'GET',
      signal: AbortSignal.timeout(5000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AnalyzeSERPSitemapBot/1.0)',
        Accept: 'application/xml, text/xml, text/plain, */*',
      },
      maxRedirects: 3,
    });
    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      return null;
    }
    const text = await res.text();
    return text.slice(0, 2 * 1024 * 1024); // Guard memory at 2MB XML
  } catch {
    return null;
  }
}

/**
 * Fetches and validates XML sitemap(s) declared in robots.txt or default /sitemap.xml.
 */
export async function validateSitemapsForUrl(
  targetUrl: string,
  robotsSitemaps: string[] = []
): Promise<SitemapAuditResult> {
  let origin = '';
  try {
    origin = new URL(targetUrl).origin;
  } catch {
    return {
      found: false,
      sitemapUrl: `${targetUrl}/sitemap.xml`,
      isIndex: false,
      childSitemapsCount: 0,
      urlCount: 0,
      hasLastmod: false,
      sampleUrlsChecked: 0,
      brokenSampleUrls: [],
      discoveredUrls: [],
      issues: ['Invalid base URL for sitemap discovery.'],
    };
  }

  const candidates = Array.from(
    new Set([
      ...(robotsSitemaps || []).filter((u) => /^https?:\/\//i.test(u)),
      `${origin}/sitemap.xml`,
      `${origin}/sitemap_index.xml`,
    ])
  ).slice(0, 3);

  let activeUrl = candidates[0];
  let xmlText: string | null = null;

  for (const candidate of candidates) {
    const text = await fetchXmlText(candidate);
    if (text && (text.includes('<urlset') || text.includes('<sitemapindex') || text.includes('<loc>'))) {
      activeUrl = candidate;
      xmlText = text;
      break;
    }
  }

  if (!xmlText) {
    return {
      found: false,
      sitemapUrl: `${origin}/sitemap.xml`,
      isIndex: false,
      childSitemapsCount: 0,
      urlCount: 0,
      hasLastmod: false,
      sampleUrlsChecked: 0,
      brokenSampleUrls: [],
      discoveredUrls: [],
      issues: ['No accessible XML sitemap found at robots.txt declarations or /sitemap.xml.'],
    };
  }

  const parsed = parseSitemapXmlContent(xmlText, origin);
  let collectedUrls = [...parsed.urls];

  // If sitemap index, inspect up to 2 child sitemaps cleanly
  if (parsed.isIndex && parsed.childSitemaps.length > 0) {
    const childTexts = await Promise.all(parsed.childSitemaps.slice(0, 2).map(fetchXmlText));
    for (const ct of childTexts) {
      if (!ct) continue;
      const childParsed = parseSitemapXmlContent(ct, origin);
      collectedUrls.push(...childParsed.urls);
    }
  }

  const uniqueLocs = Array.from(new Set(collectedUrls.map((u) => u.loc)));
  const hasLastmod = collectedUrls.some((u) => u.hasLastmod);
  const issues: string[] = [];

  if (uniqueLocs.length === 0) {
    issues.push('XML sitemap is reachable but contains 0 <loc> URL entries.');
  }
  if (uniqueLocs.length > 0 && !hasLastmod) {
    issues.push('Sitemap URLs omit <lastmod> timestamps used to hint crawl freshness.');
  }

  // Verify live HTTP health of a bounded sample (up to 6 URLs)
  const sample = uniqueLocs.slice(0, 6);
  const sampleResults = await Promise.all(sample.map((u) => probeSingleLinkStatus(u, 3500)));
  const brokenSampleUrls = sampleResults
    .filter((r) => r.isBroken)
    .map((r) => ({ url: r.url, statusCode: r.statusCode, error: r.error }));

  if (brokenSampleUrls.length > 0) {
    issues.push(`${brokenSampleUrls.length} of ${sample.length} sampled sitemap URL(s) returned 4xx/5xx or failed.`);
  }

  return {
    found: true,
    sitemapUrl: activeUrl,
    isIndex: parsed.isIndex,
    childSitemapsCount: parsed.childSitemaps.length,
    urlCount: uniqueLocs.length,
    hasLastmod,
    sampleUrlsChecked: sample.length,
    brokenSampleUrls,
    discoveredUrls: uniqueLocs.slice(0, 500),
    issues,
  };
}
