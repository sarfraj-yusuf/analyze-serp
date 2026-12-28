import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { reserveUserCredit, refundUserCredit } from '@/lib/user-credits';
import { saveUserAiActivity, getUserByEmail, checkAiExecutionAllowance, AiFeatureKey } from '@/lib/db';
import { aiRateLimiter } from '@/lib/rate-limiter';
import { verifySameOrigin } from '@/lib/csrf';
import { isValidUrl, normalizeUrl } from '@/lib/url-utils';
import { validateUrlSafety } from '@/lib/ssrf-protection';
import { scrapeURL } from '@/lib/scraper';
import { analyzePage } from '@/lib/analyzer';
import { validateRobotsTxt } from '@/lib/robots-validator';
import {
  generateMetaRewrite,
  generateFixRecommendation,
  generateContentSection,
  generateReadabilityRewrite,
  generateSnippetBait,
  assistContentScratchpad,
  generateInternalLinkStrategy,
  generateTopicalGapBlueprint,
  generateActionRoadmapPlan,
  generateIndexingDiagnosis,
  IndexingDiagnosisLiveTelemetry,
  runWithAiUsageContext,
} from '@/lib/gemini';

type SupportedAiType =
  | 'meta-rewrite'
  | 'fix-recommendation'
  | 'content-section'
  | 'simplify-tone'
  | 'snippet-bait'
  | 'scratchpad-assist'
  | 'internal-link-strategy'
  | 'topical-gap-blueprint'
  | 'action-roadmap-plan'
  | 'indexing-diagnosis';

const SUPPORTED_TYPES: readonly SupportedAiType[] = [
  'meta-rewrite',
  'fix-recommendation',
  'content-section',
  'simplify-tone',
  'snippet-bait',
  'scratchpad-assist',
  'internal-link-strategy',
  'topical-gap-blueprint',
  'action-roadmap-plan',
  'indexing-diagnosis',
];

const AI_TYPE_TO_FEATURE_KEY: Record<SupportedAiType, AiFeatureKey> = {
  'meta-rewrite': 'metaRewrite',
  'fix-recommendation': 'fixRecommendation',
  'content-section': 'contentTools',
  'simplify-tone': 'contentTools',
  'snippet-bait': 'contentTools',
  'scratchpad-assist': 'contentTools',
  'internal-link-strategy': 'strategyRoadmaps',
  'topical-gap-blueprint': 'strategyRoadmaps',
  'action-roadmap-plan': 'strategyRoadmaps',
  'indexing-diagnosis': 'indexingDiagnosis',
};

function validateAiPayload(
  type: string,
  body: Record<string, unknown>
): string | null {
  if (!SUPPORTED_TYPES.includes(type as SupportedAiType)) {
    return `Unsupported generation type: "${type}". Supported: ${SUPPORTED_TYPES.join(', ')}.`;
  }

  switch (type as SupportedAiType) {
    case 'meta-rewrite': {
      const { title, description } = body;
      if (typeof title === 'string' && title.length > 300) {
        return 'Title parameter exceeds 300 characters limit';
      }
      if (typeof description === 'string' && description.length > 1000) {
        return 'Description parameter exceeds 1,000 characters limit';
      }
      return null;
    }

    case 'fix-recommendation': {
      const { issueTitle, currentCode } = body;
      if (!issueTitle || typeof issueTitle !== 'string') {
        return 'Missing required "issueTitle" parameter';
      }
      if (issueTitle.length > 300) {
        return 'issueTitle exceeds 300 characters limit';
      }
      if (typeof currentCode === 'string' && currentCode.length > 5000) {
        return 'currentCode exceeds 5,000 characters limit';
      }
      return null;
    }

    case 'content-section': {
      const { topic, context } = body;
      if (!topic || typeof topic !== 'string') {
        return 'Missing required "topic" parameter';
      }
      if (topic.length > 300) {
        return 'topic exceeds 300 characters limit';
      }
      if (typeof context === 'string' && context.length > 5000) {
        return 'context exceeds 5,000 characters limit';
      }
      return null;
    }

    case 'simplify-tone': {
      const { text } = body;
      if (!text || typeof text !== 'string') {
        return 'Missing required "text" parameter';
      }
      if (text.length > 6000) {
        return 'Input text exceeds 6,000 characters limit. Please simplify a shorter excerpt.';
      }
      return null;
    }

    case 'snippet-bait': {
      const { query, context } = body;
      if (!query || typeof query !== 'string') {
        return 'Missing required "query" parameter';
      }
      if (query.length > 300) {
        return 'query parameter exceeds 300 characters limit';
      }
      if (typeof context === 'string' && context.length > 5000) {
        return 'context exceeds 5,000 characters limit';
      }
      return null;
    }

    case 'scratchpad-assist': {
      const { action, draftText, targetKeyword } = body;
      if (
        action !== 'insert-keywords' &&
        action !== 'improve-intro' &&
        action !== 'simplify-reading'
      ) {
        return 'Invalid or missing "action" for scratchpad-assist. Supported: insert-keywords, improve-intro, simplify-reading.';
      }
      if (!targetKeyword || typeof targetKeyword !== 'string') {
        return 'Missing required "targetKeyword" parameter';
      }
      if (targetKeyword.length > 200) {
        return 'targetKeyword exceeds 200 characters limit';
      }
      if (typeof draftText === 'string' && draftText.length > 15000) {
        return 'Draft text exceeds 15,000 characters limit for AI assistant.';
      }
      return null;
    }

    case 'internal-link-strategy': {
      const { pageTitle, pageUrl, targetKeyword } = body;
      if (!pageTitle || !pageUrl || !targetKeyword) {
        return 'Missing required "pageTitle", "pageUrl", or "targetKeyword" parameters';
      }
      if (typeof pageTitle === 'string' && pageTitle.length > 300) {
        return 'pageTitle exceeds 300 characters limit';
      }
      if (typeof targetKeyword === 'string' && targetKeyword.length > 200) {
        return 'targetKeyword exceeds 200 characters limit';
      }
      return null;
    }

    case 'topical-gap-blueprint': {
      const { targetUrl, missingKeywords } = body;
      if (!targetUrl || typeof targetUrl !== 'string') {
        return 'Missing required "targetUrl" parameter';
      }
      if (targetUrl.length > 1000) {
        return 'targetUrl exceeds 1,000 characters limit';
      }
      if (!Array.isArray(missingKeywords) || missingKeywords.length === 0) {
        return 'Missing required "missingKeywords" list for topical blueprint';
      }
      return null;
    }

    case 'action-roadmap-plan': {
      const { targetUrl, actions } = body;
      if (!targetUrl || typeof targetUrl !== 'string') {
        return 'Missing required "targetUrl" parameter';
      }
      if (!Array.isArray(actions) || actions.length === 0) {
        return 'Missing required "actions" list for sprint roadmap';
      }
      return null;
    }

    case 'indexing-diagnosis': {
      const { inspectionUrl } = body;
      if (!inspectionUrl || typeof inspectionUrl !== 'string' || !isValidUrl(inspectionUrl)) {
        return 'Missing or invalid "inspectionUrl" parameter for indexing diagnosis';
      }
      if (inspectionUrl.length > 1000) {
        return 'inspectionUrl exceeds 1,000 characters limit';
      }
      return null;
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    // 0. CSRF / Origin Guard
    const originCheck = verifySameOrigin(req);
    if (!originCheck.valid) {
      return NextResponse.json(
        { error: originCheck.reason || 'Forbidden: Cross-site request rejected.' },
        { status: 403 }
      );
    }

    // 1. IP Burst Rate Limiting Guard (max 10 AI generations per minute per IP)
    const clientIp = aiRateLimiter.getClientIp(req);
    const rateLimit = aiRateLimiter.check(clientIp);

    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: `AI generation burst limit reached. Too many requests from your IP. Please wait ${Math.ceil(
            rateLimit.resetMs / 1000
          )} seconds before trying again.`,
        },
        {
          status: 429,
          headers: {
            'X-RateLimit-Limit': String(rateLimit.limit),
            'X-RateLimit-Remaining': '0',
            'Retry-After': String(Math.ceil(rateLimit.resetMs / 1000)),
          },
        }
      );
    }

    // 2. Authenticate user session
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json(
        {
          error: 'Authentication required. Please sign in with Google or GitHub to unlock free AI tools.',
          requiresAuth: true,
        },
        { status: 401 }
      );
    }

    if (session.user.status === 'suspended') {
      return NextResponse.json(
        {
          error: 'Your account has been suspended by an administrator. Please contact support.',
          isSuspended: true,
        },
        { status: 403 }
      );
    }

    const userEmail = session.user.email;

    // Security Guard: Verify user exists in DB - only DB users receive AI credits
    const dbUser = await getUserByEmail(userEmail);
    if (!dbUser) {
      return NextResponse.json(
        {
          error: 'User account not found. Please sign in again with Google or GitHub to activate your AI credits.',
          requiresAuth: true,
        },
        { status: 401 }
      );
    }

    if (dbUser.status === 'suspended') {
      return NextResponse.json(
        {
          error: 'Your account has been suspended by an administrator. Please contact support.',
          isSuspended: true,
        },
        { status: 403 }
      );
    }

    // 3. Parse and validate FULL payload BEFORE reserving a credit (prevents burning credits on 400 errors)
    const contentLength = req.headers.get('content-length');
    if (contentLength && Number(contentLength) > 200 * 1024) {
      return NextResponse.json(
        { error: 'Request payload too large (maximum 200 KB).' },
        { status: 413 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request payload' }, { status: 400 });
    }

    const { type } = body;
    if (!type || typeof type !== 'string') {
      return NextResponse.json({ error: 'Missing or invalid "type" parameter' }, { status: 400 });
    }

    const validationError = validateAiPayload(type, body);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    if (type === 'indexing-diagnosis' && typeof body.inspectionUrl === 'string') {
      try {
        const safeNormalized = new URL(normalizeUrl(body.inspectionUrl)).href;
        await validateUrlSafety(safeNormalized);
      } catch (secErr: any) {
        const msg = secErr?.message || 'URL rejected by security policy.';
        return NextResponse.json(
          { error: msg },
          { status: msg.toLowerCase().includes('blocked') ? 403 : 400 }
        );
      }
    }

    // 3.5 Check platform-wide AI kill-switches and daily global budget caps BEFORE reserving user credit
    const featureKey = AI_TYPE_TO_FEATURE_KEY[type as SupportedAiType];
    const allowance = await checkAiExecutionAllowance(featureKey);
    if (!allowance.allowed) {
      return NextResponse.json(
        {
          error: allowance.reason || 'AI generation is temporarily unavailable.',
          featureDisabled: true,
          code: allowance.code,
        },
        { status: allowance.status }
      );
    }

    // 4. Atomically reserve 1 AI credit AFTER input validation succeeds
    const reservation = await reserveUserCredit(userEmail);
    if (!reservation.success) {
      return NextResponse.json(
        {
          error: reservation.error || 'Daily limit reached. Credits reset tomorrow.',
          limitReached: true,
          remainingCredits: reservation.remainingCredits || 0,
        },
        { status: 429 }
      );
    }

    let generatedData: unknown;
    let liveAuditSnapshot: IndexingDiagnosisLiveTelemetry | undefined;

    // 5. Route generation request to Gemini with guaranteed refund on any failure
    try {
      await runWithAiUsageContext(
        { userEmail, source: 'user-ai-tool', actionType: type },
        async () => {
          switch (type as SupportedAiType) {
        case 'meta-rewrite': {
          const { title, description, targetKeyword, pageUrl } = body;
          generatedData = await generateMetaRewrite({
            title: typeof title === 'string' ? title.slice(0, 300) : undefined,
            description: typeof description === 'string' ? description.slice(0, 1000) : undefined,
            targetKeyword: typeof targetKeyword === 'string' ? targetKeyword.slice(0, 200) : undefined,
            pageUrl: typeof pageUrl === 'string' ? pageUrl.slice(0, 1000) : undefined,
          });
          break;
        }

        case 'fix-recommendation': {
          const { issueTitle, issueCategory, issueDescription, currentCode, pageUrl } = body;
          generatedData = await generateFixRecommendation({
            issueTitle: String(issueTitle).slice(0, 300),
            issueCategory: typeof issueCategory === 'string' ? issueCategory.slice(0, 100) : 'SEO Audit',
            issueDescription: typeof issueDescription === 'string' ? issueDescription.slice(0, 2000) : 'Technical SEO recommendation',
            currentCode: typeof currentCode === 'string' ? currentCode.slice(0, 5000) : undefined,
            pageUrl: typeof pageUrl === 'string' ? pageUrl.slice(0, 1000) : undefined,
          });
          break;
        }

        case 'content-section': {
          const { topic, targetKeyword, sectionHeading, context } = body;
          generatedData = await generateContentSection({
            topic: String(topic).slice(0, 300),
            targetKeyword: typeof targetKeyword === 'string' ? targetKeyword.slice(0, 200) : String(topic).slice(0, 300),
            sectionHeading: typeof sectionHeading === 'string' ? sectionHeading.slice(0, 300) : undefined,
            context: typeof context === 'string' ? context.slice(0, 5000) : undefined,
          });
          break;
        }

        case 'simplify-tone': {
          const { text, targetGrade } = body;
          generatedData = await generateReadabilityRewrite({
            text: String(text).slice(0, 6000),
            targetGrade: typeof targetGrade === 'string' ? targetGrade.slice(0, 100) : undefined,
          });
          break;
        }

        case 'snippet-bait': {
          const { query, format, heading, context } = body;
          generatedData = await generateSnippetBait({
            query: String(query).slice(0, 300),
            format: typeof format === 'string' ? format.slice(0, 50) : undefined,
            heading: typeof heading === 'string' ? heading.slice(0, 300) : undefined,
            context: typeof context === 'string' ? context.slice(0, 5000) : undefined,
          });
          break;
        }

        case 'scratchpad-assist': {
          const { action, draftText, targetKeyword, missingKeywords } = body;
          generatedData = await assistContentScratchpad({
            action: action as 'insert-keywords' | 'improve-intro' | 'simplify-reading',
            draftText: typeof draftText === 'string' ? draftText.slice(0, 15000) : '',
            targetKeyword: String(targetKeyword).slice(0, 200),
            missingKeywords: Array.isArray(missingKeywords)
              ? missingKeywords.slice(0, 20).filter((k): k is string => typeof k === 'string').map((k) => k.slice(0, 100))
              : [],
          });
          break;
        }

        case 'internal-link-strategy': {
          const { pageTitle, pageUrl, targetKeyword, headings, existingLinks } = body;
          generatedData = await generateInternalLinkStrategy({
            pageTitle: typeof pageTitle === 'string' ? pageTitle.slice(0, 300) : '',
            pageUrl: typeof pageUrl === 'string' ? pageUrl.slice(0, 1000) : '',
            targetKeyword: typeof targetKeyword === 'string' ? targetKeyword.slice(0, 200) : '',
            headings: Array.isArray(headings)
              ? headings.slice(0, 30).filter((h): h is string => typeof h === 'string').map((h) => h.slice(0, 200))
              : [],
            existingLinks: Array.isArray(existingLinks) ? existingLinks.slice(0, 30) : [],
          });
          break;
        }

        case 'topical-gap-blueprint': {
          const { targetUrl, targetTitle, targetDescription, targetHeadings, competitorUrls, missingKeywords, searchIntent } = body;
          generatedData = await generateTopicalGapBlueprint({
            targetUrl: String(targetUrl).slice(0, 1000),
            targetTitle: typeof targetTitle === 'string' ? targetTitle.slice(0, 300) : undefined,
            targetDescription: typeof targetDescription === 'string' ? targetDescription.slice(0, 1000) : undefined,
            targetHeadings: Array.isArray(targetHeadings)
              ? targetHeadings.slice(0, 15).filter((h): h is string => typeof h === 'string').map((h) => h.slice(0, 200))
              : [],
            competitorUrls: Array.isArray(competitorUrls)
              ? competitorUrls.slice(0, 5).filter((u): u is string => typeof u === 'string').map((u) => u.slice(0, 500))
              : [],
            missingKeywords: (missingKeywords as unknown[])
              .slice(0, 20)
              .filter((k): k is string => typeof k === 'string')
              .map((k) => k.slice(0, 100)),
            searchIntent: typeof searchIntent === 'string' ? searchIntent.slice(0, 100) : undefined,
          });
          break;
        }

        case 'action-roadmap-plan': {
          const { targetUrl, targetTitle, targetDomain, competitorDomains, actions } = body;
          generatedData = await generateActionRoadmapPlan({
            targetUrl: String(targetUrl).slice(0, 1000),
            targetTitle: typeof targetTitle === 'string' ? targetTitle.slice(0, 300) : undefined,
            targetDomain: typeof targetDomain === 'string' ? targetDomain.slice(0, 200) : 'target domain',
            competitorDomains: Array.isArray(competitorDomains)
              ? competitorDomains.slice(0, 5).filter((c): c is string => typeof c === 'string').map((c) => c.slice(0, 200))
              : [],
            actions: (actions as any[]).slice(0, 15),
          });
          break;
        }

        case 'indexing-diagnosis': {
          const rawUrl = String(body.inspectionUrl);
          const targetUrl = new URL(normalizeUrl(rawUrl)).href;
          const gscObj =
            body.gscInspection && typeof body.gscInspection === 'object'
              ? (body.gscInspection as Record<string, unknown>)
              : {};

          const [scrapeSettled, robotsSettled] = await Promise.allSettled([
            scrapeURL(targetUrl, 0),
            validateRobotsTxt(targetUrl),
          ]);

          const robotsRes = robotsSettled.status === 'fulfilled' ? robotsSettled.value : null;

          if (scrapeSettled.status === 'fulfilled') {
            const scraped = scrapeSettled.value;
            const analyzed = analyzePage(scraped);
            liveAuditSnapshot = {
              fetchSucceeded: true,
              statusCode: scraped.responseHeaders?.statusCode ?? 200,
              finalUrl: scraped.finalUrl,
              xRobotsTag: scraped.responseHeaders?.xRobotsTag ?? null,
              metaRobots: scraped.meta.robotsDirective || null,
              htmlCanonical: scraped.meta.canonicalUrl || null,
              robotsTxtStatus: robotsRes?.status,
              robotsTxtMatchedRule: robotsRes?.matchedRule || null,
              title: scraped.meta.title,
              metaDescription: scraped.meta.description,
              h1: analyzed.headings.find((h) => h.level === 'h1')?.text || '',
              wordCount: analyzed.wordCount,
              internalLinksCount: scraped.linkAudit.internalCount,
              externalLinksCount: scraped.linkAudit.externalCount,
              schemaCount: scraped.meta.hasJsonLdSchema ? 1 : 0,
              hasHreflang: (analyzed.technicalAudit.hreflangTags?.length || 0) > 0,
              bodyExcerpt: (scraped.cleanBodyText || '').slice(0, 1500),
            };
          } else {
            const reasonMsg =
              scrapeSettled.reason instanceof Error
                ? scrapeSettled.reason.message
                : String(scrapeSettled.reason || 'Unable to fetch live URL');
            const codeMatch = reasonMsg.match(/\b(403|404|410|500|502|503|504)\b/);
            liveAuditSnapshot = {
              fetchSucceeded: false,
              scrapeError: reasonMsg,
              statusCode: codeMatch ? Number(codeMatch[1]) : undefined,
              robotsTxtStatus: robotsRes?.status,
              robotsTxtMatchedRule: robotsRes?.matchedRule || null,
            };
          }

          generatedData = await generateIndexingDiagnosis({
            inspectionUrl: targetUrl,
            gscTelemetry: {
              verdict: typeof gscObj.verdict === 'string' ? gscObj.verdict : undefined,
              coverageState: typeof gscObj.coverageState === 'string' ? gscObj.coverageState : undefined,
              indexingState: typeof gscObj.indexingState === 'string' ? gscObj.indexingState : undefined,
              robotsTxtState: typeof gscObj.robotsTxtState === 'string' ? gscObj.robotsTxtState : undefined,
              pageFetchState: typeof gscObj.pageFetchState === 'string' ? gscObj.pageFetchState : undefined,
              googleCanonical: typeof gscObj.googleCanonical === 'string' ? gscObj.googleCanonical : undefined,
              userCanonical: typeof gscObj.userCanonical === 'string' ? gscObj.userCanonical : undefined,
              lastCrawlTime: typeof gscObj.lastCrawlTime === 'string' ? gscObj.lastCrawlTime : undefined,
              crawledAs: typeof gscObj.crawledAs === 'string' ? gscObj.crawledAs : undefined,
              referringUrls: Array.isArray(gscObj.referringUrls)
                ? gscObj.referringUrls.filter((u): u is string => typeof u === 'string').slice(0, 5)
                : undefined,
            },
            liveTelemetry: liveAuditSnapshot,
          });
          break;
        }
          }
        }
      );
    } catch (geminiError: any) {
      // Auto-refund credit if Gemini call fails
      await refundUserCredit(userEmail);
      const errMsg = geminiError instanceof Error ? geminiError.message : 'AI generation failed';
      const status = errMsg.includes('GEMINI_API_KEY')
        ? 503
        : errMsg.includes('Quota Exceeded') || errMsg.includes('Rate Limit')
        ? 429
        : 502;
      return NextResponse.json(
        {
          error: errMsg,
          success: false,
          creditRefunded: true,
        },
        { status }
      );
    }

    // 6. Log activity to user_ai_history
    try {
      const targetSummary =
        type === 'meta-rewrite'
          ? (typeof body.title === 'string' ? body.title : (typeof body.pageUrl === 'string' ? body.pageUrl : 'Page Metadata'))
          : type === 'fix-recommendation'
          ? (typeof body.issueTitle === 'string' ? body.issueTitle : 'Technical SEO Issue')
          : type === 'simplify-tone'
          ? 'Readability Plain-English Tone Rewrite'
          : type === 'snippet-bait'
          ? (typeof body.query === 'string' ? `Position 0: "${body.query}"` : 'Position 0 Snippet Bait')
          : type === 'scratchpad-assist'
          ? (typeof body.targetKeyword === 'string' ? `SEO Scratchpad: "${body.targetKeyword}"` : 'SEO Scratchpad Assist')
          : type === 'internal-link-strategy'
          ? (typeof body.targetKeyword === 'string' ? `Link Topology: "${body.targetKeyword}"` : 'Internal Link Topic Cluster')
          : type === 'topical-gap-blueprint'
          ? (typeof body.targetTitle === 'string' ? `Topical Blueprint: ${body.targetTitle.slice(0, 50)}` : 'Topical Content Gap Blueprint')
          : type === 'action-roadmap-plan'
          ? (typeof body.targetDomain === 'string' ? `Sprint Roadmap: ${body.targetDomain}` : '4-Week Action Sprint Plan')
          : type === 'indexing-diagnosis'
          ? (typeof body.inspectionUrl === 'string' ? `Index Fix: ${body.inspectionUrl.slice(0, 60)}` : 'GSC Indexability Diagnosis')
          : (typeof body.topic === 'string' ? body.topic : 'SEO Topic');

      const resultSummary =
        type === 'meta-rewrite'
          ? 'Generated 3 high-CTR Titles & Descriptions'
          : type === 'fix-recommendation'
          ? 'Generated step-by-step developer remediation code'
          : type === 'simplify-tone'
          ? 'Simplified article draft to 7th-8th grade plain English'
          : type === 'snippet-bait'
          ? 'Generated Position 0 Snippet Bait & Heading'
          : type === 'scratchpad-assist'
          ? `Generated live writing assist for ${body.action || 'keywords'}`
          : type === 'internal-link-strategy'
          ? 'Generated Hub & Spoke Topic Cluster Architecture'
          : type === 'topical-gap-blueprint'
          ? 'Generated Full Topical Gap Blueprint & EEAT Section Copy'
          : type === 'action-roadmap-plan'
          ? 'Generated 4-Week Technical & Editorial Sprint Execution Plan'
          : type === 'indexing-diagnosis'
          ? 'Generated AI Root Cause & Reindexing Action Plan'
          : 'Generated EEAT section copy and FAQ schema';

      await saveUserAiActivity({
        user_email: userEmail,
        action_type: type,
        target_summary: targetSummary,
        result_summary: resultSummary,
      });
    } catch (logErr) {
      console.error('[User AI Activity Save Warning]:', logErr);
    }

    // 7. Return generated data with updated credit balance
    return NextResponse.json({
      success: true,
      type,
      data: generatedData,
      liveAuditSnapshot,
      credits: {
        remaining: reservation.remainingCredits,
        limit: reservation.limit,
      },
    });
  } catch (error) {
    console.error('[AI Generation API Error]:', error);
    const message = error instanceof Error ? error.message : 'Internal AI generation error';
    return NextResponse.json(
      {
        error: message,
        success: false,
      },
      { status: 500 }
    );
  }
}
