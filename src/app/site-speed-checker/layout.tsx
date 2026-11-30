import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free Website Speed Test & Core Web Vitals Checker',
  description:
    'Free website speed test & Google PageSpeed checker. Test LCP, INP, CLS & TTFB, get Next.js/WordPress fix code, and export full JSON or Markdown reports.',
  alternates: {
    canonical: 'https://analyzeserp.com/site-speed-checker',
  },
  openGraph: {
    title: 'Free Website Speed Test & Core Web Vitals Checker | AnalyzeSERP',
    description:
      'Free website speed test & Google PageSpeed checker. Test LCP, INP, CLS & TTFB, get Next.js/WordPress fix code, and export full JSON or Markdown reports.',
    url: 'https://analyzeserp.com/site-speed-checker',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Free Website Speed Test & Core Web Vitals Checker | AnalyzeSERP',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Free Website Speed Test & Core Web Vitals Checker | AnalyzeSERP',
    description:
      'Free website speed test & Google PageSpeed checker with plain-English metrics, fix snippets, and 1-click JSON/Markdown export.',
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
        name: 'Site Speed Checker',
        item: 'https://analyzeserp.com/site-speed-checker',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'AnalyzeSERP Page Speed & Core Web Vitals Checker',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    url: 'https://analyzeserp.com/site-speed-checker',
    description:
      'Free Google PageSpeed Insights & Core Web Vitals checker with Lighthouse scores, CrUX field data, copyable fix guides, and JSON/Markdown report export.',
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
        name: 'What is a Google PageSpeed & Core Web Vitals checker tool?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A Core Web Vitals and site speed checker evaluates real-world loading speed (LCP), user responsiveness (INP), and visual stability (CLS) against Google Page Experience ranking thresholds.',
        },
      },
      {
        '@type': 'Question',
        name: 'What are the three official Google Core Web Vitals metrics (LCP, INP, CLS)?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'LCP (Largest Contentful Paint) measures loading speed (Good: <=2.5s), INP (Interaction to Next Paint) measures user input responsiveness (Good: <=200ms), and CLS (Cumulative Layout Shift) measures visual layout stability (Good: <=0.10).',
        },
      },
      {
        '@type': 'Question',
        name: 'What is Time to First Byte (TTFB) and why is under 200ms recommended?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'TTFB measures server response and network latency before HTML begins downloading. Maintaining a TTFB under 200ms (Good: <=200ms, Acceptable: 200-400ms, Poor: >600ms) ensures rapid browser rendering and prevents page abandonment.',
        },
      },
      {
        '@type': 'Question',
        name: 'How do render-blocking resources hurt page performance and how can they be fixed?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Render-blocking scripts and stylesheets in the HTML <head> force the browser parser to pause until they download. You can eliminate render-blocking by adding defer/async to scripts, moving non-critical widgets to next/script (afterInteractive), and using critical CSS.',
        },
      },
      {
        '@type': 'Question',
        name: 'Can I export or download my PageSpeed & Core Web Vitals report?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Unlike the standard Google PageSpeed web interface that only provides a share link, AnalyzeSERP lets you copy a clean Markdown summary or download full Markdown (.md) and raw JSON (.json) reports in 1 click for clients and developers.',
        },
      },
      {
        '@type': 'Question',
        name: 'How does page speed impact Google search rankings and mobile bounce rates?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Fast page speed reduces mobile bounce rates (by up to 32% as load time goes from 1s to 3s) and satisfies Google Page Experience ranking signals, directly improving organic search visibility.',
        },
      },
    ],
  },
];

export default function SiteSpeedCheckerLayout({ children }: { children: React.ReactNode }) {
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
