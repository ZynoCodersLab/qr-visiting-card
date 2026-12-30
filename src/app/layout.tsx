import type { Metadata } from "next";
import { getAbsoluteUrl, getSiteUrl } from "@/lib/site-config";
import "./globals.css";

const siteName = "QR Visiting Card";
const description =
  "Create, customize, and export a QR code visiting card in your browser. No account, no uploads, no server.";

const siteUrl = getSiteUrl();
const canonicalUrl = getAbsoluteUrl("/");
const ogImage = getAbsoluteUrl("/og-image.png");
const ogImageMetadata = ogImage
  ? {
      url: ogImage,
      width: 1200,
      height: 630,
      alt: `${siteName} preview`,
    }
  : undefined;

export const metadata: Metadata = {
  title: {
    default: siteName,
    template: `%s | ${siteName}`,
  },
  description,
  applicationName: siteName,
  ...(siteUrl && canonicalUrl
    ? {
        metadataBase: new URL(siteUrl),
        alternates: {
          canonical: canonicalUrl,
        },
      }
    : {}),
  openGraph: {
    type: "website",
    siteName,
    title: siteName,
    description,
    ...(canonicalUrl ? { url: canonicalUrl } : {}),
    ...(ogImageMetadata ? { images: [ogImageMetadata] } : {}),
  },
  ...(ogImage
    ? {
        twitter: {
          card: "summary_large_image" as const,
          title: siteName,
          description,
          images: [ogImage],
        },
      }
    : {}),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
