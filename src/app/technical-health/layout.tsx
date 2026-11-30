import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Technical SEO Audit & Health Inspector',
  description:
    'Audit server response time (TTFB), HTML payload size, DOM node depth, robots.txt, canonical tags, and SSL security. Free technical SEO health checker.',
  alternates: {
    canonical: 'https://analyzeserp.com/technical-health',
  },
  openGraph: {
    title: 'Technical SEO Audit & Health Inspector | AnalyzeSERP',
    description:
      'Audit server response time (TTFB), HTML payload size, DOM node depth, robots.txt, canonical tags, and SSL security. Free technical SEO health checker.',
    url: 'https://analyzeserp.com/technical-health',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'AnalyzeSERP Technical Health Inspector',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@analyzeserp',
    creator: '@sarfrajyusuf',
    title: 'Technical SEO Audit & Health Inspector | AnalyzeSERP',
    description:
      'Audit server response time (TTFB), HTML payload size, DOM node depth, robots.txt, canonical tags, and SSL security.',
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
        name: 'Technical Health Inspector',
        item: 'https://analyzeserp.com/technical-health',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'AnalyzeSERP Technical SEO Health & Speed Inspector',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    url: 'https://analyzeserp.com/technical-health',
    description:
      'Free technical SEO checker for TTFB latency, HTML payload size, DOM depth, SSL/HTTPS, canonical tags, and robots.txt crawlability.',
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
        name: 'What is a technical SEO audit tool?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A technical SEO audit tool evaluates website infrastructure elements (HTTPS, server response time, HTML payload size, DOM node depth, canonical tags, and robots directives) to ensure search engine crawlers can index your pages without performance bottlenecks.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is Time to First Byte (TTFB) and why does it impact Google crawling?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Time to First Byte (TTFB) is the measurement of server response latency. If your TTFB exceeds 600ms–1000ms, search engine crawlers like Googlebot may throttle their crawl rate across your domain to prevent server overload.',
        },
      },
      {
        '@type': 'Question',
        name: 'How does HTML document payload size affect page speed and mobile rankings?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'HTML payload size represents the raw uncompressed HTML file byte size. Keeping HTML payloads under 150KB ensures faster initial parsing and lower mobile memory consumption.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the maximum recommended DOM node count for mobile rendering?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Google Lighthouse recommends keeping total DOM nodes under 1,500 elements, with a maximum DOM depth of 32 nodes and no parent node having more than 60 child nodes.',
        },
      },
      {
        '@type': 'Question',
        name: 'Is HTTPS security mandatory for Google search indexing?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Secure Sockets Layer (SSL/TLS) encryption via HTTPS is a confirmed Google Search ranking signal and standard web security requirement.',
        },
      },
    ],
  },
];

export default function TechnicalHealthLayout({ children }: { children: React.ReactNode }) {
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
