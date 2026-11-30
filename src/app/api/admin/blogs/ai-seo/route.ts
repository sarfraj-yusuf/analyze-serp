import { NextResponse } from 'next/server';
import { verifyAdminSession } from '@/lib/auth-admin';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authResult = await verifyAdminSession(req, '/api/admin/blogs/ai-seo');
  if (!authResult.authorized) {
    return NextResponse.json({ error: authResult.error }, { status: authResult.status });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      { status: 503 }
    );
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

    const prompt = `You are a senior technical SEO strategist for AnalyzeSERP.
Given the following blog post draft, return ONLY valid JSON (no markdown fences) with these keys:
- "seo_title": string (50-60 characters, compelling, keyword-focused)
- "description": string (135-155 characters, high-CTR meta description)
- "tags": string[] (5-7 concise SEO tags)
- "suggested_h2s": string[] (4-5 logical H2 headings if the user wants to expand the article)

Title: ${title || 'Untitled'}
Content Excerpt:
${contentMdx || '(No content yet — base suggestions on title)'}`;

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('[AI SEO Suggest Error]:', res.status, errText);
      return NextResponse.json(
        { error: 'AI SEO service returned an error. Please try again.' },
        { status: 502 }
      );
    }

    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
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
  } catch (error) {
    console.error('[AI SEO Suggest Exception]:', error);
    return NextResponse.json({ error: 'Failed to generate AI SEO suggestions.' }, { status: 500 });
  }
}
