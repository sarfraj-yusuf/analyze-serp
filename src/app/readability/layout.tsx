import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Readability Checker & Flesch Kincaid Calculator',
  description:
    'Free readability checker & Flesch-Kincaid grade level calculator. Detect passive voice, long sentences, complex words, and reading time in real time.',
  alternates: {
    canonical: 'https://analyzeserp.com/readability',
  },
  openGraph: {
    title: 'Readability Checker & Flesch Kincaid Calculator | AnalyzeSERP',
    description:
      'Free readability checker & Flesch-Kincaid grade level calculator. Detect passive voice, long sentences, complex words, and reading time in real time.',
    url: 'https://analyzeserp.com/readability',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'AnalyzeSERP Free Readability Checker & Flesch-Kincaid Calculator',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@analyzeserp',
    creator: '@sarfrajyusuf',
    title: 'Readability Checker & Flesch Kincaid Calculator | AnalyzeSERP',
    description:
      'Free Flesch-Kincaid readability calculator with passive voice, long sentence, and complex word detection.',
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
      name: 'Readability Calculator',
      item: 'https://analyzeserp.com/readability',
    },
  ],
};

const softwareAppSchema = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'AnalyzeSERP Readability Score & Flesch-Kincaid Checker',
  applicationCategory: 'UtilitiesApplication',
  operatingSystem: 'Web',
  url: 'https://analyzeserp.com/readability',
  description:
    'Free client-side Flesch-Kincaid readability analyzer with passive voice detection, long sentence highlights, and complex word identification.',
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
      name: 'What is a readability score checker tool?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'A readability score checker tool evaluates written content using statistical formulas like Flesch Reading Ease and Flesch-Kincaid Grade Level to measure sentence complexity, syllable distribution, and reading difficulty.',
      },
    },
    {
      '@type': 'Question',
      name: 'What is the Flesch Reading Ease score and how is it calculated?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'The Flesch Reading Ease score measures text accessibility on a 0–100 scale based on total words, total sentences, and total syllables. A score of 60 to 70 represents plain English suitable for web audiences.',
      },
    },
    {
      '@type': 'Question',
      name: 'What is the ideal target grade level for online blog articles?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Most web content should target a 7th to 8th-grade reading level. This allows general readers to digest information quickly without encountering unnecessary syntactic friction.',
      },
    },
    {
      '@type': 'Question',
      name: 'Why does high passive voice ratio negatively affect user engagement?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Passive voice makes sentences longer and less direct. Active voice communicates ideas clearly and keeps readers engaged, reducing bounce rates on mobile devices.',
      },
    },
    {
      '@type': 'Question',
      name: 'How can I improve a low readability score quickly?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Split long sentences over 18 words into two shorter sentences, replace 3+ syllable jargon with plain words, and convert passive voice sentences into active voice.',
      },
    },
    {
      '@type': 'Question',
      name: 'Does Google use readability as a direct search ranking factor?',
      acceptedAnswer: {
        '@type': 'Answer',
        text: 'Google does not use Flesch scores directly as a binary ranking factor, but readability directly impacts user engagement signals (dwell time, scroll depth, bounce rate), which influence Google\'s Helpful Content System algorithms.',
      },
    },
  ],
};

export default function ReadabilityLayout({ children }: { children: React.ReactNode }) {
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
