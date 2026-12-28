import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { buildGscAuthUrl, getGoogleOAuthCredentials, signGscState } from '@/lib/gsc-client';
import { getSiteConfigurations } from '@/lib/db';

function resolveOrigin(req: NextRequest): string {
  const configured = (process.env.AUTH_URL || process.env.NEXTAUTH_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return req.nextUrl.origin;
}

export async function GET(req: NextRequest) {
  try {
    const siteConfig = await getSiteConfigurations();
    if (!siteConfig.featureFlags.gscIntegration) {
      return NextResponse.json(
        { error: 'Google Search Console integration is temporarily paused by an administrator.', featureDisabled: true },
        { status: 503 }
      );
    }

    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.redirect(new URL('/login?callbackUrl=/dashboard', resolveOrigin(req)));
    }

    const { clientId } = getGoogleOAuthCredentials();
    if (!clientId) {
      return NextResponse.json(
        { error: 'Google OAuth Client ID (AUTH_GOOGLE_ID / GOOGLE_CLIENT_ID) is not configured.' },
        { status: 500 }
      );
    }

    const origin = resolveOrigin(req);
    const redirectUri = `${origin}/api/gsc/callback`;
    const state = signGscState(session.user.email);
    const authUrl = buildGscAuthUrl({ clientId, redirectUri, state });

    return NextResponse.redirect(authUrl);
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Unable to start Google Search Console OAuth connection.' },
      { status: 500 }
    );
  }
}
