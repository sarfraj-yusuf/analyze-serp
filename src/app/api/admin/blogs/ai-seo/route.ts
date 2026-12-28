import { NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/auth-admin';
import { callGeminiApi, runWithAiUsageContext } from '@/lib/gemini';
import { checkAiExecutionAllowance } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authResult = await verifyAdminSession(req, '/api/admin/blogs/ai-seo');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  try {
    const body = await req.json();
    const title = String(body.title || '').trim();
    const contentMdx = String(body.content_mdx || '').trim().slice(0, 6000);

    if (!title && !contentMdx) {
      return NextResponse.json(
        { error: 'Enter a post title or some content first so AI can generate SEO suggestions.' },
        { status: 400 }
      );
    }

    const allowance = await checkAiExecutionAllowance('blogAiSeo');
    if (!allowance.allowed) {
      return NextResponse.json(
        { error: allowance.reason || 'Blog AI SEO suggestions are currently paused by admin controls.' },
        { status: allowance.status }
      );
    }

    const prompt = `You are a senior technical SEO strategist for AnalyzeSERP.
Given the following blog post draft, return ONLY valid JSON (no markdown fences) with these keys:
- "seo_title": string (50-60 characters, compelling, keyword-focused)
- "description": string (135-155 characters, high-CTR meta description)
- "tags": string[] (5-7 concise SEO tags)
- "suggested_h2s": string[] (4-5 logical H2 headings if the user wants to expand the article)

Title: ${title || 'Untitled'}
Content Excerpt:
${contentMdx || '(No content yet — base suggestions on title)'}`;

    const rawText = await runWithAiUsageContext(
      {
        userEmail: authResult.adminEmail || 'admin-blog-studio',
        source: 'admin-blog-ai',
        actionType: 'blog-seo-suggest',
      },
      () =>
        callGeminiApi(prompt, {
          jsonMode: true,
          temperature: 0.4,
        })
    );

    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);

    return NextResponse.json({
      success: true,
      suggestions: {
        seo_title: String(parsed.seo_title || '').slice(0, 80),
        description: String(parsed.description || '').slice(0, 200),
        tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 8) : [],
        suggested_h2s: Array.isArray(parsed.suggested_h2s)
          ? parsed.suggested_h2s.map(String).slice(0, 6)
          : [],
      },
    });
  } catch (error: any) {
    console.error('[AI SEO Suggest Exception]:', error);
    const status = error?.message?.includes('GEMINI_API_KEY') ? 503 : 500;
    return NextResponse.json(
      { error: error?.message || 'Failed to generate AI SEO suggestions.' },
      { status }
    );
  }
}
