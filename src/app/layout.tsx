import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { DATA } from "@/data/resume";
import { INTRO_SCRIPT } from "@/lib/intro-script";
import { cn } from "@/lib/utils";
import { RootLayoutClient } from "./app-content";
import "./globals.css";
import "./site.css";

const baseUrl = process.env.VERCEL_URL
  ? `https://${process.env.VERCEL_URL}`
  : "http://localhost:3000";

const title = `${DATA.name}, design-minded engineer`;

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title,
  description: DATA.description,
  keywords: ["Vivek Anand", "design engineer", "frontend developer", "ViralStrips", "portfolio"],
  authors: [{ name: DATA.name }],
  creator: DATA.name,
  publisher: DATA.name,
  robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: baseUrl,
    siteName: DATA.name,
    title,
    description: DATA.description,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description: DATA.description,
    creator: "@curious__Anand",
  },
  category: "technology",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#ffffff",
};

// Anek, by Ek Type in Mumbai. One family, three voices: wide for display,
// normal for reading, narrow for the game lobby.
const anek = localFont({
  src: "../../public/fonts/AnekLatin.woff2",
  variable: "--font-anek",
  weight: "100 800",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "75% 125%" }],
});

// Only the three town names on the milestones.
const anekPlaces = localFont({
  src: "../../public/fonts/AnekDevanagari-places.woff2",
  variable: "--font-places",
  weight: "700",
  display: "swap",
  preload: false,
});

export default function RootLayout({ children }: { children: ReactNode }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: DATA.name,
    url: baseUrl,
    image: new URL(DATA.avatarUrl || "", baseUrl).toString(),
    description: DATA.description,
    jobTitle: "Full Stack Developer",
    address: DATA.location,
    sameAs: [
      DATA.contact.social.GitHub.url,
      DATA.contact.social.LinkedIn.url,
      DATA.contact.social.Twitter.url,
    ],
  };

  return (
    <html lang="en" className={cn(anek.variable, anekPlaces.variable)} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </head>
      <body>
        <RootLayoutClient>{children}</RootLayoutClient>
      </body>
    </html>
  );
}
