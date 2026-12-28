import { NextResponse } from 'next/server';
import { getSiteConfigurations, getDailyGlobalAiUsageToday } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [config, usage] = await Promise.all([
      getSiteConfigurations(),
      getDailyGlobalAiUsageToday(),
    ]);

    const requestCapHit =
      config.aiControls.dailyGlobalRequestCap > 0 &&
      usage.todayRequests >= config.aiControls.dailyGlobalRequestCap;
    const tokenCapHit =
      config.aiControls.dailyGlobalTokenCap > 0 &&
      usage.todayTokens >= config.aiControls.dailyGlobalTokenCap;

    return NextResponse.json(
      {
        success: true,
        data: {
          maintenance: config.maintenance,
          announcement: config.announcement,
          featureFlags: config.featureFlags,
          aiAvailability: {
            globalAiEnabled: config.aiControls.globalAiEnabled,
            globalCapReached: requestCapHit || tokenCapHit,
            features: config.aiControls.features,
            disabledMessage: config.aiControls.disabledMessage,
          },
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (error: any) {
    console.error('Failed to fetch public site config:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch site configuration' },
      { status: 500 }
    );
  }
}
