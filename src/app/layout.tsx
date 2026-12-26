import type { Metadata } from "next";
import Script from "next/script";
import { Inter, Outfit } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://analyzeserp.com"),
  title: {
    default: "Competitor SEO Audit Tool – 100% Free | AnalyzeSERP",
    template: "%s | AnalyzeSERP",
  },
  description:
    "Run a free competitor SEO audit instantly. Compare titles, meta tags, headings, keywords, links & technical SEO — no signup, no credit card required.",
  keywords: [
    "AnalyzeSERP",
    "competitor SEO analysis tool",
    "competitor SEO audit tool",
    "free SEO audit tool",
    "on-page SEO analyzer",
    "keyword gap analysis",
    "title tag analyzer",
    "SERP simulator",
    "technical SEO checker",
  ],
  authors: [{ name: "Sarfraj Yusuf", url: "https://analyzeserp.com/about" }],
  creator: "AnalyzeSERP",
  publisher: "AnalyzeSERP",
  icons: {
    icon: [
      { url: "/logo-icon.svg", type: "image/svg+xml" },
    ],
    shortcut: "/logo-icon.svg",
    apple: "/logo-icon.svg",
  },
  openGraph: {
    title: "Competitor SEO Audit Tool – 100% Free | AnalyzeSERP",
    description:
      "Run a free competitor SEO audit instantly. Compare titles, meta tags, headings, keywords, links & technical SEO — no signup, no credit card required.",
    url: "https://analyzeserp.com",
    siteName: "AnalyzeSERP",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "AnalyzeSERP — Free Competitor SEO Audit Tool",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@analyzeserp",
    title: "Competitor SEO Audit Tool – 100% Free | AnalyzeSERP",
    description:
      "Run a free competitor SEO audit instantly. Compare titles, meta tags, headings, keywords, links & technical SEO — no signup, no credit card required.",
    creator: "@sarfrajyusuf",
    images: ["/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "https://analyzeserp.com",
    types: {
      'application/rss+xml': 'https://analyzeserp.com/rss.xml',
    },
  },
};

const jsonLdSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://analyzeserp.com/#organization",
      "name": "AnalyzeSERP",
      "url": "https://analyzeserp.com",
      "email": "support@analyzeserp.com",
      "contactPoint": [
        {
          "@type": "ContactPoint",
          "contactType": "customer support",
          "email": "support@analyzeserp.com",
          "url": "https://analyzeserp.com/contact",
          "availableLanguage": ["English"]
        },
        {
          "@type": "ContactPoint",
          "contactType": "sales",
          "email": "agency@analyzeserp.com",
          "url": "https://analyzeserp.com/contact",
          "availableLanguage": ["English"]
        },
        {
          "@type": "ContactPoint",
          "contactType": "security",
          "email": "security@analyzeserp.com",
          "url": "https://analyzeserp.com/.well-known/security.txt",
          "availableLanguage": ["English"]
        }
      ],
      "logo": {
        "@type": "ImageObject",
        "@id": "https://analyzeserp.com/#logo",
        "url": "https://analyzeserp.com/logo.svg",
        "contentUrl": "https://analyzeserp.com/logo.svg",
        "caption": "AnalyzeSERP Logo"
      },
      "image": {
        "@id": "https://analyzeserp.com/#logo"
      },
      "founder": {
        "@type": "Person",
        "@id": "https://analyzeserp.com/#founder",
        "name": "Sarfraj Yusuf",
        "jobTitle": "Founder & Senior SEO Strategist",
        "url": "https://analyzeserp.com/about",
        "sameAs": [
          "https://twitter.com/sarfrajyusuf",
          "https://github.com/sarfraj-yusuf"
        ]
      },
      "sameAs": [
        "https://twitter.com/analyzeserp",
        "https://github.com/sarfraj-yusuf/analyze-serp"
      ]
    },
    {
      "@type": "WebSite",
      "@id": "https://analyzeserp.com/#website",
      "url": "https://analyzeserp.com",
      "name": "AnalyzeSERP",
      "description": "Deterministic Competitor SEO Analysis & SERP Benchmarking Platform",
      "publisher": {
        "@id": "https://analyzeserp.com/#organization"
      },
      "inLanguage": "en-US"
    },
    {
      "@type": ["SoftwareApplication", "WebApplication"],
      "@id": "https://analyzeserp.com/#webapp",
      "url": "https://analyzeserp.com",
      "name": "AnalyzeSERP Competitor SEO Analyzer",
      "applicationCategory": "SEOApplication",
      "operatingSystem": "All",
      "browserRequirements": "Requires HTML5 and JavaScript",
      "description": "High-speed deterministic competitor SEO auditor with real-time DOM parsing, keyword gap analysis, and content benchmarking.",
      "author": {
        "@id": "https://analyzeserp.com/#founder"
      },
      "provider": {
        "@id": "https://analyzeserp.com/#organization"
      },
      "offers": {
        "@type": "Offer",
        "@id": "https://analyzeserp.com/#free-offer",
        "price": "0.00",
        "priceCurrency": "USD",
        "availability": "https://schema.org/InStock",
        "seller": {
          "@id": "https://analyzeserp.com/#organization"
        }
      }
    }
  ]
};

import { ClientFeedbackWrapper } from "@/components/ClientFeedbackWrapper";
import { AuthProvider } from "@/components/AuthProvider";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function() {
              try {
                var savedTheme = localStorage.getItem('theme');
                if (savedTheme === 'dark') {
                  document.documentElement.classList.add('dark');
                } else {
                  document.documentElement.classList.remove('dark');
                }
              } catch (e) {}

              try {
                if (typeof MutationObserver !== 'undefined') {
                  var cleanExtAttrs = function(node) {
                    if (!node || node.nodeType !== 1) return;
                    if (node.hasAttribute('bis_skin_checked')) node.removeAttribute('bis_skin_checked');
                    if (node.hasAttribute('bis_register')) node.removeAttribute('bis_register');
                  };
                  var observer = new MutationObserver(function(mutations) {
                    for (var i = 0; i < mutations.length; i++) {
                      var m = mutations[i];
                      if (m.type === 'attributes') {
                        if (m.attributeName && (m.attributeName.indexOf('bis_') === 0 || m.attributeName.indexOf('__processed_') === 0)) {
                          m.target.removeAttribute(m.attributeName);
                        }
                      } else if (m.type === 'childList') {
                        for (var j = 0; j < m.addedNodes.length; j++) {
                          cleanExtAttrs(m.addedNodes[j]);
                        }
                      }
                    }
                  });
                  observer.observe(document.documentElement, {
                    attributes: true,
                    subtree: true,
                    childList: true,
                    attributeFilter: ['bis_skin_checked', 'bis_register']
                  });
                  window.addEventListener('load', function() {
                    setTimeout(function() { observer.disconnect(); }, 3000);
                  });
                }
              } catch (err) {}
            })();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdSchema) }}
        />
      </head>
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${outfit.variable} antialiased min-h-screen bg-[var(--bg-main)] text-[var(--text-primary)] transition-colors duration-200`}
      >
        <AuthProvider>
          <ClientFeedbackWrapper>{children}</ClientFeedbackWrapper>
        </AuthProvider>
        <Script
          src="https://www.googletagmanager.com/gtm.js?id=GTM-P87ZCG92"
          strategy="afterInteractive"
        />
        <Script id="google-tag-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
          `}
        </Script>
      </body>
    </html>
  );
}
