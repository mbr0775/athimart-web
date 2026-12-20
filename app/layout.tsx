// app/layout.tsx

import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Poppins } from "next/font/google";

import { MotionProvider } from "@/components/providers/motion-provider";
import { NavigationFeedbackProvider } from "@/components/navigation/navigation-feedback";
import { ProfileProvider } from "@/components/account/profile-provider";
import { StandaloneAccountLink } from "@/components/account/account-link";
import { getCurrentProfileIdentity } from "@/lib/account/current-profile";
import { allowSearchIndexing, siteConfig } from "@/config/site";

import { editorialFont } from "@/lib/fonts";
import { PrivacyChoices } from "@/components/privacy/privacy-choices";
import "./globals.css";

/**
 * Body text, navigation, buttons, labels and forms.
 */
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

/**
 * Default website metadata.
 *
 * Individual public pages can override:
 * - title
 * - description
 * - canonical URL
 * - Open Graph metadata
 * - social images
 */
export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),

  title: {
    default: `${siteConfig.name} | Online Marketplace`,
    template: `%s | ${siteConfig.name}`,
  },

  description: siteConfig.description,

  applicationName: siteConfig.name,

  authors: [
    {
      name: siteConfig.creator,
    },
  ],

  creator: siteConfig.creator,
  publisher: siteConfig.name,

  category: "shopping",

  /*
   * Shared Open Graph defaults.
   *
   * Do not define a global URL here.
   * Each public route that needs an og:url
   * should define its own URL.
   */
  openGraph: {
    type: "website",
    locale: "en_LK",
    siteName: siteConfig.name,
    title: `${siteConfig.name} | Online Marketplace`,
    description: siteConfig.description,

    images: [
      {
        url: siteConfig.socialImage,
        width: 1200,
        height: 1200,
        alt: `${siteConfig.name} online marketplace`,
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: `${siteConfig.name} | Online Marketplace`,
    description: siteConfig.description,
    images: [siteConfig.socialImage],
  },

  icons: {
    icon: [
      {
        url: "/favicon.ico",
      },
      {
        url: siteConfig.logo,
        type: "image/png",
      },
    ],

    shortcut: "/favicon.ico",

    apple: [
      {
        url: siteConfig.logo,
        type: "image/png",
      },
    ],
  },

  robots: {
    index: allowSearchIndexing,
    follow: allowSearchIndexing,

    googleBot: {
      index: allowSearchIndexing,
      follow: allowSearchIndexing,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },

  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
};

/**
 * Responsive and mobile-browser settings.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#fffaf0",
  colorScheme: "light",
};

interface RootLayoutProps {
  children: ReactNode;
}

export default async function RootLayout({ children }: Readonly<RootLayoutProps>) {
  const identity = await getCurrentProfileIdentity();
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${poppins.variable} ${editorialFont.variable}`}
    >
      <body>
        <ProfileProvider identity={identity}>
          <NavigationFeedbackProvider>
            <MotionProvider>{children}</MotionProvider>
            <StandaloneAccountLink />
            <PrivacyChoices analyticsId={process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? ""} />
          </NavigationFeedbackProvider>
        </ProfileProvider>
      </body>
    </html>
  );
}
