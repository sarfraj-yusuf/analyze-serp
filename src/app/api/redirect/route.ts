import { NextRequest, NextResponse } from 'next/server';
import { traceRedirectChain, normalizeUrlInput } from '@/lib/redirect-tracer';
import { diagnosticRateLimiter } from '@/lib/rate-limiter';
import { validateUrlSafety } from '@/lib/ssrf-protection';

export async function POST(req: NextRequest) {
  try {
    const clientIp = diagnosticRateLimiter.getClientIp(req);
    const rateLimit = diagnosticRateLimiter.check(clientIp, '/api/redirect');

    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please try again in a few seconds.' },
        { status: 429 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const { url, defaultProtocol } = body as { url?: string; defaultProtocol?: string };

    if (!url || typeof url !== 'string' || !url.trim() || url.trim().length > 2000) {
      return NextResponse.json(
        { error: 'Valid website URL parameter is required.' },
        { status: 400 }
      );
    }

    const defaultScheme: 'http' | 'https' = defaultProtocol === 'https' ? 'https' : 'http';
    const normalized = normalizeUrlInput(url, defaultScheme);
    try {
      await validateUrlSafety(normalized);
    } catch (secErr: any) {
      const msg = secErr?.message || 'Invalid or blocked URL.';
      return NextResponse.json(
        { error: msg },
        { status: msg.toLowerCase().includes('blocked') ? 403 : 400 }
      );
    }

    const report = await traceRedirectChain(normalized, defaultScheme);

    return NextResponse.json({
      success: true,
      report,
    });
  } catch (error: any) {
    console.error('Error in /api/redirect route:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to trace HTTP redirect chain.' },
      { status: 500 }
    );
  }
}
