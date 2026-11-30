import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free Redirect Checker & 301/302 Chain Tracer',
  description:
    'Free HTTP redirect checker & chain tracer. Inspect 301 vs 302 status codes, detect redirect loops, measure per-hop latency, and export JSON or Markdown reports.',
  alternates: {
    canonical: 'https://analyzeserp.com/redirect-checker',
  },
  openGraph: {
    title: 'Free Redirect Checker & 301/302 Chain Tracer | AnalyzeSERP',
    description:
      'Free HTTP redirect checker & chain tracer. Inspect 301 vs 302 status codes, detect redirect loops, measure per-hop latency, and export JSON or Markdown reports.',
    url: 'https://analyzeserp.com/redirect-checker',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Free Redirect Checker & 301/302 Chain Tracer | AnalyzeSERP',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Free Redirect Checker & 301/302 Chain Tracer | AnalyzeSERP',
    description:
      'Free HTTP redirect checker & chain tracer. Inspect 301 vs 302 status codes, detect redirect loops, and export JSON or Markdown reports.',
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
        name: 'Redirect Checker',
        item: 'https://analyzeserp.com/redirect-checker',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'AnalyzeSERP 301/302 HTTP Redirect Chain Checker',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    url: 'https://analyzeserp.com/redirect-checker',
    description:
      'Free HTTP redirect chain tracer that detects 301, 302, 307, and 308 status codes, infinite redirect loops, per-hop latency, and exports JSON/Markdown reports.',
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
        name: 'What is a redirect checker tool?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A redirect checker tool is a technical SEO utility that traces HTTP response headers (Location), identifies status codes (301, 302, 307, 308, 404), measures latency per hop, and detects redirect chains or loops.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the difference between a 301 Permanent Redirect and a 302 Temporary Redirect?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A 301 redirect signals a permanent move and transfers PageRank link equity to the destination URL. A 302 redirect indicates a temporary move, which may cause Google not to consolidate search rankings.',
        },
      },
      {
        '@type': 'Question',
        name: 'Why are redirect chains harmful for SEO and crawling budget?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Redirect chains add unnecessary latency (100ms–500ms per hop) and waste Googlebot crawl budget. Long chains can cause crawlers to abandon request processing.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is a redirect loop (ERR_TOO_MANY_REDIRECTS)?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A redirect loop occurs when two or more URLs continuously redirect to each other in a circular chain, causing browsers to display an error and blocking user access.',
        },
      },
      {
        '@type': 'Question',
        name: 'How many redirect hops will Googlebot follow before dropping the request?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Googlebot typically follows up to 5 consecutive redirect hops. Beyond 5 hops, Googlebot treats the request as a crawl error and drops the destination page.',
        },
      },
    ],
  },
];

export default function RedirectCheckerLayout({ children }: { children: React.ReactNode }) {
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
