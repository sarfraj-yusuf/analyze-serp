import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free SEO Content Editor & Writing Assistant',
  description:
    'Free SEO content editor and writing assistant. Track focus and custom keywords, check word count and readability, and export clean HTML or Markdown.',
  alternates: {
    canonical: 'https://analyzeserp.com/content-scratchpad',
  },
  openGraph: {
    title: 'Free SEO Content Editor & Writing Assistant | AnalyzeSERP',
    description:
      'Free SEO content editor and writing assistant. Track focus and custom keywords, check word count and readability, and export clean HTML or Markdown.',
    url: 'https://analyzeserp.com/content-scratchpad',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'AnalyzeSERP Free SEO Content Editor & Writing Assistant',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@analyzeserp',
    creator: '@sarfrajyusuf',
    title: 'Free SEO Content Editor & Writing Assistant | AnalyzeSERP',
    description:
      'Free SEO content editor and writing assistant. Track focus and custom keywords, check readability, and export clean HTML or Markdown.',
    images: ['/og-image.jpg'],
  },
};

const toolSchema = [
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: 'https://analyzeserp.com',
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Live SEO Content Scratchpad',
        item: 'https://analyzeserp.com/content-scratchpad',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    '@id': 'https://analyzeserp.com/content-scratchpad#app',
    name: 'AnalyzeSERP Free SEO Content Editor & Writing Assistant',
    url: 'https://analyzeserp.com/content-scratchpad',
    description:
      'Free SEO content editor and writing assistant with real-time content score, custom keyword checklist, readability checks, and HTML/Markdown export.',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'All',
    isPartOf: {
      '@id': 'https://analyzeserp.com/#webapp',
    },
    provider: {
      '@id': 'https://analyzeserp.com/#organization',
    },
    offers: {
      '@type': 'Offer',
      price: '0.00',
      priceCurrency: 'USD',
      availability: 'https://schema.org/InStock',
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'How does the Real-Time Content Scratchpad calculate the Content Score?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'The 0–100% Content Score is evaluated across 5 weighted ranking factors: Keyword Coverage (35%), Focus Keyword Placement in Title, H1, First 100 Words, and H2 (25%), Word Count Benchmark vs Ranking Competitors (20%), Heading Structure & Hierarchy (10%), and Flesch Reading Ease & Paragraph Length (10%).',
        },
      },
      {
        '@type': 'Question',
        name: 'Does using this Scratchpad upload my article text to external servers?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No. The lexical tokenizer and keyword occurrence engine run 100% locally in your browser memory (sub-millisecond latency). Your drafts are auto-saved in your browser localStorage and are never sent to third-party databases unless you explicitly trigger the optional AI Writing Assistant.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the recommended keyword frequency for primary and secondary keywords?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Modern search engines prioritize natural language, topical depth, and search intent over rigid keyword density percentages. Rather than repeating terms artificially, ensure your focus keyword appears naturally in key structural places (title, intro, headings) and weave in semantic terms without stuffing.',
        },
      },
      {
        '@type': 'Question',
        name: 'Can I export my content to WordPress, Notion, or Webflow?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. With one click, you can copy clean, semantic HTML (with properly formatted headings, paragraphs, and list tags) or clean GitHub-Flavored Markdown to paste directly into your CMS or publishing pipeline.',
        },
      },
    ],
  },
];

export default function ContentScratchpadLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(toolSchema) }}
      />
      {children}
    </>
  );
}
