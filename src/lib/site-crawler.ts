import * as cheerio from 'cheerio';
import { validateUrlSafety, safeFetchWithSsrf } from './ssrf-protection';
import { evaluateRobotsTxtContent } from './robots-validator';
import { validateSitemapsForUrl } from './sitemap-validator';

export interface CrawledPageSummary {
  url: string;
  depth: number;
  statusCode: number;
  title: string;
  h1: string;
  metaDescription: string;
  canonicalUrl: string | null;
  wordCount: number;
  inlinksCount: number;
  outlinksCount: number;
  isIndexable: boolean;
  error?: string;
}

export interface DuplicateIssueGroup {
  value: string;
  urls: string[];
}

export interface BoundedSiteCrawlReport {
  seedUrl: string;
  origin: string;
  maxPages: number;
  pagesCrawled: number;
  durationMs: number;
  sitemapUrlCount: number;
  pages: CrawledPageSummary[];
  brokenPages: CrawledPageSummary[];
  orphanSitemapUrls: string[];
  duplicateTitles: DuplicateIssueGroup[];
  duplicateDescriptions: DuplicateIssueGroup[];
  duplicateH1s: DuplicateIssueGroup[];
  missingTitleUrls: string[];
  missingH1Urls: string[];
  depthDistribution: Record<number, number>;
}

const SKIPPED_EXTENSIONS = /\.(?:pdf|jpg|jpeg|png|webp|gif|svg|ico|css|js|json|xml|zip|gz|mp4|webm|mp3|woff2?|ttf|eot)(?:\?.*)?$/i;

function normalizeCrawlUrl(raw: string, base: string, allowedHostname: string): string | null {
  try {
    const parsed = new URL(raw, base);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (host !== allowedHostname && host !== `www.${allowedHostname}` && `www.${host}` !== allowedHostname) {
      return null;
    }
    if (SKIPPED_EXTENSIONS.test(parsed.pathname)) return null;
    parsed.hash = '';
    // Normalize trailing slash on non-root paths carefully
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Finds exact duplicate values shared by 2+ pages (titles, descriptions, H1s).
 */
export function findDuplicateGroups(
  pages: CrawledPageSummary[],
  extractor: (p: CrawledPageSummary) => string
): DuplicateIssueGroup[] {
  const buckets = new Map<string, { displayValue: string; urls: string[] }>();

  for (const page of pages) {
    if (page.statusCode < 200 || page.statusCode >= 300) continue;
    const raw = (extractor(page) || '').trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const existing = buckets.get(key);
    if (existing) {
      if (!existing.urls.includes(page.url)) {
        existing.urls.push(page.url);
      }
    } else {
      buckets.set(key, { displayValue: raw, urls: [page.url] });
    }
  }

  return Array.from(buckets.values())
    .filter((b) => b.urls.length >= 2)
    .map((b) => ({ value: b.displayValue, urls: b.urls }))
    .sort((a, b) => b.urls.length - a.urls.length);
}

/**
 * Runs a bounded same-origin BFS site crawl (up to 25 pages) respecting robots.txt and SSRF,
 * cross-checking discovered internal links against sitemap.xml to uncover real orphan URLs,
 * broken internal pages, crawl depth, and site-wide duplicate meta tags.
 */
export async function runBoundedSiteCrawl(
  rawSeedUrl: string,
  options?: { maxPages?: number; maxDurationMs?: number }
): Promise<BoundedSiteCrawlReport> {
  const startTime = Date.now();
  const maxPages = Math.max(2, Math.min(25, options?.maxPages ?? 15));
  const maxDurationMs = Math.max(5000, Math.min(25000, options?.maxDurationMs ?? 20000));

  const trimmed = /^https?:\/\//i.test(rawSeedUrl.trim())
    ? rawSeedUrl.trim()
    : `https://${rawSeedUrl.trim()}`;

  await validateUrlSafety(trimmed);
  const seedObj = new URL(trimmed);
  const allowedHost = seedObj.hostname.toLowerCase();
  const canonicalSeed = normalizeCrawlUrl(trimmed, trimmed, allowedHost) || seedObj.href;

  // 1. Fetch robots.txt & sitemap baseline in parallel
  let robotsText = '';
  const robotsUrl = `${seedObj.origin}/robots.txt`;
  try {
    const robotsRes = await safeFetchWithSsrf(robotsUrl, {
      signal: AbortSignal.timeout(3500),
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AnalyzeSERPCrawler/1.0)' },
    });
    if (robotsRes.ok) {
      robotsText = await robotsRes.text();
    } else {
      robotsRes.body?.cancel().catch(() => {});
    }
  } catch {}

  const robotsMeta = robotsText ? evaluateRobotsTxtContent(robotsText, '/', robotsUrl) : null;
  const sitemapReport = await validateSitemapsForUrl(canonicalSeed, robotsMeta?.sitemaps || []).catch(() => ({
    found: false,
    sitemapUrl: `${seedObj.origin}/sitemap.xml`,
    isIndex: false,
    childSitemapsCount: 0,
    urlCount: 0,
    hasLastmod: false,
    sampleUrlsChecked: 0,
    brokenSampleUrls: [],
    discoveredUrls: [] as string[],
    issues: [],
  }));

  // 2. BFS crawl queue
  const queue: Array<{ url: string; depth: number }> = [{ url: canonicalSeed, depth: 0 }];
  const queuedOrVisited = new Set<string>([canonicalSeed]);
  const inlinkMap = new Map<string, Set<string>>();
  const pages: CrawledPageSummary[] = [];

  async function crawlOne(item: { url: string; depth: number }): Promise<void> {
    if (Date.now() - startTime > maxDurationMs) return;

    try {
      const parsed = new URL(item.url);
      if (robotsText) {
        const robotsCheck = evaluateRobotsTxtContent(robotsText, parsed.pathname + parsed.search, robotsUrl);
        if (robotsCheck.status === 'BLOCKED') {
          pages.push({
            url: item.url,
            depth: item.depth,
            statusCode: 0,
            title: '',
            h1: '',
            metaDescription: '',
            canonicalUrl: null,
            wordCount: 0,
            inlinksCount: inlinkMap.get(item.url)?.size || 0,
            outlinksCount: 0,
            isIndexable: false,
            error: `Blocked by robots.txt (${robotsCheck.matchedRule || 'Disallow'})`,
          });
          return;
        }
      }

      await validateUrlSafety(item.url);
      const res = await safeFetchWithSsrf(item.url, {
        signal: AbortSignal.timeout(4500),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AnalyzeSERPCrawler/1.0)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        },
        maxRedirects: 3,
      });

      const statusCode = res.status;
      const contentType = res.headers.get('content-type') || '';
      const xRobots = res.headers.get('x-robots-tag') || '';

      if (!res.ok || (contentType && !contentType.includes('text/html') && !contentType.includes('xhtml'))) {
        res.body?.cancel().catch(() => {});
        pages.push({
          url: item.url,
          depth: item.depth,
          statusCode,
          title: '',
          h1: '',
          metaDescription: '',
          canonicalUrl: null,
          wordCount: 0,
          inlinksCount: inlinkMap.get(item.url)?.size || 0,
          outlinksCount: 0,
          isIndexable: false,
          error: !res.ok ? `HTTP ${statusCode}` : `Non-HTML (${contentType})`,
        });
        return;
      }

      const html = (await res.text()).slice(0, 1500000);
      const $ = cheerio.load(html);

      const title = $('title').first().text().replace(/\s+/g, ' ').trim();
      const h1 = $('h1').first().text().replace(/\s+/g, ' ').trim();
      const metaDescription = $('meta[name="description"]').attr('content')?.replace(/\s+/g, ' ').trim() || '';
      const canonicalRaw = $('link[rel="canonical"]').attr('href')?.trim() || null;
      let canonicalUrl: string | null = null;
      if (canonicalRaw) {
        try {
          canonicalUrl = new URL(canonicalRaw, item.url).href;
        } catch {
          canonicalUrl = canonicalRaw;
        }
      }
      const metaRobots = $('meta[name="robots"]').attr('content')?.toLowerCase() || '';
      const isIndexable = !metaRobots.includes('noindex') && !/\b(?:noindex|none)\b/i.test(xRobots);

      const internalTargets = new Set<string>();
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href')?.trim();
        if (!href) return;
        const normalizedTarget = normalizeCrawlUrl(href, item.url, allowedHost);
        if (!normalizedTarget) return;
        internalTargets.add(normalizedTarget);

        if (!inlinkMap.has(normalizedTarget)) {
          inlinkMap.set(normalizedTarget, new Set());
        }
        inlinkMap.get(normalizedTarget)!.add(item.url);

        if (!queuedOrVisited.has(normalizedTarget) && queuedOrVisited.size < maxPages * 2) {
          queuedOrVisited.add(normalizedTarget);
          queue.push({ url: normalizedTarget, depth: item.depth + 1 });
        }
      });

      $('script, style, noscript').remove();
      const textWords = ($('main').text() || $('body').text() || '').trim().split(/\s+/).filter(Boolean).length;

      pages.push({
        url: item.url,
        depth: item.depth,
        statusCode,
        title,
        h1,
        metaDescription,
        canonicalUrl,
        wordCount: textWords,
        inlinksCount: inlinkMap.get(item.url)?.size || 0,
        outlinksCount: internalTargets.size,
        isIndexable,
      });
    } catch (err: any) {
      pages.push({
        url: item.url,
        depth: item.depth,
        statusCode: 0,
        title: '',
        h1: '',
        metaDescription: '',
        canonicalUrl: null,
        wordCount: 0,
        inlinksCount: inlinkMap.get(item.url)?.size || 0,
        outlinksCount: 0,
        isIndexable: false,
        error: err?.message || 'Crawl error',
      });
    }
  }

  // Process BFS queue in batches of concurrency 4
  while (queue.length > 0 && pages.length < maxPages && Date.now() - startTime < maxDurationMs) {
    const remainingSlots = maxPages - pages.length;
    const batch = queue.splice(0, Math.min(4, remainingSlots));
    await Promise.all(batch.map((item) => crawlOne(item)));
  }

  // Update final discovered inlink counts after full graph is built
  for (const p of pages) {
    const set = inlinkMap.get(p.url);
    if (set) {
      p.inlinksCount = set.size;
    }
  }

  // Normalize crawled URLs set to detect sitemap URLs with 0 internal links discovered
  const discoveredInternalSet = new Set<string>(inlinkMap.keys());
  for (const p of pages) discoveredInternalSet.add(p.url);

  const orphanSitemapUrls = sitemapReport.discoveredUrls
    .map((u) => normalizeCrawlUrl(u, canonicalSeed, allowedHost) || u)
    .filter((u) => !discoveredInternalSet.has(u) || (inlinkMap.get(u)?.size || 0) === 0 && u !== canonicalSeed)
    .slice(0, 50);

  const depthDistribution: Record<number, number> = {};
  for (const p of pages) {
    depthDistribution[p.depth] = (depthDistribution[p.depth] || 0) + 1;
  }

  const brokenPages = pages.filter((p) => p.statusCode >= 400 || p.statusCode === 0);
  const okPages = pages.filter((p) => p.statusCode >= 200 && p.statusCode < 300);

  return {
    seedUrl: canonicalSeed,
    origin: seedObj.origin,
    maxPages,
    pagesCrawled: pages.length,
    durationMs: Date.now() - startTime,
    sitemapUrlCount: sitemapReport.urlCount,
    pages,
    brokenPages,
    orphanSitemapUrls,
    duplicateTitles: findDuplicateGroups(okPages, (p) => p.title),
    duplicateDescriptions: findDuplicateGroups(okPages, (p) => p.metaDescription),
    duplicateH1s: findDuplicateGroups(okPages, (p) => p.h1),
    missingTitleUrls: okPages.filter((p) => !p.title).map((p) => p.url),
    missingH1Urls: okPages.filter((p) => !p.h1).map((p) => p.url),
    depthDistribution,
  };
}
