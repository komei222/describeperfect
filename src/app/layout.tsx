import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono, Roboto } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const GA_MEASUREMENT_ID = "G-XKFXQ33TZD";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://describeperfect.com"),
  title: {
    default: "DescribePerfect - AI YouTube Description Generator",
    template: "%s | DescribePerfect",
  },
  description:
    "Generate SEO-optimized YouTube descriptions with chapters, tags, and locations. Paste your video URL and get a ready-to-use description in seconds.",
  keywords: [
    "youtube description generator",
    "youtube chapters",
    "youtube seo",
    "video description",
    "youtube tags",
    "describe perfect",
    "ai description generator",
    "youtube timestamp generator",
    "youtube seo tool",
    "youtube chapter generator",
    "youtube tag generator",
    "video seo optimizer",
    "youtube description writer",
  ],
  authors: [{ name: "DescribePerfect" }],
  creator: "DescribePerfect",
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "https://describeperfect.com",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://describeperfect.com",
    siteName: "DescribePerfect",
    title: "DescribePerfect - AI YouTube Description Generator",
    description:
      "Generate SEO-optimized YouTube descriptions with chapters, tags, and locations. Paste your video URL and get a ready-to-use description in seconds.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "DescribePerfect - AI YouTube Description Generator",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "DescribePerfect - AI YouTube Description Generator",
    description:
      "Generate SEO-optimized YouTube descriptions with chapters, tags, and locations.",
    images: ["/og-image.png"],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "DescribePerfect",
  url: "https://describeperfect.com",
  description:
    "Generate SEO-optimized YouTube descriptions with chapters, tags, and locations. Paste your video URL and get a ready-to-use description in seconds.",
  applicationCategory: "Multimedia",
  operatingSystem: "Any",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_MEASUREMENT_ID}');
          `}
        </Script>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${roboto.variable} antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
