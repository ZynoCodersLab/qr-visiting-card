import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { getAbsoluteUrl, getSiteUrl } from "@/lib/site-config";
import { THEME_INIT_SCRIPT, THEME_META_COLOR } from "@/lib/theme";
import "./globals.css";

const inter = localFont({
  src: "./fonts/InterVariable-latin-ext.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: [
    {
      path: "./fonts/JetBrainsMono-Regular-latin-ext.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/JetBrainsMono-Medium-latin-ext.woff2",
      weight: "500",
      style: "normal",
    },
  ],
  variable: "--font-jetbrains-mono",
  display: "swap",
  adjustFontFallback: false,
});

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

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_META_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_META_COLOR.dark },
  ],
  viewportFit: "cover",
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-canvas font-sans text-body text-ink antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
