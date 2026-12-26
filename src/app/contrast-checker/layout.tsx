import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free WCAG 2.2 Color Contrast Checker & Ratio Calculator',
  description:
    'Check color contrast ratio instantly against WCAG 2.2 & 2.1 AA (4.5:1) and AAA (7.0:1) standards. Test hex/RGB pairs or audit any live website URL free.',
  alternates: {
    canonical: 'https://analyzeserp.com/contrast-checker',
  },
  openGraph: {
    title: 'Free WCAG 2.2 Color Contrast Checker & Ratio Calculator | AnalyzeSERP',
    description:
      'Check color contrast ratio instantly against WCAG 2.2 & 2.1 AA (4.5:1) and AAA (7.0:1) standards or audit any live website URL free.',
    url: 'https://analyzeserp.com/contrast-checker',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'AnalyzeSERP Color Contrast Checker',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@analyzeserp',
    creator: '@sarfrajyusuf',
    title: 'Free WCAG 2.2 Color Contrast Checker & Ratio Calculator | AnalyzeSERP',
    description:
      'Check text color contrast ratios against WCAG 2.2 & 2.1 AA and AAA standards or audit any live website URL free.',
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
        name: 'Color Contrast Checker',
        item: 'https://analyzeserp.com/contrast-checker',
      },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'AnalyzeSERP WCAG 2.2 Color Contrast Checker & Ratio Calculator',
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Web',
    url: 'https://analyzeserp.com/contrast-checker',
    description:
      'Free WCAG 2.2 & 2.1 color contrast checker and ratio calculator with live foreground/background picker, auto-fix contrast suggestions, CSS copy, and live website URL contrast audit.',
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
        name: 'What is a color contrast checker tool?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'A color contrast checker tool measures the relative brightness between foreground text and background elements to determine whether a webpage meets W3C WCAG 2.1 visual accessibility standards.',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the minimum WCAG 2.1 AA contrast ratio for web text?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'WCAG 2.1 Level AA requires a minimum contrast ratio of 4.5:1 for standard body text and 3.0:1 for large text (18pt+ or 14pt bold+).',
        },
      },
      {
        '@type': 'Question',
        name: 'What is the difference between WCAG AA and WCAG AAA compliance?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Level AA is the standard legal and web benchmark (4.5:1 minimum). Level AAA is the enhanced gold standard (7.0:1 minimum) designed for high-contrast accessibility requirements.',
        },
      },
      {
        '@type': 'Question',
        name: 'Why does color contrast impact mobile usability and Google rankings?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Low color contrast makes text unreadable under bright sunlight on mobile devices, increasing bounce rates and degrading user engagement signals evaluated by search engines.',
        },
      },
      {
        '@type': 'Question',
        name: 'How is color contrast ratio mathematically calculated?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Color contrast ratio is calculated using relative luminance values derived from sRGB color space components: Contrast Ratio = (L1 + 0.05) / (L2 + 0.05), ranging from 1:1 (identical colors) to 21:1 (black on white).',
        },
      },
    ],
  },
];

export default function ContrastCheckerLayout({ children }: { children: React.ReactNode }) {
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
