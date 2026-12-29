import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Free Standalone SEO Utilities & Diagnostics',
  description:
    'Browse 10 free, zero-latency SEO and accessibility utilities including Redirect Chain Tracer, SERP Snippet Simulator, Site Speed TTFB, Readability, and Contrast Studio.',
  alternates: {
    canonical: 'https://analyzeserp.com/tools',
  },
  openGraph: {
    title: 'Free Standalone SEO Utilities | AnalyzeSERP',
    description:
      'Run fast, isolated on-page, technical SEO, and accessibility checks with zero signup required.',
    url: 'https://analyzeserp.com/tools',
    type: 'website',
  },
};

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
