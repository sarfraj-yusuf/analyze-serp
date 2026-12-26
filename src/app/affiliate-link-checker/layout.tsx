import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free Affiliate Link Checker & Sponsored Tag Tester',
  description:
    'Check and audit outbound or cloaked affiliate links (Amazon, CJ, ShareASale, Impact). Verify Google rel="sponsored" & rel="nofollow" compliance and spot untagged links free.',
  alternates: {
    canonical: 'https://analyzeserp.com/affiliate-link-checker',
  },
  openGraph: {
    title: 'Free Affiliate Link Checker & Sponsored Tag Tester | AnalyzeSERP',
    description:
      'Check and audit outbound or cloaked affiliate links (Amazon, CJ, ShareASale, Impact), verify Google rel="sponsored" & rel="nofollow" compliance, and spot untagged links.',
    url: 'https://analyzeserp.com/affiliate-link-checker',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'Affiliate Link Checker | AnalyzeSERP',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Free Affiliate Link Checker & Sponsored Tag Tester | AnalyzeSERP',
    description:
      'Check and audit outbound or cloaked affiliate links and verify Google rel="sponsored" & rel="nofollow" compliance.',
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
        name: 'Affiliate Link Checker',
        item: 'https://analyzeserp.com/affiliate-link-checker',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'AnalyzeSERP Free Affiliate Link Checker & Sponsored Tag Tester',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    url: 'https://analyzeserp.com/affiliate-link-checker',
    description:
      'Free affiliate link checker that detects Amazon Associates, ShareASale, Impact, CJ, and cloaked /go/ affiliate links and audits rel="sponsored" and rel="nofollow" compliance.',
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
        name: 'What is an affiliate link checker tool?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'An affiliate link checker tool is a specialized SEO auditor that scans webpage HTML to identify outbound commercial links, detect affiliate network parameters (Amazon, ShareASale, CJ, Impact), and verify rel="sponsored" and rel="nofollow" compliance.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the difference between rel="sponsored", rel="nofollow", and rel="ugc"?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'rel="sponsored" is explicitly designed for commercial and affiliate links; rel="nofollow" is for general un-endorsed external links; and rel="ugc" is for user-generated content like blog comments and forum posts.',
        },
      },
      {
        '@type': 'Question',
        name: 'Will untagged affiliate links cause a Google manual penalty?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: "Yes. Google's Link Spam policy considers untagged affiliate links as paid link violations. Sites failing to use rel=\"sponsored\" risk losing organic search visibility or receiving manual link action warnings in Search Console.",
        },
      },
      {
        '@type': 'Question',
        name: 'Does Google require rel="sponsored" for Amazon Associates links?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes. Google explicitly states that all affiliate program links—including Amazon Associates links—must be qualified with rel="sponsored" or rel="nofollow".',
        },
      },
      {
        '@type': 'Question',
        name: 'How many outbound links are considered excessive per page?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'There is no hard numerical limit, but having dozens of untagged commercial outbound links relative to your word count creates a spam footprint. Aim to keep outbound commercial links natural and fully labeled.',
        },
      },
    ],
  },
];

export default function AffiliateLinkCheckerLayout({ children }: { children: React.ReactNode }) {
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
