import { NextRequest, NextResponse } from 'next/server';
import { checkLinksBatch } from '@/lib/broken-link-checker';
import { diagnosticRateLimiter } from '@/lib/rate-limiter';
import { verifySameOrigin } from '@/lib/csrf';

export async function POST(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) {
      return NextResponse.json({ error: 'Cross-origin request rejected.' }, { status: 403 });
    }

    const clientIp = diagnosticRateLimiter.getClientIp(req);
    const rateLimit = await diagnosticRateLimiter.checkDistributed(clientIp, '/api/link-check', 2);
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait before running another link status scan.' },
        { status: 429 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const { urls } = body as { urls?: unknown };
    if (!Array.isArray(urls) || urls.length === 0) {
      return NextResponse.json({ error: 'Provide at least 1 URL in "urls" array.' }, { status: 400 });
    }

    const cleanUrls = urls
      .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))
      .slice(0, 35);

    if (cleanUrls.length === 0) {
      return NextResponse.json({ error: 'No valid HTTP/HTTPS URLs provided.' }, { status: 400 });
    }

    const report = await checkLinksBatch(cleanUrls, { concurrency: 6, maxLinks: 35, timeoutMs: 4000 });
    return NextResponse.json({
      success: true,
      report,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Failed to verify HTTP link statuses.' },
      { status: 500 }
    );
  }
}
