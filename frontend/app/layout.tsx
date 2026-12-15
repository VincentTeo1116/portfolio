import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { getProfile } from "@/lib/data";
import MotionProvider from "@/components/MotionProvider";
import ConsentBanner from "@/components/ConsentBanner";
import GoogleAnalyticsLoader from "@/components/GoogleAnalyticsLoader";
import InteractionAnalytics from "@/components/InteractionAnalytics";
import { SITE_URL, absoluteUrl, jsonLdString } from "@/lib/seo";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_DESCRIPTION =
  "Vincent Teo is an AI and machine learning developer in Kuala Lumpur, Malaysia, building practical AI products, RAG applications, and full-stack web experiences.";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getProfile();
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      absolute: `${profile.name} | AI/ML Developer & Web Developer in Kuala Lumpur`,
    },
    description: SITE_DESCRIPTION,
    alternates: { canonical: "/" },
    // The Search Console "HTML tag" token; left out when unset.
    verification: process.env.NEXT_PUBLIC_GSC_VERIFICATION
      ? { google: process.env.NEXT_PUBLIC_GSC_VERIFICATION }
      : undefined,
    openGraph: {
      type: "website",
      url: SITE_URL,
      siteName: `${profile.name}'s Portfolio`,
      title: `${profile.name} | AI/ML Developer & Web Developer in Kuala Lumpur`,
      description: SITE_DESCRIPTION,
      locale: "en_MY",
    },
    twitter: {
      card: "summary_large_image",
      title: `${profile.name} | AI/ML Developer & Web Developer in Kuala Lumpur`,
      description: SITE_DESCRIPTION,
    },
  };
}

const THEME_INIT_SCRIPT = `
(function () {
  try {
    var stored = localStorage.getItem("theme");
    var dark = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    if (dark) document.documentElement.classList.add("dark");
  } catch (e) {}
})();
`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const profile = await getProfile();

  // Person structured data, so Google can show a richer result when someone searches the name.
  const personId = `${SITE_URL}/#person`;
  const personJsonLd = {
    "@type": "Person",
    "@id": personId,
    name: profile.name,
    // A job title, not the hero tagline: search engines show this next to the name.
    jobTitle: "AI/ML Developer",
    url: SITE_URL,
    mainEntityOfPage: SITE_URL,
    image: absoluteUrl(profile.avatarUrl),
    description: profile.heroSummary,
    homeLocation: profile.location ? { "@type": "Place", name: profile.location } : undefined,
    knowsAbout: profile.skills.flatMap((s) => s.items.map((i) => i.name)),
    alumniOf: [...new Set(profile.education.map((e) => e.institution))].map((name) => ({ "@type": "EducationalOrganization", name })),
    sameAs: [profile.contact.github, profile.contact.linkedin].filter(Boolean),
  };
  const websiteJsonLd = {
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    url: SITE_URL,
    name: `${profile.name}'s Portfolio`,
    inLanguage: "en",
    publisher: { "@id": personId },
  };
  const jsonLd = { "@context": "https://schema.org", "@graph": [personJsonLd, websiteJsonLd] };

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased scroll-smooth`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* Entrance animations start hidden until JavaScript reveals them; this shows everything if the script never runs. */}
        <noscript>
          <style>{`[style*="opacity:0"],[style*="opacity: 0"]{opacity:1!important;transform:none!important}[class*="enter-"]{animation:none!important;opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      </head>
      <body
        className="min-h-full flex flex-col bg-background text-foreground"
        suppressHydrationWarning
      >
        <MotionProvider>{children}</MotionProvider>
        <Analytics />
        <GoogleAnalyticsLoader />
        <ConsentBanner />
        <InteractionAnalytics />
      </body>
    </html>
  );
}
