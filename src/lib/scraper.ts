import * as cheerio from 'cheerio';
import {
  MetaData,
  HeadingItem,
  ImageAudit,
  ImageItem,
  LinkAudit,
  LinkItem,
  SpaDiagnostic,
  ContentFormatSignals,
} from '@/types/seo';
import { enhanceLinkAudit } from './link-inspector';
import { validateUrlSafety, safeFetchWithSsrf } from './ssrf-protection';
import { performSpaFallbackExtraction } from './spa-extractor';
import { isHeadlessRendererConfigured, renderWithRemoteHeadless } from './headless-renderer';

export interface ScrapedResponseHeaders {
  statusCode: number;
  xRobotsTag: string | null;
  contentEncoding: string | null;
  hasHsts: boolean;
}

export interface ScrapedRawDOM {
  url: string;
  finalUrl: string;
  html: string;
  fetchTimeMs: number;
  ttfbMs: number;
  responseHeaders?: ScrapedResponseHeaders;
  meta: MetaData;
  headings: HeadingItem[];
  imageAudit: ImageAudit;
  linkAudit: LinkAudit;
  cleanBodyText: string;
  cheerioDom: cheerio.CheerioAPI;
  contentFormat?: ContentFormatSignals;
  spaDiagnostic?: SpaDiagnostic;
}

/**
 * Recursively collects @type names from parsed JSON-LD nodes (including @graph).
 */
function collectJsonLdTypes(node: any, out: Set<string>): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) collectJsonLdTypes(item, out);
    return;
  }
  const rawType = node['@type'];
  if (typeof rawType === 'string' && rawType.trim()) {
    out.add(rawType.trim());
  } else if (Array.isArray(rawType)) {
    for (const t of rawType) {
      if (typeof t === 'string' && t.trim()) out.add(t.trim());
    }
  }
  if (Array.isArray(node['@graph'])) {
    collectJsonLdTypes(node['@graph'], out);
  }
}

function extractJsonLdDetails($: cheerio.CheerioAPI): {
  schemaTypes: string[];
  hasAuthorInJsonLd: boolean;
  freshnessFromJsonLd: string | null;
} {
  const types = new Set<string>();
  let hasAuthorInJsonLd = false;
  let freshnessFromJsonLd: string | null = null;

  const inspectMeta = (node: any) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(inspectMeta);
      return;
    }
    if (node.author) hasAuthorInJsonLd = true;
    const rawDate = node.dateModified || node.datePublished;
    if (!freshnessFromJsonLd && typeof rawDate === 'string' && rawDate.trim().length >= 8) {
      freshnessFromJsonLd = rawDate.trim().slice(0, 10);
    }
    if (Array.isArray(node['@graph'])) inspectMeta(node['@graph']);
  };

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).html()?.trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      collectJsonLdTypes(parsed, types);
      inspectMeta(parsed);
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  return {
    schemaTypes: Array.from(types).slice(0, 15),
    hasAuthorInJsonLd,
    freshnessFromJsonLd,
  };
}

function extractContentFormatSignals(
  $: cheerio.CheerioAPI,
  hasAuthorInJsonLd: boolean,
  freshnessFromJsonLd: string | null
): ContentFormatSignals {
  const contentScope = $('article').length > 0 ? $('article') : $('main').length > 0 ? $('main') : $('body');

  const tableCount = contentScope
    .find('table')
    .filter((_, el) => $(el).find('tr').length >= 2)
    .length;

  const listCount = contentScope
    .find('ul, ol')
    .filter((_, el) => $(el).children('li').length >= 3)
    .length;

  const anchorJumpCount = contentScope.find('a[href^="#"]').filter((_, el) => {
    const href = $(el).attr('href') || '';
    return href.length > 1 && href !== '#top';
  }).length;
  const hasTocContainer =
    $('[id*="toc" i], [class*="toc" i], [class*="table-of-contents" i], [aria-label*="table of contents" i]').length > 0;
  const tocDetected = hasTocContainer || anchorJumpCount >= 3;

  const videoEmbedCount = $(
    'iframe[src*="youtube.com"], iframe[src*="youtu.be"], iframe[src*="vimeo.com"], video'
  ).length;

  const hasAuthorDom =
    $('meta[name="author"]').length > 0 ||
    $('a[rel="author"]').length > 0 ||
    $('[itemprop="author"], [class*="author-name" i], [class*="byline" i]').length > 0;

  const metaDate =
    $('meta[property="article:modified_time"]').attr('content')?.trim() ||
    $('meta[property="article:published_time"]').attr('content')?.trim() ||
    $('meta[name="last-modified"]').attr('content')?.trim() ||
    $('time[datetime]').first().attr('datetime')?.trim() ||
    null;

  const freshnessDate = freshnessFromJsonLd || (metaDate ? metaDate.slice(0, 10) : null);

  return {
    tableCount,
    listCount,
    tocDetected,
    videoEmbedCount,
    hasAuthorSignal: hasAuthorInJsonLd || hasAuthorDom,
    freshnessDate,
  };
}

/**
 * Normalizes URL string to include standard protocol
 */
export function normalizeUrl(inputUrl: string): string {
  let url = inputUrl.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  return url;
}

export interface BrowserProfile {
  name: string;
  headers: Record<string, string>;
}

export const DESKTOP_BROWSER_PROFILES: BrowserProfile[] = [
  // 1. Chrome on Windows 11 / 10
  {
    name: 'Chrome Windows',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
      'Sec-Ch-Ua-Mobile': '?0',
      'Sec-Ch-Ua-Platform': '"Windows"',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
    },
  },
  // 2. Chrome on macOS (Apple Silicon / Intel)
  {
    name: 'Chrome macOS',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Ch-Ua': '"Chromium";v="124", "Google Chrome";v="124", "Not-A.Brand";v="99"',
      'Sec-Ch-Ua-Mobile': '?0',
      'Sec-Ch-Ua-Platform': '"macOS"',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
    },
  },
  // 3. Microsoft Edge on Windows
  {
    name: 'Edge Windows',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Ch-Ua': '"Chromium";v="124", "Microsoft Edge";v="124", "Not-A.Brand";v="99"',
      'Sec-Ch-Ua-Mobile': '?0',
      'Sec-Ch-Ua-Platform': '"Windows"',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
    },
  },
  // 4. Apple Safari on macOS (Sonoma)
  {
    name: 'Safari macOS',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 Safari/605.1.15',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Upgrade-Insecure-Requests': '1',
    },
  },
  // 5. Mozilla Firefox on Windows
  {
    name: 'Firefox Windows',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'Upgrade-Insecure-Requests': '1',
    },
  },
];

/**
 * Returns an authentic desktop browser header profile with explicit Host header.
 * Uses per-request random selection to avoid cache poisoning in multi-tenant environments.
 *
 * @param targetUrl - The target URL to extract Host header from
 * @param targetIndex - Optional explicit profile index for testing
 */
export function getRotatingBrowserHeaders(targetUrl: string, targetIndex?: number): Record<string, string> {
  const index =
    typeof targetIndex === 'number'
      ? Math.abs(targetIndex) % DESKTOP_BROWSER_PROFILES.length
      : Math.floor(Math.random() * DESKTOP_BROWSER_PROFILES.length);

  const headers = { ...DESKTOP_BROWSER_PROFILES[index].headers };

  // Explicitly set Host header to prevent cache poisoning
  // This ensures upstream CDNs/proxies cache correctly per hostname
  try {
    const url = new URL(targetUrl);
    headers.Host = url.host;
  } catch {
    // If URL parsing fails, don't set Host header (will use default)
  }

  return headers;
}

function formatNetworkError(err: any, url: string): Error {
  const code = String(err.code || err.cause?.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();

  if (err.name === 'AbortError' || msg.includes('timeout') || msg.includes('aborted')) {
    return new Error(`Connection Timeout: Target website at ${url} took longer than 8 seconds to respond.`);
  }
  if (code === 'ENOTFOUND' || msg.includes('getaddrinfo') || msg.includes('enotfound')) {
    return new Error(`Domain Not Found: Could not resolve DNS for ${url}. The domain may be offline, misspelled, or expired.`);
  }
  if (code === 'ECONNREFUSED' || msg.includes('econnrefused')) {
    return new Error(`Server Unreachable: The target web server at ${url} refused the connection.`);
  }
  if (code === 'ECONNRESET' || msg.includes('econnreset')) {
    return new Error(`Connection Reset: The target server abruptly closed the connection for ${url}.`);
  }
  if (code.includes('CERT') || msg.includes('ssl') || msg.includes('tls') || msg.includes('certificate')) {
    return new Error(`SSL/TLS Error: Failed to establish a secure HTTPS connection to ${url}.`);
  }
  return new Error(err.message || `Failed to fetch webpage at ${url}`);
}

/**
 * Reads a response body text with a hard byte accumulation limit (default 5MB).
 * Prevents chunked transfer zip-bombs or memory exhaustion attacks.
 */
async function readBodyWithLimit(
  response: Response,
  maxBytes: number = 5 * 1024 * 1024
): Promise<string> {
  if (!response.body) {
    return await response.text();
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  const decoder = new TextDecoder('utf-8');

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.length;
        if (totalBytes > maxBytes) {
          try {
            await reader.cancel();
          } catch { }
          throw new Error(
            `Payload Too Large: Webpage stream size exceeded the ${(maxBytes / 1024 / 1024).toFixed(0)}MB crawl limit.`
          );
        }
        chunks.push(value);
      }
    }
  } finally {
    try {
      reader.releaseLock();
    } catch { }
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  return decoder.decode(merged);
}

/**
 * High-performance, non-AI server-side web scraper using Cheerio
 */
export async function scrapePage(targetUrl: string, profileIndex?: number): Promise<ScrapedRawDOM> {
  const formattedUrl = normalizeUrl(targetUrl);

  // Validate URL safety against SSRF before initiating fetch
  await validateUrlSafety(formattedUrl);

  const startTime = Date.now();
  const browserHeaders = getRotatingBrowserHeaders(formattedUrl, profileIndex);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000); // Strict 8-second independent per-URL timeout

  const ttfbStart = Date.now();
  let response: Response;
  let html: string;
  let finalUrl: string;
  let ttfbMs: number;
  let responseHeaders: ScrapedResponseHeaders;

  try {
    try {
      response = await safeFetchWithSsrf(formattedUrl, {
        signal: controller.signal,
        headers: browserHeaders,
        maxRedirects: 5,
      });
    } catch (fetchErr: any) {
      // If the 8-second timer aborted the request, do NOT retry; fail immediately
      if (fetchErr.name === 'AbortError' || controller.signal.aborted) {
        throw new Error(`Connection Timeout: Target website at ${formattedUrl} took longer than 8 seconds to respond.`);
      }

      // If https connection failed (e.g. SSL/TLS handshake error) and user entered bare domain without protocol, try http fallback
      if (formattedUrl.startsWith('https://') && !/^https:\/\//i.test(targetUrl.trim())) {
        const fallbackUrl = `http://${targetUrl.trim().replace(/^https?:\/\//i, '')}`;
        const fallbackHeaders = getRotatingBrowserHeaders(fallbackUrl, profileIndex);
        try {
          response = await safeFetchWithSsrf(fallbackUrl, {
            signal: controller.signal,
            headers: fallbackHeaders,
            maxRedirects: 5,
          });
        } catch (fallbackErr: any) {
          throw formatNetworkError(fallbackErr, formattedUrl);
        }
      } else {
        throw formatNetworkError(fetchErr, formattedUrl);
      }
    }

    ttfbMs = Date.now() - ttfbStart;

    if (!response.ok) {
      const serverHeader = response.headers.get('server') || '';
      const cfRay = response.headers.get('cf-ray');
      if (response.status === 403 || response.status === 503) {
        if (cfRay || serverHeader.toLowerCase().includes('cloudflare')) {
          throw new Error(
            `Cloudflare Bot Protection: The website at ${formattedUrl} requires an interactive browser challenge (HTTP ${response.status}). Automated crawling was declined by their security policy.`
          );
        }
        throw new Error(
          `Access Denied (HTTP ${response.status}): The website at ${formattedUrl} blocked automated crawling requests.`
        );
      }
      if (response.status === 404) {
        throw new Error(`Page Not Found (HTTP 404): The webpage at ${formattedUrl} does not exist or has been removed.`);
      }
      throw new Error(`HTTP Error ${response.status}: ${response.statusText} while fetching ${formattedUrl}`);
    }

    // Validate Content-Type
    const contentType = response.headers.get('content-type') || '';
    if (contentType && !contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      throw new Error(
        `Unsupported Content-Type: Target URL returned "${contentType}". AnalyzeSERP only audits HTML webpages.`
      );
    }

    // Content Length Guard (Max 5MB)
    const contentLength = Number(response.headers.get('content-length'));
    if (contentLength && contentLength > 5 * 1024 * 1024) {
      throw new Error(
        `Payload Too Large: Webpage size (${(contentLength / 1024 / 1024).toFixed(1)}MB) exceeds the 5MB crawl limit.`
      );
    }

    responseHeaders = {
      statusCode: response.status,
      xRobotsTag: response.headers.get('x-robots-tag')?.trim() || null,
      contentEncoding: response.headers.get('content-encoding')?.trim() || null,
      hasHsts: Boolean(response.headers.get('strict-transport-security')),
    };

    finalUrl = response.url || formattedUrl;

    // Body download stream is protected by 8-second global timeout and strict 5MB chunked stream limit
    html = await readBodyWithLimit(response, 5 * 1024 * 1024);
  } finally {
    clearTimeout(timeoutId);
  }

  const effectiveBaseUrl = finalUrl || formattedUrl;
  const fetchTimeMs = Date.now() - startTime;
  let $ = cheerio.load(html);

  // Clean junk meta tags from DOM inspection
  $('meta[name="next-size-adjust"]').remove();

  // 1. Meta Data Extraction
  const title = $('title').first().text().trim() || $('meta[property="og:title"]').attr('content')?.trim() || '';
  const titleLength = title.length;
  // Estimate pixel width: average 9.6px per char in Arial 18px
  const titlePixelEstimate = Math.round(titleLength * 9.6);
  const titleTruncated = titlePixelEstimate > 580 || titleLength > 60;

  const description =
    $('meta[name="description"]').attr('content')?.trim() ||
    $('meta[property="og:description"]').attr('content')?.trim() ||
    '';
  const descriptionLength = description.length;
  const descriptionTruncated = descriptionLength > 160;

  const canonicalUrl = resolveAssetUrl($('link[rel="canonical"]').attr('href'), effectiveBaseUrl);
  const robotsDirective = $('meta[name="robots"]').attr('content')?.trim() || null;
  const ogTitle = $('meta[property="og:title"]').attr('content')?.trim() || null;
  const ogDescription = $('meta[property="og:description"]').attr('content')?.trim() || null;
  const ogImage = resolveAssetUrl($('meta[property="og:image"]').attr('content'), effectiveBaseUrl);
  const hasJsonLdSchema = $('script[type="application/ld+json"]').length > 0;
  const jsonLdDetails = extractJsonLdDetails($);
  const contentFormat = extractContentFormatSignals(
    $,
    jsonLdDetails.hasAuthorInJsonLd,
    jsonLdDetails.freshnessFromJsonLd
  );

  const meta: MetaData = {
    title,
    titleLength,
    titlePixelEstimate,
    titleTruncated,
    description,
    descriptionLength,
    descriptionTruncated,
    canonicalUrl,
    robotsDirective,
    ogTitle,
    ogDescription,
    ogImage,
    hasJsonLdSchema,
    schemaTypes: jsonLdDetails.schemaTypes,
  };

  // 2. Heading Tree Extraction (H1 - H6)
  const headings: HeadingItem[] = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const tagName = el.tagName.toLowerCase() as HeadingItem['level'];
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text) {
      const levelNum = parseInt(tagName.replace('h', ''), 10);
      headings.push({
        level: tagName,
        text,
        depth: levelNum,
      });
    }
  });

  // 3. Image Audit Extraction (resolves relative & lazy-loaded image URLs cleanly)
  const imageAudit: ImageAudit = extractImageAudit($, effectiveBaseUrl);

  // 4. Raw Link Extraction
  const rawLinks: {
    href: string;
    text: string;
    isExternal: boolean;
    isNofollow: boolean;
    isSponsored?: boolean;
    isUgc?: boolean;
    rel?: string;
  }[] = [];
  const baseUrlObj = new URL(effectiveBaseUrl);

  $('a[href]').each((_, el) => {
    const href = $(el).attr('href')?.trim() || '';
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    const relRaw = ($(el).attr('rel') || '').toLowerCase().trim();
    const relTokens = relRaw.split(/\s+/).filter(Boolean);
    const isNofollow = relTokens.includes('nofollow');
    const isSponsored = relTokens.includes('sponsored');
    const isUgc = relTokens.includes('ugc');

    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) return;

    let isExternal = false;
    let resolvedHref = href;
    try {
      const resolvedUrl = new URL(href, effectiveBaseUrl);
      resolvedHref = resolvedUrl.href;
      isExternal = resolvedUrl.hostname.toLowerCase() !== baseUrlObj.hostname.toLowerCase();
    } catch {
      // If URL resolution fails entirely, keep the raw href
      isExternal = false;
    }

    rawLinks.push({
      href: resolvedHref,
      text,
      isExternal,
      isNofollow,
      isSponsored,
      isUgc,
      rel: relRaw || undefined,
    });
  });

  // Enhanced Link Audit with Anchor Classification & Affiliate Network Detection
  const linkAudit: LinkAudit = enhanceLinkAudit(rawLinks, effectiveBaseUrl);

  // 5. DOM Sanitization & Clean Body Text Isolation
  const cleanDom = cheerio.load(html);
  cleanDom(
    'script, style, nav, footer, header, iframe, aside, noscript, svg, form, meta[name="next-size-adjust"], [aria-hidden="true"], [data-nosnippet], [role="complementary"], .sidebar, #sidebar, .comments, #comments, .comment-list, .related-posts, .cookie-banner, #cookie-banner'
  ).remove();

  let primaryContainer = cleanDom('article');
  if (primaryContainer.length === 0) primaryContainer = cleanDom('main');
  if (primaryContainer.length === 0) primaryContainer = cleanDom('body');

  // Inject space markers before block-level elements so Cheerio's .text()
  // doesn't merge words across tag boundaries (e.g., "<h1>Heading</h1><p>Text</p>" → "Heading Text")
  const blockSelectors = 'p, div, h1, h2, h3, h4, h5, h6, li, tr, td, th, blockquote, section, article, main, dt, dd, figcaption, pre, br, hr';
  primaryContainer.find(blockSelectors).each((_, el) => {
    cleanDom(el).before(' ');
  });

  const initialBodyText = primaryContainer.text().replace(/\s+/g, ' ').trim();

  // 6. SPA & Client-Rendered Fallback Cascades (Optional Remote Headless -> Next.js __NEXT_DATA__ -> JSON-LD -> Meta)
  let fallbackResult = performSpaFallbackExtraction(html, $, initialBodyText, headings, meta);
  let cleanBodyText = fallbackResult.cleanBodyText;
  let finalHeadings = fallbackResult.headings;
  let spaDiagnostic = fallbackResult.spaDiagnostic;

  if (spaDiagnostic?.isClientRenderedSpa && isHeadlessRendererConfigured()) {
    const renderedHtml = await renderWithRemoteHeadless(effectiveBaseUrl);
    if (renderedHtml) {
      const $rendered = cheerio.load(renderedHtml);
      const renderedClean = cheerio.load(renderedHtml);
      renderedClean('script, style, nav, footer, header, iframe, aside, noscript, svg, form').remove();
      const renderedBody = (renderedClean('main').text() || renderedClean('body').text() || '').replace(/\s+/g, ' ').trim();
      if (renderedBody.length > cleanBodyText.length) {
        const renderedHeadings: HeadingItem[] = [];
        $rendered('h1, h2, h3, h4, h5, h6').each((_, el) => {
          const tag = el.tagName.toLowerCase() as HeadingItem['level'];
          const text = $rendered(el).text().replace(/\s+/g, ' ').trim();
          if (text) renderedHeadings.push({ level: tag, text, depth: parseInt(tag.replace('h', ''), 10) });
        });
        html = renderedHtml;
        $ = $rendered;
        cleanBodyText = renderedBody;
        if (renderedHeadings.length > finalHeadings.length) {
          finalHeadings = renderedHeadings;
        }
        spaDiagnostic = {
          isClientRenderedSpa: true,
          frameworkDetected: spaDiagnostic.frameworkDetected,
          extractionMethod: 'DOM',
        };
      }
    }
  }

  return {
    url: formattedUrl,
    finalUrl,
    html,
    fetchTimeMs,
    ttfbMs,
    responseHeaders,
    meta,
    headings: finalHeadings,
    imageAudit,
    linkAudit,
    cleanBodyText,
    cheerioDom: $,
    contentFormat,
    spaDiagnostic,
  };
}

export const scrapeURL = scrapePage;

/**
 * Resolves relative, protocol-relative, or root-relative asset/meta URLs against baseUrl.
 * Preserves data: URLs and returns null for empty or non-URL strings.
 */
export function resolveAssetUrl(raw: string | undefined | null, baseUrl: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^data:/i.test(trimmed)) return trimmed;
  if (/^(javascript|mailto|tel):/i.test(trimmed)) return null;

  try {
    return new URL(trimmed, baseUrl).href;
  } catch {
    return trimmed;
  }
}

function firstSrcsetUrl(srcset: string | undefined | null): string {
  if (!srcset) return '';
  const firstEntry = srcset.split(',')[0]?.trim() || '';
  return firstEntry.split(/\s+/)[0] || '';
}

/**
 * Extracts resolved image assets from a Cheerio DOM without miscounting empty/placeholder tags.
 */
export function extractImageAudit($: cheerio.CheerioAPI, baseUrl: string): ImageAudit {
  const imageList: ImageItem[] = [];
  let missingAltCount = 0;
  let webpOrSvgCount = 0;

  $('img').each((_, el) => {
    const rawPrimary = $(el).attr('src')?.trim() || '';
    const rawLazy =
      $(el).attr('data-src')?.trim() ||
      $(el).attr('data-lazy-src')?.trim() ||
      $(el).attr('data-original')?.trim() ||
      firstSrcsetUrl($(el).attr('data-srcset')) ||
      firstSrcsetUrl($(el).attr('srcset')) ||
      '';

    // Prefer real lazy URL when src is an inline 1x1 spacer data URI
    const isSpacerPlaceholder = /^data:image\/gif;base64,R0lGOD/i.test(rawPrimary);
    const selectedRaw = isSpacerPlaceholder && rawLazy ? rawLazy : rawPrimary || rawLazy;

    const resolvedSrc = resolveAssetUrl(selectedRaw, baseUrl);
    if (!resolvedSrc || /^data:image\/gif;base64,R0lGOD/i.test(resolvedSrc)) {
      return;
    }

    const alt = $(el).attr('alt')?.trim() || '';
    const hasAlt = alt.length > 0;
    const isWebpOrSvg =
      /\.webp(?:[?#].*)?$/i.test(resolvedSrc) ||
      /\.svg(?:[?#].*)?$/i.test(resolvedSrc) ||
      /^data:image\/svg/i.test(resolvedSrc);

    if (!hasAlt) missingAltCount++;
    if (isWebpOrSvg) webpOrSvgCount++;

    imageList.push({
      src: resolvedSrc,
      alt,
      hasAlt,
      isWebpOrSvg,
    });
  });

  return {
    totalImages: imageList.length,
    missingAltCount,
    webpOrSvgCount,
    imageList,
  };
}
