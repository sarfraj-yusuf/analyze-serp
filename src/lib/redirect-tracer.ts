import { validateUrlSafety, safeFetchWithSsrf } from './ssrf-protection';

export interface RedirectHop {
  hopNumber: number;
  url: string;
  statusCode: number;
  statusText: string;
  destinationUrl: string | null;
  responseTimeMs: number;
  server: string;
  isHttps: boolean;
  isPermanent: boolean; // 301 or 308
  isTemporary: boolean; // 302 or 307
}

export interface RedirectChainReportData {
  initialUrl: string;
  finalDestinationUrl: string;
  totalHops: number;
  totalLatencyMs: number;
  overallScore: number; // 0 - 100
  hasInfiniteLoop: boolean;
  hasTemporaryRedirectLeak: boolean;
  isDirectRoute: boolean; // 0 redirects
  statusVerdict: 'EXCELLENT' | 'WARNING' | 'CRITICAL_LOOP' | 'BROKEN_CHAIN';
  hops: RedirectHop[];
  recommendations: string[];
  timestamp: string;
}

/**
 * Normalizes URL string cleanly, preserving explicit http:// or https://
 * and defaulting bare domains to defaultScheme ('http' by default to catch HTTP -> HTTPS redirects).
 */
export function normalizeUrlInput(
  rawUrl: string,
  defaultScheme: 'http' | 'https' = 'http'
): string {
  let url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = `${defaultScheme}://${url.replace(/^\/+/, '')}`;
  }
  return url;
}

/**
 * Traces HTTP redirect chain recursively step-by-step
 */
export async function traceRedirectChain(
  rawUrl: string,
  defaultScheme: 'http' | 'https' = 'http'
): Promise<RedirectChainReportData> {
  const initialUrl = normalizeUrlInput(rawUrl, defaultScheme);
  // Enforce SSRF validation on the initial entry URL
  await validateUrlSafety(initialUrl);

  const hops: RedirectHop[] = [];
  const visitedUrls = new Set<string>();

  let currentUrl = initialUrl;
  let hasInfiniteLoop = false;
  let loopTargetUrl: string | null = null;
  let hasTemporaryRedirectLeak = false;
  let totalLatencyMs = 0;
  const maxHops = 10;

  for (let hopIndex = 1; hopIndex <= maxHops; hopIndex++) {
    if (visitedUrls.has(currentUrl)) {
      hasInfiniteLoop = true;
      loopTargetUrl = currentUrl;
      break;
    }
    visitedUrls.add(currentUrl);

    // Validate current URL safety before issuing outbound network request
    try {
      await validateUrlSafety(currentUrl);
    } catch (ssrfErr: any) {
      hops.push({
        hopNumber: hopIndex,
        url: currentUrl,
        statusCode: 0,
        statusText: `Blocked: ${ssrfErr.message || 'SSRF / Private IP Prohibited'}`,
        destinationUrl: null,
        responseTimeMs: 0,
        server: 'Security Firewall',
        isHttps: currentUrl.startsWith('https://'),
        isPermanent: false,
        isTemporary: false,
      });
      break;
    }

    const startTime = Date.now();
    let response: Response;

    try {
      response = await safeFetchWithSsrf(currentUrl, {
        method: 'GET',
        followRedirects: false, // Step hop-by-hop with manual redirect inspection
        signal: AbortSignal.timeout(5000), // Enforce 5-second per-hop timeout safeguard
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
    } catch (err: any) {
      // Record failed connection hop or SSRF block
      const duration = Date.now() - startTime;
      totalLatencyMs += duration;

      const isSsrfBlock = err.message && (err.message.startsWith('Blocked') || err.message.includes('SSRF'));

      hops.push({
        hopNumber: hopIndex,
        url: currentUrl,
        statusCode: 0,
        statusText: isSsrfBlock ? err.message : 'Connection Failed / DNS Error',
        destinationUrl: null,
        responseTimeMs: duration,
        server: isSsrfBlock ? 'Security Firewall' : 'Unknown',
        isHttps: currentUrl.startsWith('https://'),
        isPermanent: false,
        isTemporary: false,
      });
      break;
    }

    const duration = Date.now() - startTime;
    totalLatencyMs += duration;

    const statusCode = response.status;
    const statusText = response.statusText || `HTTP ${statusCode}`;
    const locationHeader = response.headers.get('location');
    const serverHeader = response.headers.get('server') || 'Web Server';
    // Cancel response body immediately so sockets do not leak during hop-by-hop GET probes
    response.body?.cancel().catch(() => {});

    let resolvedDestination: string | null = null;
    if (locationHeader) {
      try {
        resolvedDestination = new URL(locationHeader, currentUrl).href;
      } catch (e) {
        resolvedDestination = locationHeader;
      }
    }

    const isPermanent = statusCode === 301 || statusCode === 308;
    const isTemporary = statusCode === 302 || statusCode === 307;

    if (isTemporary) {
      hasTemporaryRedirectLeak = true;
    }

    hops.push({
      hopNumber: hopIndex,
      url: currentUrl,
      statusCode,
      statusText,
      destinationUrl: resolvedDestination,
      responseTimeMs: duration,
      server: serverHeader,
      isHttps: currentUrl.startsWith('https://'),
      isPermanent,
      isTemporary,
    });

    // Check if HTTP status is a true redirect response (301, 302, 303, 307, 308)
    const isRedirectStatus = statusCode === 301 || statusCode === 302 || statusCode === 303 || statusCode === 307 || statusCode === 308;
    if (isRedirectStatus && resolvedDestination) {
      // Validate destination URL before setting it as the next hop
      try {
        await validateUrlSafety(resolvedDestination);
        currentUrl = resolvedDestination;
      } catch (hopSsrfErr: any) {
        const msg = hopSsrfErr?.message || 'SSRF Prohibited';
        hops.push({
          hopNumber: hopIndex + 1,
          url: resolvedDestination,
          statusCode: 0,
          statusText: msg.toLowerCase().includes('blocked') || msg.toLowerCase().includes('private')
            ? `Blocked: Redirected to restricted target (${msg})`
            : `Invalid Redirect Location (${msg})`,
          destinationUrl: null,
          responseTimeMs: 0,
          server: 'Security Firewall',
          isHttps: resolvedDestination.startsWith('https://'),
          isPermanent: false,
          isTemporary: false,
        });
        break;
      }
    } else {
      // Reached final destination (200, 304, 404, 500, etc.)
      break;
    }
  }

  const finalDestinationUrl = currentUrl;
  const lastHop = hops[hops.length - 1];
  const validRedirectCount = hops.filter((h) => h.statusCode >= 300 && h.statusCode < 400).length;
  const totalHops = validRedirectCount;
  const isDirectRoute = hops.length === 1 && lastHop.statusCode >= 200 && lastHop.statusCode < 300;
  const resolvesOverInsecureHttp =
    Boolean(lastHop && lastHop.statusCode >= 200 && lastHop.statusCode < 300) &&
    !finalDestinationUrl.toLowerCase().startsWith('https://');

  // Determine overall status verdict and health score
  let statusVerdict: 'EXCELLENT' | 'WARNING' | 'CRITICAL_LOOP' | 'BROKEN_CHAIN' = 'EXCELLENT';
  let overallScore = 100;

  if (hasInfiniteLoop) {
    statusVerdict = 'CRITICAL_LOOP';
    overallScore = 10;
  } else if (!lastHop || lastHop.statusCode >= 400 || lastHop.statusCode === 0) {
    statusVerdict = 'BROKEN_CHAIN';
    overallScore = 25;
  } else if (totalHops > 2 || hasTemporaryRedirectLeak) {
    statusVerdict = 'WARNING';
    overallScore = Math.max(40, 100 - totalHops * 20 - (hasTemporaryRedirectLeak ? 15 : 0));
  } else if (resolvesOverInsecureHttp) {
    statusVerdict = 'WARNING';
    overallScore = 70;
  } else if (totalHops > 0) {
    overallScore = 90 - totalHops * 10;
  }

  // Generate actionable SEO recommendations
  const recommendations: string[] = [];
  const finalOkLatency = lastHop && lastHop.statusCode >= 200 && lastHop.statusCode < 300 ? lastHop.responseTimeMs : 0;
  const redirectOverheadMs = Math.max(0, totalLatencyMs - finalOkLatency);

  if (hasInfiniteLoop) {
    recommendations.push(
      `CRITICAL: Infinite Redirect Loop detected${loopTargetUrl ? ` back to "${loopTargetUrl}"` : ''}! Fix your .htaccess, Nginx rewrite rules, or Cloudflare Page Rules immediately.`
    );
  }

  if (lastHop && lastHop.statusCode === 0) {
    recommendations.push(
      `CRITICAL: Connection failed or was blocked before completing the trace (${lastHop.statusText}). Verify DNS resolution and public reachability.`
    );
  } else if (lastHop && lastHop.statusCode >= 400) {
    recommendations.push(
      `CRITICAL: Final destination URL returned HTTP ${lastHop.statusCode}. Update the redirect target to an active 200 OK page.`
    );
  }

  if (resolvesOverInsecureHttp) {
    recommendations.push(
      'CRITICAL SEO WARNING: Page resolved over unencrypted HTTP without redirecting to HTTPS. Add a 301 Permanent Redirect from http:// to https:// to protect rankings and user trust.'
    );
  }

  if (totalHops > 1) {
    recommendations.push(
      `Multi-Hop Chain Warning (${totalHops} redirects): Update Hop 1 directly to "${finalDestinationUrl}" to save ~${redirectOverheadMs}ms of redirect overhead and preserve crawl budget.`
    );
  }

  if (hasTemporaryRedirectLeak) {
    recommendations.push(
      '302/307 Temporary Redirect Detected: Replace 302 redirects with 301 Permanent Redirects to pass 100% Google PageRank / Link Equity.'
    );
  }

  if (!hops[0].isHttps && finalDestinationUrl.startsWith('https://')) {
    recommendations.push(
      'HTTP to HTTPS Migration: Ensure HTTP requests redirect directly to HTTPS in 1 single 301 hop.'
    );
  }

  if (recommendations.length === 0) {
    recommendations.push(
      'Perfect Redirect Architecture! Your page resolves quickly with zero unnecessary redirect hops.'
    );
  }

  return {
    initialUrl,
    finalDestinationUrl,
    totalHops,
    totalLatencyMs,
    overallScore,
    hasInfiniteLoop,
    hasTemporaryRedirectLeak,
    isDirectRoute,
    statusVerdict,
    hops,
    recommendations,
    timestamp: new Date().toISOString(),
  };
}
