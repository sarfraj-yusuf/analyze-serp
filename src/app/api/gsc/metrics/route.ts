import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import {
  fetchGscPerformance,
  fetchGscSitemaps,
  fetchGscSites,
  getValidGscAccessToken,
  inspectGscUrl,
} from '@/lib/gsc-client';
import { deleteUserGscToken, getSiteConfigurations } from '@/lib/db';
import { verifySameOrigin } from '@/lib/csrf';

export async function GET(req: NextRequest) {
  try {
    const siteConfig = await getSiteConfigurations();
    if (!siteConfig.featureFlags.gscIntegration) {
      return NextResponse.json(
        {
          error: 'Google Search Console integration is temporarily paused by an administrator.',
          featureDisabled: true,
        },
        { status: 503 }
      );
    }

    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const accessToken = await getValidGscAccessToken(session.user.email);
    if (!accessToken) {
      return NextResponse.json({
        connected: false,
        sites: [],
      });
    }

    const sites = await fetchGscSites(accessToken);
    if (sites.length === 0) {
      return NextResponse.json({
        connected: true,
        sites: [],
        performance: null,
        sitemaps: [],
      });
    }

    const requestedSite = req.nextUrl.searchParams.get('siteUrl');
    const selectedSite =
      sites.find((s) => s.siteUrl === requestedSite)?.siteUrl || sites[0].siteUrl;

    const inspectTarget = req.nextUrl.searchParams.get('inspectUrl');

    const [performance, sitemaps, inspection] = await Promise.all([
      fetchGscPerformance(accessToken, selectedSite, 28),
      fetchGscSitemaps(accessToken, selectedSite),
      inspectTarget
        ? inspectGscUrl(accessToken, selectedSite, inspectTarget).catch((e) => ({ error: e.message }))
        : Promise.resolve(null),
    ]);

    return NextResponse.json({
      connected: true,
      sites,
      selectedSite,
      performance,
      sitemaps,
      inspection,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to load Search Console insights.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!verifySameOrigin(req)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    await deleteUserGscToken(session.user.email);
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to disconnect Search Console.' },
      { status: 500 }
    );
  }
}
