import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free Internal Link Checker & Anchor Text Mapper',
  description:
    'Scan any live URL to check internal links, anchor text distribution, and over-optimization risks. Free internal link analyzer & hub mapper for SEO.',
  alternates: {
    canonical: 'https://analyzeserp.com/internal-link-mapper',
  },
  openGraph: {
    title: 'Free Internal Link Checker & Anchor Text Mapper | AnalyzeSERP',
    description:
      'Scan any live URL to check internal links, anchor text distribution, and over-optimization risks. Free internal link analyzer & hub mapper for SEO.',
    url: 'https://analyzeserp.com/internal-link-mapper',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Free Internal Link Checker & Anchor Text Mapper | AnalyzeSERP',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@analyzeserp',
    creator: '@sarfrajyusuf',
    title: 'Free Internal Link Checker & Anchor Text Mapper | AnalyzeSERP',
    description:
      'Scan any live URL to check internal links, anchor text distribution, and over-optimization risks free.',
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
        name: 'Internal Link Topology Mapper',
        item: 'https://analyzeserp.com/internal-link-mapper',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    '@id': 'https://analyzeserp.com/internal-link-mapper#app',
    name: 'Internal Link Topology Mapper & PageRank Silo Analyzer',
    url: 'https://analyzeserp.com/internal-link-mapper',
    description:
      'Map internal link architecture, destination target hubs, and 5-tier anchor text distribution.',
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
        name: 'What is Internal Linking Topology in SEO?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Internal Linking Topology is the structural graph of how pages on a website link to one another. Search engine crawlers (like Googlebot) use this topology to discover new content, determine topical clusters (Hub-and-Spoke model), and distribute PageRank authority to high-converting money pages.',
        },
      },
      {
        '@type': 'Question',
        name: 'What are the 5 anchor text categories and why do they matter?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'We categorize anchors into Exact Match (target keyword), Partial/Semantic Match (keyword variations), Branded (company name), Generic (e.g. "click here", "read more"), and Naked URL. Google algorithms evaluate anchor diversity to spot artificial manipulation. If exact match anchors exceed 35%, pages risk search quality penalties.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is a Destination Hub in internal link architecture?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A Destination Hub (or Pillar Page) is an important target URL on your domain that receives multiple contextual internal links from supporting subtopic articles (spokes). Concentrating internal links on key hubs signals to Google that the page is an authoritative cornerstone resource.',
        },
      },
      {
        '@type': 'Question',
        name: 'How does internal link density affect organic rankings?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A healthy internal link density is typically 3 to 8 internal links per 1,000 words. Too few internal links can starve key pages of discovery and internal PageRank flow, while too many links (> 25 per 1,000 words) dilutes the link equity passed to each target page. (This analyzer scans links on a single page URL.)',
        },
      },
    ],
  },
];

export default function InternalLinkMapperLayout({ children }: { children: React.ReactNode }) {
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
