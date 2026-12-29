import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { verifySameOrigin } from '@/lib/csrf';
import { getTrustedClientIp } from '@/lib/client-ip';
import {
  isIpBannedFast,
  recordBlogAnalyticsEvent,
  BlogAnalyticsEventType,
} from '@/lib/db';

const BOT_USER_AGENT_REGEX =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|lighthouse|headless|phantomjs|puppeteer|playwright|curl\/|wget\/|python-requests|go-http-client/i;

const VALID_EVENTS: ReadonlySet<BlogAnalyticsEventType> = new Set([
  'view',
  'read_complete',
  'helpful_yes',
  'helpful_no',
]);

export async function POST(req: Request) {
  try {
    const originCheck = verifySameOrigin(req);
    if (!originCheck.valid) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const clientIp = getTrustedClientIp(req);
    if (isIpBannedFast(clientIp)) {
      return NextResponse.json({ success: true, ignored: 'blocked' });
    }

    const userAgent = (req.headers.get('user-agent') || '').slice(0, 300);
    if (!userAgent || BOT_USER_AGENT_REGEX.test(userAgent)) {
      return NextResponse.json({ success: true, ignored: 'bot' });
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
    }

    const slug = typeof body.slug === 'string' ? body.slug.trim().toLowerCase() : '';
    const eventType = typeof body.eventType === 'string' ? (body.eventType as BlogAnalyticsEventType) : null;

    if (!slug || slug.length > 191 || !/^[a-z0-9-]+$/i.test(slug)) {
      return NextResponse.json({ error: 'Invalid blog slug' }, { status: 400 });
    }
    if (!eventType || !VALID_EVENTS.has(eventType)) {
      return NextResponse.json({ error: 'Invalid analytics eventType' }, { status: 400 });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const visitorHash = crypto
      .createHash('sha256')
      .update(`${clientIp}|${userAgent}|${slug}|${todayStr}`)
      .digest('hex')
      .slice(0, 32);

    await recordBlogAnalyticsEvent({
      slug,
      eventType,
      visitorHash,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Blog Analytics Track Error]:', err);
    return NextResponse.json({ error: 'Tracking failed' }, { status: 500 });
  }
}
