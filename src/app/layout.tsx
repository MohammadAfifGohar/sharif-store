import type { Metadata, Viewport } from "next";
import { Urbanist } from "next/font/google";

import { BagProvider } from "@/components/bag-provider";
import { ServiceWorkerRegister } from "@/components/service-worker-register";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { SITE_NAME, SITE_URL } from "@/lib/site-config";

import "./globals.css";

const urbanist = Urbanist({
  variable: "--font-urbanist",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "The Sharif Store – Beauty & Gift Collection",
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Shop premium beauty products and unique gifts at The Sharif Store. Trusted quality, elegant collections, and a refined shopping experience.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: SITE_NAME,
    title: "The Sharif Store – Beauty & Gift Collection",
    description:
      "Shop beauty, gifting and everyday essentials from The Sharif Store in Deglur.",
    images: [{ url: "/sharif-store-logo-transparent.png", alt: "The Sharif Store" }],
  },
  twitter: {
    card: "summary",
    title: "The Sharif Store – Beauty & Gift Collection",
    description:
      "Shop beauty, gifting and everyday essentials from The Sharif Store in Deglur.",
    images: ["/sharif-store-logo-transparent.png"],
  },
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
  },
  appleWebApp: {
    capable: true,
    title: "Sharif Store",
    statusBarStyle: "default",
  },
};

// Phone status bar colour, same pink as the announcement bar (and manifest.ts).
export const viewport: Viewport = {
  themeColor: "#e80071",
};

const websiteSchema = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: SITE_URL,
  potentialAction: {
    "@type": "SearchAction",
    target: `${SITE_URL}/search?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${urbanist.variable} h-full antialiased`}
      // globals.css makes scrolling smooth (for in-page links like "reviews").
      // This tells Next.js to jump instantly to the top on page changes instead,
      // so a smooth scroll is not cut short while the new page loads.
      data-scroll-behavior="smooth"
    >
      <body className="flex min-h-full flex-col">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(websiteSchema).replace(/</g, "\\u003c"),
          }}
        />
        <BagProvider>
          <SiteHeader />
          {children}
          <SiteFooter />
        </BagProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
