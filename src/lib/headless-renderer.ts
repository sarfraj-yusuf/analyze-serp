import { validateUrlSafety } from './ssrf-protection';

/**
 * Optional Tier-2 Remote Headless Chromium Adapter (Gap 2).
 * Keeps Node/serverless bundles lightweight while enabling full JS hydration audits
 * when RENDERING_BROWSER_ENDPOINT or BROWSERLESS_TOKEN is configured.
 */
export function isHeadlessRendererConfigured(): boolean {
  return Boolean(
    process.env.RENDERING_BROWSER_ENDPOINT?.trim() ||
    process.env.BROWSERLESS_TOKEN?.trim()
  );
}

export async function renderWithRemoteHeadless(targetUrl: string): Promise<string | null> {
  const customEndpoint = process.env.RENDERING_BROWSER_ENDPOINT?.trim();
  const browserlessToken = process.env.BROWSERLESS_TOKEN?.trim();

  if (!customEndpoint && !browserlessToken) {
    return null;
  }

  try {
    await validateUrlSafety(targetUrl);

    const endpoint = customEndpoint
      ? customEndpoint
      : `https://production-sfo.browserless.io/content?token=${encodeURIComponent(browserlessToken!)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/html, application/json',
      },
      body: JSON.stringify({
        url: targetUrl,
        waitForTimeout: 1500,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      res.body?.cancel().catch(() => {});
      return null;
    }

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const json = await res.json().catch(() => null);
      return typeof json?.html === 'string' ? json.html : null;
    }

    const html = await res.text();
    return html && html.length > 200 ? html.slice(0, 5 * 1024 * 1024) : null;
  } catch {
    return null;
  }
}
