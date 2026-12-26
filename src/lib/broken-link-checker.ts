import { validateUrlSafety, safeFetchWithSsrf } from './ssrf-protection';

export interface LinkCheckResult {
  url: string;
  statusCode: number;
  ok: boolean;
  isBroken: boolean;
  isRedirect: boolean;
  finalUrl: string | null;
  latencyMs: number;
  error?: string;
}

export interface BrokenLinkBatchReport {
  checkedCount: number;
  healthyCount: number;
  redirectCount: number;
  brokenCount: number;
  results: LinkCheckResult[];
}

/**
 * Checks a single HTTP/HTTPS URL with HEAD first, falling back to lightweight GET when
 * the origin rejects HEAD (405/403/501), always canceling bodies and enforcing SSRF checks.
 */
export async function probeSingleLinkStatus(rawUrl: string, timeoutMs: number = 4500): Promise<LinkCheckResult> {
  const start = Date.now();
  const trimmed = (rawUrl || '').trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    return {
      url: trimmed,
      statusCode: 0,
      ok: false,
      isBroken: true,
      isRedirect: false,
      finalUrl: null,
      latencyMs: 0,
      error: 'Unsupported scheme',
    };
  }

  try {
    await validateUrlSafety(trimmed);

    const requestHeaders = {
      'User-Agent': 'Mozilla/5.0 (compatible; AnalyzeSERPLinkCheck/1.0)',
      Accept: '*/*',
    };

    let res = await safeFetchWithSsrf(trimmed, {
      method: 'HEAD',
      signal: AbortSignal.timeout(timeoutMs),
      headers: requestHeaders,
      followRedirects: false,
    });
    res.body?.cancel().catch(() => {});

    // Many servers/CDNs block HEAD with 403/405/501; verify with GET before flagging broken
    if (res.status === 405 || res.status === 403 || res.status === 501) {
      res = await safeFetchWithSsrf(trimmed, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
        headers: requestHeaders,
        followRedirects: false,
      });
      res.body?.cancel().catch(() => {});
    }

    const status = res.status;
    const isRedirect = status >= 300 && status < 400;
    const location = res.headers.get('location');
    let finalUrl: string | null = null;
    if (location) {
      try {
        finalUrl = new URL(location, trimmed).href;
      } catch {
        finalUrl = location;
      }
    }

    // 429/999 anti-bot status codes are rate-limited rather than definitively 404 dead links
    const isRateLimited = status === 429 || status === 999;
    const ok = (status >= 200 && status < 400) || isRateLimited;
    const isBroken = status >= 400 && !isRateLimited;

    return {
      url: trimmed,
      statusCode: status,
      ok,
      isBroken,
      isRedirect,
      finalUrl,
      latencyMs: Date.now() - start,
    };
  } catch (err: any) {
    return {
      url: trimmed,
      statusCode: 0,
      ok: false,
      isBroken: true,
      isRedirect: false,
      finalUrl: null,
      latencyMs: Date.now() - start,
      error: err?.name === 'TimeoutError' || err?.name === 'AbortError'
        ? 'Request timed out'
        : err?.message || 'Connection failed',
    };
  }
}

/**
 * Verifies up to `maxLinks` unique URLs concurrently with bounded concurrency pool.
 */
export async function checkLinksBatch(
  rawUrls: string[],
  options?: { concurrency?: number; maxLinks?: number; timeoutMs?: number }
): Promise<BrokenLinkBatchReport> {
  const concurrency = Math.max(1, Math.min(8, options?.concurrency ?? 6));
  const maxLinks = Math.max(1, Math.min(50, options?.maxLinks ?? 35));
  const timeoutMs = options?.timeoutMs ?? 4500;

  const uniqueUrls = Array.from(
    new Set(
      (rawUrls || [])
        .map((u) => (typeof u === 'string' ? u.trim() : ''))
        .filter((u) => /^https?:\/\//i.test(u))
    )
  ).slice(0, maxLinks);

  const results: LinkCheckResult[] = new Array(uniqueUrls.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= uniqueUrls.length) break;
      results[idx] = await probeSingleLinkStatus(uniqueUrls[idx], timeoutMs);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, Math.max(1, uniqueUrls.length)) }, () => worker())
  );

  const brokenCount = results.filter((r) => r.isBroken).length;
  const redirectCount = results.filter((r) => r.isRedirect).length;
  const healthyCount = results.filter((r) => r.ok && !r.isRedirect).length;

  return {
    checkedCount: results.length,
    healthyCount,
    redirectCount,
    brokenCount,
    results,
  };
}
