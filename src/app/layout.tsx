import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ShioriProvider } from "@/context/ShioriContext";
import { MotionRoot } from "@/components/motion/MotionRoot";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { GlobalModals } from "@/components/layout/GlobalModals";
import { ToastContainer } from "@/components/layout/ToastContainer";
import { BadgeUnlockToast } from "@/components/badges/BadgeUnlockToast";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { ShioriAiFloatingWidget } from "@/components/ai/ShioriAiFloatingWidget";
import { ScrollToTopButton } from "@/components/layout/ScrollToTopButton";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";

const plusJakarta = localFont({
  src: "./fonts/plus-jakarta-sans.woff2",
  variable: "--font-plus-jakarta",
  weight: "400 800",
  display: "swap",
});

const cormorant = localFont({
  src: [
    {
      path: "./fonts/cormorant-garamond.woff2",
      weight: "400 700",
      style: "normal",
    },
    {
      path: "./fonts/cormorant-garamond-italic.woff2",
      weight: "400 700",
      style: "italic",
    },
  ],
  variable: "--font-cormorant",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono.woff2",
  variable: "--font-jetbrains",
  weight: "400 700",
  display: "swap",
});

const SITE_URL = "https://shiori-lac.vercel.app";
const SITE_TITLE = "Shiori — Suivi Anime & Manga";
const SITE_DESCRIPTION =
  "Suivez, découvrez et organisez vos animés et mangas dans une interface nocturne d'exception. Calendrier des sorties et saisons, découverte par envies, statistiques détaillées et synchronisation bidirectionnelle AniList & Supabase.";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#07080C",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "Shiori",
  manifest: "/manifest.json",
  title: {
    default: SITE_TITLE,
    template: "%s | Shiori",
  },
  description: SITE_DESCRIPTION,
  keywords: [
    "Shiori",
    "suivi anime",
    "suivi manga",
    "anime tracker",
    "manga tracker",
    "calendrier anime",
    "sorties anime",
    "saisons anime",
    "simulcast anime",
    "bibliothèque anime",
    "liste anime",
    "synchronisation AniList",
    "statistiques anime",
    "découvrir des animes",
    "MyAnimeList",
    "AniList",
  ],
  authors: [{ name: "Shiori", url: SITE_URL }],
  creator: "Shiori",
  publisher: "Shiori",
  category: "entertainment",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Shiori",
    statusBarStyle: "black-translucent",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: SITE_URL,
    siteName: "Shiori",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/icon-512.png",
        width: 512,
        height: 512,
        alt: "Shiori — Suivi Anime & Manga",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/icon-512.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${cormorant.variable} ${jetbrainsMono.variable} dark overflow-x-clip`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased bg-obsidian text-[#F4F3EE] min-h-screen flex flex-col overflow-x-clip">
        <ShioriProvider>
          <MotionRoot>
            <Navbar />
            <main className="flex-1 w-full min-w-0">{children}</main>
            <Footer />
            <GlobalModals />
            <ScrollToTopButton />
            <ShioriAiFloatingWidget />
            <ToastContainer />
            <BadgeUnlockToast />
            <PwaRegistrar />
          </MotionRoot>
        </ShioriProvider>
      </body>
    </html>
  );
}
