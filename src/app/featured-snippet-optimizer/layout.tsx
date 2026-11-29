import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Google Featured Snippet Optimizer & Generator',
  description:
    'Check, score, and generate Google Position 0 featured snippets (40–58 word paragraphs, lists, and HTML tables) with live SERP previews.',
  alternates: {
    canonical: 'https://analyzeserp.com/featured-snippet-optimizer',
  },
  openGraph: {
    title: 'Google Featured Snippet Optimizer & Generator | AnalyzeSERP',
    description:
      'Check, score, and generate Google Position 0 featured snippets (40–58 word paragraphs, lists, and HTML tables) with live SERP previews.',
    url: 'https://analyzeserp.com/featured-snippet-optimizer',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'AnalyzeSERP Google Featured Snippet Optimizer & Generator',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@analyzeserp',
    creator: '@sarfrajyusuf',
    title: 'Google Featured Snippet Optimizer & Generator | AnalyzeSERP',
    description:
      'Check, score, and generate Google Position 0 featured snippets (paragraphs, lists, and HTML tables) with live SERP previews.',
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
        name: 'Featured Snippet Optimizer',
        item: 'https://analyzeserp.com/featured-snippet-optimizer',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    '@id': 'https://analyzeserp.com/featured-snippet-optimizer#app',
    name: 'Google Featured Snippet Optimizer & Generator',
    url: 'https://analyzeserp.com/featured-snippet-optimizer',
    description:
      'Check, score, and generate Google Position 0 featured snippets (40–58 word paragraphs, lists, and HTML tables) with live SERP previews.',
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
        name: 'What is a Google Featured Snippet (Position 0)?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A Featured Snippet is a highlighted search result that appears at the very top of Google\'s organic search results page (Position 0). It extracts an excerpt from a webpage to answer the user\'s query immediately, capturing over 35% of total organic search clicks.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is "Snippet Bait" and how does it work?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Snippet Bait is a block of content placed near the top of an article specifically formatted for Google\'s extraction algorithms. For paragraph queries, it is typically a 40–58 word concise definition placed under an H2 question heading. For step-by-step queries, it is a 5–8 item numbered list.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the optimal word count for a paragraph featured snippet?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Google\'s paragraph snippet box fits approximately 40 to 58 words (roughly 250 to 300 characters). Content shorter than 32 words is often rejected as too brief, while text exceeding 60 words risks awkward cut-offs or truncation.',
        },
      },
      {
        '@type': 'Question',
        name: 'Do I need to rank #1 on Google to win a featured snippet?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'No. According to Ahrefs and Google Search Central data, roughly 70% of featured snippets are awarded to pages ranking anywhere between Positions #2 and #5 on Page 1. Having superior formatting and inverted-pyramid syntax allows you to steal Position 0 from the #1 result.',
        },
      },
      {
        '@type': 'Question',
        name: 'Why does introductory conversational filler prevent winning snippets?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Phrases like "in today\'s fast-paced world", "in this guide", or "have you ever wondered" push the direct answer down. Google\'s NLP algorithms prioritize pages that deliver the core factual answer immediately in the first sentence.',
        },
      },
    ],
  },
];

export default function FeaturedSnippetLayout({ children }: { children: React.ReactNode }) {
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
