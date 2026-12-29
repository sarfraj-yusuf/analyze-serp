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
    const mode: 'seo-meta' | 'write-section' | 'generate-faqs' =
      body.mode === 'write-section' || body.mode === 'generate-faqs' ? body.mode : 'seo-meta';
    const title = String(body.title || '').trim();
    const focusKeyword = String(body.focus_keyword || '').trim().slice(0, 150);
    const heading = String(body.heading || '').trim().slice(0, 200);
    const contentMdx = String(body.content_mdx || '').trim().slice(0, 6000);

    if (mode === 'write-section' && !heading && !title) {
      return NextResponse.json(
        { error: 'Provide a section H2 heading or post title to draft a section.' },
        { status: 400 }
      );
    }
    if (mode !== 'write-section' && !title && !contentMdx) {
      return NextResponse.json(
        { error: 'Enter a post title or some content first so AI can generate suggestions.' },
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

    if (mode === 'write-section') {
      const sectionPrompt = `You are a senior technical SEO strategist and E-E-A-T editorial writer for AnalyzeSERP.
Draft one clear, practical, actionable Markdown section under the H2 heading below.
Return ONLY valid JSON (no markdown fences) with key:
- "section_markdown": string (starts with "## ${heading || 'Actionable SEO Framework'}", 180-280 words, concise paragraphs, bullet points or comparison table where helpful, concrete SEO advice, zero fluff).

Article Title: ${title || 'SEO Guide'}
Focus Keyword: ${focusKeyword || '(infer naturally)'}
Target Heading: ${heading || 'Actionable SEO Framework'}
Existing Draft Context:
${contentMdx || '(Drafting new section)'}`;

      const rawText = await runWithAiUsageContext(
        {
          userEmail: authResult.adminEmail || 'admin-blog-studio',
          source: 'admin-blog-ai',
          actionType: 'blog-write-section',
        },
        () => callGeminiApi(sectionPrompt, { jsonMode: true, temperature: 0.45 })
      );
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned);

      return NextResponse.json({
        success: true,
        mode,
        section_markdown: String(parsed.section_markdown || '').trim(),
      });
    }

    if (mode === 'generate-faqs') {
      const faqPrompt = `You are a senior SEO strategist for AnalyzeSERP.
Generate 4 high-value, search-intent Frequently Asked Questions and crisp, accurate 2-3 sentence answers for this blog post.
Return ONLY valid JSON (no markdown fences) with key:
- "faqs": Array<{ "question": string, "answer": string }> (4-5 concise Q&As suitable for Google FAQPage schema).

Article Title: ${title || 'SEO Guide'}
Focus Keyword: ${focusKeyword || '(infer naturally)'}
Content Excerpt:
${contentMdx || '(Base FAQs on article title)'}`;

      const rawText = await runWithAiUsageContext(
        {
          userEmail: authResult.adminEmail || 'admin-blog-studio',
          source: 'admin-blog-ai',
          actionType: 'blog-faq-generate',
        },
        () => callGeminiApi(faqPrompt, { jsonMode: true, temperature: 0.4 })
      );
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      const faqs = Array.isArray(parsed.faqs)
        ? parsed.faqs
            .filter((f: any) => f && f.question && f.answer)
            .slice(0, 6)
            .map((f: any) => ({
              question: String(f.question).trim(),
              answer: String(f.answer).trim(),
            }))
        : [];

      const faqMarkdown =
        faqs.length > 0
          ? `\n## Frequently Asked Questions\n\n${faqs
              .map((f: { question: string; answer: string }) => `### ${f.question}\n\n${f.answer}`)
              .join('\n\n')}\n`
          : '';

      return NextResponse.json({
        success: true,
        mode,
        faqs,
        faq_markdown: faqMarkdown,
      });
    }

    const prompt = `You are a senior technical SEO strategist for AnalyzeSERP.
Given the following blog post draft, return ONLY valid JSON (no markdown fences) with these keys:
- "seo_title": string (50-60 characters, compelling, includes focus keyword naturally)
- "description": string (135-155 characters, high-CTR meta description)
- "suggested_keyword": string (2-4 word primary SEO focus keyword if not already provided)
- "tags": string[] (5-7 concise SEO tags)
- "suggested_h2s": string[] (4-5 logical H2 headings if the user wants to expand the article)

Title: ${title || 'Untitled'}
Focus Keyword: ${focusKeyword || '(Not specified — infer primary target keyword)'}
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
      mode,
      suggestions: {
        seo_title: String(parsed.seo_title || '').slice(0, 80),
        description: String(parsed.description || '').slice(0, 200),
        suggested_keyword: parsed.suggested_keyword ? String(parsed.suggested_keyword).slice(0, 120) : '',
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
