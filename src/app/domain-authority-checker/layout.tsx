import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free Bulk Domain Authority & Trend Checker (Open PageRank)',
  description:
    'Check spam-filtered Open PageRank (0-10), referring domains, global rank, subdomain scores, and 12-month authority momentum for up to 25 domains at once.',
  alternates: {
    canonical: 'https://analyzeserp.com/domain-authority-checker',
  },
  openGraph: {
    title: 'Free Bulk Domain Authority & Trend Checker | AnalyzeSERP',
    description:
      'Analyze Open PageRank scores, referring domains, subdomain host strength, and 6m/12m momentum trends across up to 25 competitors simultaneously.',
    url: 'https://analyzeserp.com/domain-authority-checker',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Free Bulk Domain Authority & Trend Checker | AnalyzeSERP',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Free Bulk Domain Authority & Trend Checker | AnalyzeSERP',
    description:
      'Check Open PageRank (0-10), referring domains, global rank, and 12-month authority trends for up to 25 domains in one click.',
    images: ['/og-image.jpg'],
  },
};

const toolSchemas = [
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
        name: 'Free SEO Tools',
        item: 'https://analyzeserp.com/tools',
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: 'Bulk Domain Authority Checker',
        item: 'https://analyzeserp.com/domain-authority-checker',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'AnalyzeSERP Bulk Domain Authority & Trend Checker',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    url: 'https://analyzeserp.com/domain-authority-checker',
    description:
      'Free bulk Open PageRank domain authority checker measuring 0-10 cPR authority scores, referring domains, global rank, subdomain metrics, and 12-month historical trends.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'What is Open PageRank (cPR) and how does it compare to Moz DA or Ahrefs DR?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Open PageRank is an open-source, spam-filtered domain authority metric on a logarithmic 0 to 10 scale built from CommonCrawl web graph link data. Unlike proprietary metrics such as Moz DA or Ahrefs DR (0-100), Open PageRank scores are logarithmic: moving from 4.0 to 5.0 requires substantially more authoritative referring domains than moving from 2.0 to 3.0.',
        },
      },
      {
        '@type': 'Question',
        name: 'Why do subdomains like blog.example.com sometimes show a different score?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'When a subdomain has sufficient independent backlinks in the crawl graph, Keywords Everywhere returns host-level Open PageRank and referring host counts. Otherwise, the checker evaluates the root domain authority while clearly labeling whether the score is host-specific or root-inherited.',
        },
      },
      {
        '@type': 'Question',
        name: 'How is 6-month and 12-month authority momentum calculated?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Our engine compares the latest monthly Open PageRank snapshot against historical checkpoints 6 months and 12 months earlier. Changes of +0.15 or more are flagged as Rising authority, -0.15 or lower as Declining, and smaller movements as Stable.',
        },
      },
      {
        '@type': 'Question',
        name: 'How many domains can I check at once and are cached domains counted toward daily limits?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'You can inspect up to 25 unique domains or full URLs per batch. Repeated checks of domains cached within the last 7 days consume zero daily uncached quota.',
        },
      },
      {
        '@type': 'Question',
        name: 'Can I beat a competitor with higher domain authority?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes, especially when the PageRank gap is within 1.0 to 1.5 points or when top results have weak search intent alignment. Select up to 4 domains from your results and click through to our Competitor SERP Audit to inspect missing keywords, heading depth, and content gaps.',
        },
      },
    ],
  },
];

export default function DomainAuthorityCheckerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(toolSchemas) }}
      />
      {children}
    </>
  );
}
