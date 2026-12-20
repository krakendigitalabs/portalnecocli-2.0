import type { Metadata } from "next";
import { headers } from "next/headers";
import "@/app/globals.css";
import { GoogleAnalytics } from "@next/third-parties/google";
import { Lato, Lora, Plus_Jakarta_Sans } from "next/font/google";
import localFont from "next/font/local";
import Script from "next/script";
import { AppShell } from "@/components/layout/app-shell";
import { AiConciergeWidget } from "@/components/marketplace/ai-concierge-widget";
import { AppProviders } from "@/components/providers/app-providers";
import { PwaRegistry } from "@/components/pwa-registry";
import { brand, siteMetadata } from "@/lib/constants/site";
import { PORTAL_APP_HEADER } from "@/lib/routing/subdomains";

const latoFont = Lato({
  subsets: ["latin"],
  weight: ["300", "400", "700", "900"],
  variable: "--font-lato",
  display: "swap",
});

const loraFont = Lora({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-lora",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const tropicalFont = localFont({
  src: "./fonts/PermanentMarker-Regular.ttf",
  weight: "400",
  style: "normal",
  variable: "--font-tropical",
  display: "swap",
});

export const metadata: Metadata = {
  title: siteMetadata.title,
  description: siteMetadata.description,
  metadataBase: new URL(siteMetadata.siteUrl),
  alternates: {
    canonical: siteMetadata.siteUrl,
  },
  openGraph: {
    url: siteMetadata.siteUrl,
    title: siteMetadata.title,
    description: siteMetadata.description,
    siteName: siteMetadata.title,
    locale: "es_CO",
    type: "website",
    images: [
      {
        url: siteMetadata.ogImage,
        width: 1600,
        height: 900,
        alt: "Portal Necoclí con enfoque en turismo, hotelería y negocios locales",
      },
    ],
  },
  icons: {
    icon: "https://res.cloudinary.com/dwxk79gt0/image/upload/v1755929246/icono_portal_necocli_nw9wle.png",
  },
  manifest: "/manifest.json",
  robots: {
    index: true,
    follow: true,
  },
  twitter: {
    card: "summary_large_image",
    title: siteMetadata.title,
    description: siteMetadata.description,
    images: [siteMetadata.ogImage],
  },
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
  },
};

export const viewport = {
  themeColor: "#1A1D23",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

type RootLayoutProps = Readonly<{
  children: React.ReactNode;
}>;

export default async function RootLayout({ children }: RootLayoutProps) {
  const requestHeaders = await headers();
  const portalApp = requestHeaders.get(PORTAL_APP_HEADER) ?? "public";
  const isStandalone = requestHeaders.get("x-standalone-route") === "true";
  const isDashboardApp = portalApp === "admin" || portalApp === "business" || isStandalone;

  return (
    <html
      lang="es"
      className={`${plusJakartaSans.variable} ${latoFont.variable} ${loraFont.variable} ${tropicalFont.variable}`}
    >
      <body
        className={`${latoFont.variable} ${loraFont.variable} ${tropicalFont.variable} font-sans`}
        suppressHydrationWarning
      >
        <AppProviders>
          {isDashboardApp ? (
            children
          ) : (
            <>
              <AppShell
                announcement="Reservas, afiliaciones y soporte local"
                brandName={brand.name}
              >
                {children}
              </AppShell>
              <AiConciergeWidget />
            </>
          )}
        </AppProviders>

        {/* Google Analytics 4 */}
        {process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID && (
          <GoogleAnalytics gaId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID} />
        )}

        {/* Google Ads (Conversion Tracking) */}
        {process.env.NEXT_PUBLIC_GOOGLE_ADS_ID && (
          <Script id="google-ads-config" strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('config', '${process.env.NEXT_PUBLIC_GOOGLE_ADS_ID}');
            `}
          </Script>
        )}

        {/* Google AdSense */}
        {process.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID && (
          <Script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${process.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID}`}
            crossOrigin="anonymous"
            strategy="afterInteractive"
          />
        )}
        <PwaRegistry />
      </body>
    </html>
  );
}
