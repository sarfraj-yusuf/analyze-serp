import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Privacy Policy & Data Compliance',
  description:
    'Read how AnalyzeSERP handles audited URLs without archiving full page HTML, avoids third-party ad trackers, and protects Cloud Workspace data.',
  alternates: {
    canonical: 'https://analyzeserp.com/privacy',
  },
  openGraph: {
    title: 'Privacy Policy & Data Compliance | AnalyzeSERP',
    description:
      'Read how AnalyzeSERP handles audited URLs without archiving full page HTML, avoids third-party ad trackers, and protects Cloud Workspace data.',
    url: 'https://analyzeserp.com/privacy',
    type: 'website',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'AnalyzeSERP Privacy Policy',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Privacy Policy & Data Compliance | AnalyzeSERP',
    description:
      'Read how AnalyzeSERP handles audited URLs without archiving full page HTML, avoids third-party ad trackers, and protects Cloud Workspace data.',
    images: ['/og-image.jpg'],
  },
};

export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
