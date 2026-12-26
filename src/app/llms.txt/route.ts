import { NextResponse } from 'next/server';
import { getAllBlogPosts } from '@/lib/blog';

export const revalidate = 60;

const BASE_URL = 'https://analyzeserp.com';

interface LlmsLink {
  title: string;
  path: string;
  description: string;
}

const CORE_TOOLS: LlmsLink[] = [
  {
    title: 'Competitor SEO Audit Tool',
    path: '/',
    description:
      'Run a free competitor SEO audit to compare titles, meta tags, headings, keywords, links, and technical SEO.',
  },
  {
    title: 'SERP Audit Workspace',
    path: '/audit',
    description:
      'Dedicated multi-URL audit workspace for side-by-side SEO comparison and reporting.',
  },
  {
    title: 'Featured Snippet Optimizer',
    path: '/featured-snippet-optimizer',
    description:
      'Structure and optimize content for Google Featured Snippets and People Also Ask boxes.',
  },
  {
    title: 'SERP Snippet Preview',
    path: '/serp-snippet-preview',
    description:
      'Preview and refine how page titles, meta descriptions, and URLs appear in Google search results.',
  },
  {
    title: 'SERP Simulator',
    path: '/serp-simulator',
    description:
      'Simulate desktop and mobile search result snippets with pixel-width and truncation checks.',
  },
  {
    title: 'Technical Health Checker',
    path: '/technical-health',
    description:
      'Inspect crawlability, canonical tags, robots directives, indexability, and technical SEO signals.',
  },
  {
    title: 'Site Speed Checker',
    path: '/site-speed-checker',
    description:
      'Analyze Core Web Vitals, page load performance, and speed optimization opportunities.',
  },
  {
    title: 'Internal Link Mapper',
    path: '/internal-link-mapper',
    description:
      'Evaluate single-page internal linking structure, destination hubs, and anchor text distribution.',
  },
  {
    title: 'Link Inspector',
    path: '/link-inspector',
    description:
      'Inspect outbound, inbound, nofollow, and broken links on any webpage.',
  },
  {
    title: 'Redirect Checker',
    path: '/redirect-checker',
    description:
      'Trace HTTP redirect chains, status codes (301, 302, 307, 308), and final destination URLs.',
  },
  {
    title: 'Affiliate Link Checker',
    path: '/affiliate-link-checker',
    description:
      'Audit affiliate links, rel="sponsored" attributes, and redirect paths for compliance.',
  },
  {
    title: 'Readability Analyzer',
    path: '/readability',
    description:
      'Check content readability scores, sentence complexity, and grade-level clarity.',
  },
  {
    title: 'Contrast Checker',
    path: '/contrast-checker',
    description:
      'Verify WCAG color contrast ratios for accessible typography and UI elements.',
  },
  {
    title: 'Content Scratchpad',
    path: '/content-scratchpad',
    description:
      'Draft and optimize SEO copy with live word count, heading structure, and keyword checks.',
  },
  {
    title: 'PDF SEO Reports',
    path: '/pdf-reports',
    description:
      'Generate and export clean, shareable SEO audit reports in PDF format.',
  },
];

const SITE_PAGES: LlmsLink[] = [
  {
    title: 'Blog',
    path: '/blog',
    description: 'Guides, playbooks, and insights on technical SEO, SERP analysis, and content optimization.',
  },
  {
    title: 'Changelog',
    path: '/changelog',
    description: 'Latest product updates, new SEO tools, and platform improvements.',
  },
  {
    title: 'About',
    path: '/about',
    description: 'Learn about AnalyzeSERP and its mission to provide free, accessible SEO tools.',
  },
  {
    title: 'Contact',
    path: '/contact',
    description: 'Get in touch with the AnalyzeSERP team for support or feedback.',
  },
  {
    title: 'Privacy Policy',
    path: '/privacy',
    description: 'How AnalyzeSERP handles data, privacy, and user information.',
  },
  {
    title: 'Terms of Service',
    path: '/terms',
    description: 'Terms and conditions for using AnalyzeSERP.',
  },
];

function formatLinks(links: LlmsLink[]): string {
  return links
    .map((item) => `- [${item.title}](${BASE_URL}${item.path}): ${item.description}`)
    .join('\n');
}

export async function GET() {
  const showPricing = process.env.NEXT_PUBLIC_SHOW_PRICING === 'true';

  let blogPosts: Awaited<ReturnType<typeof getAllBlogPosts>> = [];
  try {
    blogPosts = await getAllBlogPosts();
  } catch (error) {
    console.error('[llms.txt] Failed to load blog posts:', error);
  }

  const infoPages: LlmsLink[] = showPricing
    ? [
        {
          title: 'Pricing',
          path: '/pricing',
          description: 'Plans and usage details for AnalyzeSERP.',
        },
        ...SITE_PAGES,
      ]
    : SITE_PAGES;

  const sections: string[] = [
    '# AnalyzeSERP',
    '',
    '> Free competitor SEO audit and technical SEO toolkit. Compare titles, meta tags, headings, keywords, links, Core Web Vitals, and SERP snippets instantly with no signup required.',
    '',
    '## SEO Tools',
    '',
    formatLinks(CORE_TOOLS),
  ];

  if (blogPosts.length > 0) {
    const blogLines = blogPosts
      .slice(0, 25)
      .map((post) => {
        const desc = post.description?.trim() || `${post.category} article on AnalyzeSERP.`;
        return `- [${post.title}](${BASE_URL}/blog/${post.slug}): ${desc}`;
      })
      .join('\n');

    sections.push('', '## Latest Blog Articles', '', blogLines);
  }

  sections.push(
    '',
    '## Site & Resources',
    '',
    formatLinks(infoPages),
    '',
    '## Contact',
    '',
    '- [Technical Support](mailto:support@analyzeserp.com): Technical support, crawler issues, and general inquiries.',
    '- [Agency & White-Label Partnerships](mailto:agency@analyzeserp.com): Agency collaborations, custom white-label features, and partnerships.',
    '- [Security](mailto:security@analyzeserp.com): Responsible vulnerability disclosure and security inquiries.',
    `- [Contact Page](${BASE_URL}/contact): Web contact form and support FAQs.`,
    '',
    '## Feeds & Crawling',
    '',
    `- [Sitemap](${BASE_URL}/sitemap.xml): XML sitemap of all public pages and blog posts.`,
    `- [RSS Feed](${BASE_URL}/rss.xml): RSS feed of AnalyzeSERP blog articles.`,
    `- [Robots.txt](${BASE_URL}/robots.txt): Crawler directives for search engines and bots.`,
    `- [Security.txt](${BASE_URL}/.well-known/security.txt): RFC 9116 machine-readable security contact file.`,
    ''
  );

  return new NextResponse(sections.join('\n'), {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=18000',
    },
  });
}
