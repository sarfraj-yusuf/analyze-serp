import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Google SERP Snippet Preview & Pixel Checker',
  description:
    'Preview Google Desktop & Mobile SERP snippets, fetch live URL meta tags, check 600px title & 920px meta description limits, and test Open Graph social cards free.',
  alternates: {
    canonical: 'https://analyzeserp.com/serp-snippet-preview',
  },
  openGraph: {
    title: 'Google SERP Snippet Preview & Pixel Checker | AnalyzeSERP',
    description:
      'Preview Google Desktop & Mobile SERP snippets, fetch live URL meta tags, check 600px title & 920px meta description limits, and test Open Graph social cards free.',
    url: 'https://analyzeserp.com/serp-snippet-preview',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'AnalyzeSERP Google SERP Snippet Preview & Meta Tag Length Checker',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@analyzeserp',
    creator: '@sarfrajyusuf',
    title: 'Google SERP Snippet Preview & Pixel Checker | AnalyzeSERP',
    description:
      'Fetch live URL meta tags, measure 600px title pixel width, and preview Google & Open Graph cards in real time.',
    images: ['/og-image.jpg'],
  },
};

const breadcrumbSchema = {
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
      name: 'Google SERP Snippet Preview',
      item: 'https://analyzeserp.com/serp-snippet-preview',
    },
  ],
};

const softwareAppSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'AnalyzeSERP Google SERP Snippet Preview & Pixel Checker',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Web',
  url: 'https://analyzeserp.com/serp-snippet-preview',
  description:
    'Free Google SERP simulator and meta tag length checker with real-time canvas pixel measurement, live URL metadata fetching, keyword highlighting, and Open Graph card previews.',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD',
  },
};

const faqSchema = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: [
    {
      '@type': 'Question',
      name: 'What is a Google SERP snippet preview tool?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'A Google SERP snippet preview tool (or Google SERP simulator) lets you test how your title tag, meta description, and URL breadcrumb will look on Google Desktop and Mobile search results before publishing.',
      },
    },
    {
      '@type': 'Question',
      name: 'What is the exact title tag pixel width limit for Google?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Google limits title tag display width to 600 pixels on Desktop search results and around 580 pixels on Mobile devices. Titles exceeding this pixel width are truncated with an ellipsis (...).',
      },
    },
    {
      '@type': 'Question',
      name: 'Can I fetch and preview meta tags from a live URL?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Yes. Paste any live page URL into the Target Page URL field and click Fetch Meta to automatically load its current title tag, meta description, and Open Graph image for editing.',
      },
    },
    {
      '@type': 'Question',
      name: 'Why does Google rewrite meta descriptions and title tags?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Google may dynamically rewrite meta descriptions or titles when custom metadata does not match the search query, is truncated, or is missing/repetitive.',
      },
    },
    {
      '@type': 'Question',
      name: 'Do meta descriptions directly impact Google search rankings?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Meta descriptions are not a direct ranking factor, but a clear, keyword-relevant snippet improves organic Click-Through Rate (CTR) and prevents awkward mid-sentence truncation.',
      },
    },
  ],
};

export default function SerpSnippetPreviewLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareAppSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      {children}
    </>
  );
}
