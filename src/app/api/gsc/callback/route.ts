import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { encryptToken, exchangeGscCode, verifyGscState } from '@/lib/gsc-client';
import { saveUserGscToken } from '@/lib/db';

function resolveOrigin(req: NextRequest): string {
  const configured = (process.env.AUTH_URL || process.env.NEXTAUTH_URL || '').trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return req.nextUrl.origin;
}

export async function GET(req: NextRequest) {
  const origin = resolveOrigin(req);
  const dashboardUrl = new URL('/dashboard', origin);

  try {
    const session = await auth();
    if (!session?.user?.email) {
      dashboardUrl.searchParams.set('gsc_error', 'auth_required');
      return NextResponse.redirect(dashboardUrl);
    }

    const errorParam = req.nextUrl.searchParams.get('error');
    if (errorParam) {
      dashboardUrl.searchParams.set('gsc_error', errorParam);
      return NextResponse.redirect(dashboardUrl);
    }

    const code = req.nextUrl.searchParams.get('code');
    const state = req.nextUrl.searchParams.get('state');
    if (!code || !state) {
      dashboardUrl.searchParams.set('gsc_error', 'missing_oauth_params');
      return NextResponse.redirect(dashboardUrl);
    }

    const verified = verifyGscState(state);
    if (!verified || verified.email.toLowerCase() !== session.user.email.toLowerCase()) {
      dashboardUrl.searchParams.set('gsc_error', 'invalid_state');
      return NextResponse.redirect(dashboardUrl);
    }

    const redirectUri = `${origin}/api/gsc/callback`;
    const tokens = await exchangeGscCode(code, redirectUri);

    if (!tokens.refreshToken) {
      dashboardUrl.searchParams.set('gsc_error', 'missing_refresh_token');
      return NextResponse.redirect(dashboardUrl);
    }

    await saveUserGscToken({
      user_email: session.user.email,
      encrypted_refresh_token: encryptToken(tokens.refreshToken),
      encrypted_access_token: encryptToken(tokens.accessToken),
      expires_at: Date.now() + tokens.expiresIn * 1000,
      scope: tokens.scope || null,
    });

    dashboardUrl.searchParams.set('tab', 'gsc');
    dashboardUrl.searchParams.set('gsc', 'connected');
    return NextResponse.redirect(dashboardUrl);
  } catch (err: any) {
    console.error('[GSC OAuth Callback Error]:', err);
    dashboardUrl.searchParams.set('gsc_error', 'token_exchange_failed');
    return NextResponse.redirect(dashboardUrl);
  }
}
