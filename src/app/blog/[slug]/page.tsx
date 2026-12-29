import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';

import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { AuthorBio } from '@/components/AuthorBio';
import { ReadingProgressBar } from '@/components/ReadingProgressBar';
import { BlogTableOfContents } from '@/components/BlogTableOfContents';
import { BlogShareDock } from '@/components/BlogShareDock';
import { RelatedBlogPosts } from '@/components/RelatedBlogPosts';
import { ArticleFeedback } from '@/components/ArticleFeedback';
import { BlogArticleNavigation } from '@/components/BlogArticleNavigation';
import { BlogMdxRenderer } from '@/components/BlogMdxRenderer';
import { BlogAnalyticsTracker } from '@/components/BlogAnalyticsTracker';
import { getBlogPostBySlug, getAllBlogPosts } from '@/lib/blog';
import { extractFaqsFromMarkdown } from '@/lib/blog-utils';
import { auth } from '@/auth';
import {
  getUserByEmail,
  getBlogPostPublicStats,
  getSiteConfigurations,
} from '@/lib/db';
import {
  Clock,
  Calendar,
  ShieldCheck,
  Sparkles,
  ArrowUpRight,
  ChevronRight,
  CheckCircle2,
  Eye,
} from 'lucide-react';

interface SingleBlogPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}

export const dynamic = 'force-dynamic';
export const dynamicParams = true;

async function canPreviewDrafts(previewFlag?: string): Promise<boolean> {
  if (previewFlag !== '1') return false;
  try {
    const session = await auth();
    if (!session?.user?.email) return false;
    const dbUser = await getUserByEmail(session.user.email);
    const bootstrapAdmins = (process.env.ADMIN_ALLOWED_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    return (
      dbUser?.role === 'admin' ||
      bootstrapAdmins.includes(session.user.email.trim().toLowerCase())
    );
  } catch {
    return false;
  }
}

export async function generateMetadata({ params, searchParams }: SingleBlogPageProps): Promise<Metadata> {
  try {
    const [{ slug }, sp] = await Promise.all([params, searchParams]);
    const isAdminPreview = await canPreviewDrafts(sp?.preview);
    const post = await getBlogPostBySlug(slug, { includeDrafts: isAdminPreview });

    if (!post) {
      return { title: 'Post Not Found' };
    }

    const { meta } = post;
    const canonicalUrl = `https://analyzeserp.com/blog/${slug}`;
    const effectiveTitle = meta.seoTitle || meta.title;

    return {
      title: isAdminPreview ? `[Draft Preview] ${effectiveTitle}` : effectiveTitle,
      description: meta.description,
      ...(isAdminPreview ? { robots: { index: false, follow: false } } : {}),
      authors: [{ name: meta.author, url: meta.authorTwitter }],
      alternates: { canonical: canonicalUrl },
      openGraph: {
        title: effectiveTitle,
        description: meta.description,
        url: canonicalUrl,
        type: 'article',
        publishedTime: meta.date || undefined,
        modifiedTime: meta.lastModified || meta.date || undefined,
        authors: [meta.author],
        images: [{ url: meta.image || '/og-image.jpg', width: 1200, height: 630 }],
      },
      twitter: {
        card: 'summary_large_image',
        title: effectiveTitle,
        description: meta.description,
        images: [meta.image || '/og-image.jpg'],
      },
    };
  } catch (err) {
    console.error('[Blog Metadata Error]:', err);
    return { title: 'AnalyzeSERP Blog' };
  }
}

export default async function SingleBlogPostPage({ params, searchParams }: SingleBlogPageProps) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const isAdminPreview = await canPreviewDrafts(sp?.preview);
  const post = await getBlogPostBySlug(slug, { includeDrafts: isAdminPreview });

  if (!post) {
    notFound();
  }

  const { meta, content, toc } = post;
  const isUnpublishedPreview = isAdminPreview && meta.status && meta.status !== 'published';
  const [allPosts, postStats, siteConfig] = await Promise.all([
    getAllBlogPosts(),
    getBlogPostPublicStats(slug),
    getSiteConfigurations(),
  ]);
  const showViewsBadge =
    !isUnpublishedPreview &&
    Boolean(siteConfig.blogAnalytics?.showPublicViewCount) &&
    postStats.views_count >= (siteConfig.blogAnalytics?.publicViewThreshold ?? 50);

  // Find previous and next articles for bottom navigation
  const currentIndex = allPosts.findIndex((p) => p.slug === slug);
  const prevPost = currentIndex < allPosts.length - 1 ? allPosts[currentIndex + 1] : null;
  const nextPost = currentIndex > 0 ? allPosts[currentIndex - 1] : null;

  // Sanitize MDX content: if content begins with the hero image, strip it to prevent duplicate hero images
  let sanitizedContent = content;
  if (meta.image) {
    sanitizedContent = sanitizedContent.replace(
      /^\s*!\[[^\]]*\]\([^)]+\)\s*(?:\r?\n\s*_[^_]+_\s*)?/i,
      ''
    );
  }

  // Google E-E-A-T Person & BlogPosting Schema
  const jsonLdSchema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: meta.title,
    description: meta.description,
    image: meta.image
      ? (meta.image.startsWith('http') ? meta.image : `https://analyzeserp.com${meta.image}`)
      : 'https://analyzeserp.com/og-image.jpg',
    datePublished: meta.date,
    dateModified: meta.lastModified || meta.date,
    author: {
      '@type': 'Person',
      '@id': 'https://analyzeserp.com/#founder',
      name: meta.author,
      jobTitle: meta.authorRole,
      url: 'https://analyzeserp.com/about',
      sameAs: [meta.authorTwitter, meta.authorLinkedin].filter(Boolean),
    },
    publisher: {
      '@type': 'Organization',
      '@id': 'https://analyzeserp.com/#organization',
      name: 'AnalyzeSERP',
      url: 'https://analyzeserp.com',
      logo: {
        '@type': 'ImageObject',
        '@id': 'https://analyzeserp.com/#logo',
        url: 'https://analyzeserp.com/logo.svg',
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://analyzeserp.com/blog/${slug}`,
    },
  };

  const detectedFaqs = extractFaqsFromMarkdown(sanitizedContent);
  const faqJsonLdSchema =
    detectedFaqs.length >= 2
      ? {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: detectedFaqs.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        }
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-main)] text-slate-900 dark:text-gray-100 selection:bg-emerald-500 selection:text-black transition-colors duration-200">
      {/* Viewport Reading Progress Bar & Privacy-Safe Analytics Tracker */}
      <ReadingProgressBar />
      <BlogAnalyticsTracker slug={slug} disabled={Boolean(isUnpublishedPreview)} />

      {/* Structured Schema */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdSchema) }}
      />
      {faqJsonLdSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLdSchema) }}
        />
      )}

      <Navbar />

      {isUnpublishedPreview && (
        <div
          role="status"
          className="w-full py-2.5 px-4 bg-amber-500/15 border-b border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium"
        >
          <div className="max-w-[1380px] mx-auto flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Admin Preview Mode ({meta.status?.toUpperCase()}):</strong> This article is not publicly visible yet and carries <code className="font-mono">noindex</code>.
            </span>
            <Link href="/admin" className="font-bold underline hover:opacity-80">
              Back to Admin Blog Studio
            </Link>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 xl:px-12 py-6 sm:py-10 space-y-8 sm:space-y-12">
        {/* Navigation Breadcrumbs */}
        <nav aria-label="Breadcrumbs" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Link
            href="/"
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            Home
          </Link>
          <ChevronRight className="size-3.5 text-slate-400 dark:text-slate-600" />
          <Link
            href="/blog"
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
          >
            Blog
          </Link>
          <ChevronRight className="size-3.5 text-slate-400 dark:text-slate-600" />
          <Link
            href={`/blog?category=${encodeURIComponent(meta.category)}`}
            rel="nofollow"
            className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            {meta.category}
          </Link>
          <ChevronRight className="size-3.5 text-slate-400 dark:text-slate-600 hidden sm:inline" />
          <span className="text-slate-700 dark:text-slate-300 font-medium truncate max-w-sm hidden sm:inline">
            {meta.title}
          </span>
        </nav>

        {/* Article Header */}
        <header className="space-y-6 max-w-5xl">
          {/* Metadata Badges */}
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <Link
              href={`/blog?category=${encodeURIComponent(meta.category)}`}
              rel="nofollow"
              className="px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 font-bold uppercase tracking-wider text-[10px] hover:bg-emerald-500/20 transition-colors"
            >
              {meta.category}
            </Link>
            <span className="flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <Clock className="size-3.5 text-emerald-500" />
              <span>{meta.readingTimeMinutes} min read</span>
            </span>
            {showViewsBadge && (
              <>
                <span className="text-slate-300 dark:text-slate-700">•</span>
                <span className="flex items-center gap-1 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <Eye className="size-3.5 text-emerald-500" />
                  <span>{postStats.views_count.toLocaleString()} views</span>
                </span>
              </>
            )}
            <span className="text-slate-300 dark:text-slate-700">•</span>
            <span className="flex items-center gap-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              <Calendar className="size-3.5" />
              <span>Published {meta.date}</span>
            </span>
            <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">•</span>
            <span className="hidden sm:flex items-center gap-1 text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
              <CheckCircle2 className="size-3.5" />
              <span>2026 Strategy</span>
            </span>
          </div>

          {/* Article Title */}
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.18] text-balance max-w-4xl">
            {meta.title}
          </h1>

          {/* Article Summary Lead */}
          <p className="text-lg sm:text-xl text-slate-600 dark:text-slate-300 leading-relaxed font-normal text-pretty max-w-3xl">
            {meta.description}
          </p>

          {/* Author Block & 1-Click Social Sharing Dock */}
          <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-4xl">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-full bg-emerald-500 text-slate-950 font-extrabold text-sm flex items-center justify-center shadow-xs">
                SY
              </div>
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <span>{meta.author}</span>
                  <span title="Verified Author">
                    <ShieldCheck className="size-3.5 text-emerald-500" />
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {meta.authorRole}
                </div>
              </div>
            </div>

            {/* Social Share & Copy Link Dock */}
            <BlogShareDock title={meta.title} slug={slug} />
          </div>
        </header>

        {/* Mobile Accordion Drawer Table of Contents */}
        <BlogTableOfContents toc={toc} variant="mobile-drawer" />

        {/* Dual-Column Desktop Content Section: CSS Grid guarantees equal column heights so sticky runway works 100% reliably */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px] gap-10 lg:gap-12 xl:gap-16">
          {/* Main Reading Column (Calibrated 68-72 char prose, up to 840px) */}
          <div className="w-full min-w-0 max-w-full">
            {/* Featured Editorial Cover Image: Proportional to reading column, flanked by sidebar with zero empty space */}
            {meta.image && (
              <div className="w-full rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/10 shadow-sm bg-slate-100 dark:bg-slate-900 mb-8 aspect-[16/9] sm:aspect-[21/10] max-h-[360px] relative">
                {meta.image.startsWith('/api/media/') || meta.image.startsWith('/uploads/') ? (
                  <img
                    src={meta.image}
                    alt={meta.imageAlt || meta.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Image
                    src={meta.image}
                    alt={meta.imageAlt || meta.title}
                    fill
                    priority
                    sizes="(max-width: 768px) 100vw, (max-width: 1200px) 70vw, 840px"
                    className="object-cover"
                  />
                )}
              </div>
            )}

            <article className="text-slate-800 dark:text-slate-200">
              <BlogMdxRenderer content={sanitizedContent} />
            </article>

            {/* Reader Sentiment & Feedback Widget */}
            <ArticleFeedback slug={slug} disabled={Boolean(isUnpublishedPreview)} />

            {/* Article End Social Share Reminder */}
            <div className="my-8 p-5 rounded-2xl glass-panel border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  Did you find this guide actionable?
                </span>
                <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                  Share it with fellow SEOs or bookmark it for your next audit.
                </p>
              </div>
              <BlogShareDock title={meta.title} slug={slug} />
            </div>

            {/* Previous & Next Article Navigation Cards */}
            <BlogArticleNavigation prevPost={prevPost} nextPost={nextPost} />

            {/* E-E-A-T Author Bio Card */}
            <AuthorBio
              author={meta.author}
              role={meta.authorRole}
              twitter={meta.authorTwitter}
              linkedin={meta.authorLinkedin}
            />
          </div>

          {/* Desktop Sidebar: Grid column stretches to full article height, allowing inner sticky TOC to pin */}
          <aside className="hidden lg:block w-full">
            {/* Compact Tool Conversion Mini-Card (Scrolls naturally with content) */}
            <div className="glass-panel p-6 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 space-y-3 shadow-xs mb-6">
              <div className="flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                <Sparkles className="size-3.5 text-emerald-500" />
                <span>Free Audit Engine</span>
              </div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                Put This Guide Into Practice On Your Site
              </h4>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed text-pretty">
                Run a multi-URL competitor comparison in 30 seconds. Zero signup needed.
              </p>
              <Link
                href="/#hero-audit-dock"
                className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs transition-all shadow-xs active:scale-95"
              >
                <span>Launch Competitor Audit</span>
                <ArrowUpRight className="size-3.5" />
              </Link>
            </div>

            {/* Desktop Sticky Table of Contents (Sticks smoothly to top-28 as user reads) */}
            <div className="sticky top-28 z-20 glass-panel p-6 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xs">
              <BlogTableOfContents toc={toc} variant="desktop-sticky" />
            </div>
          </aside>
        </div>

        {/* Related Blog Posts / Next Up */}
        <RelatedBlogPosts
          currentSlug={slug}
          currentCategory={meta.category}
          allPosts={allPosts}
        />
      </main>

      <Footer />
    </div>
  );
}
