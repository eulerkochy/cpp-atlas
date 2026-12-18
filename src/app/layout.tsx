import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Fraunces, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { CommandPalette } from "@/components/CommandPalette";
import { Footer } from "@/components/Footer";
import { GeminiTutorProvider } from "@/components/GeminiTutorDrawer";
import { SocraticTutorProvider } from "@/components/GlobalSocraticTutor";
import { GoogleNotebookProvider } from "@/components/GoogleNotebookProvider";
import { StudyWorkbenchProvider } from "@/components/StudyWorkbench";
import { Navbar } from "@/components/Navbar";
import { ProgressProvider } from "@/components/ProgressProvider";
import { SiteChrome } from "@/components/SiteChrome";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AUTHOR, SITE } from "@/lib/site";
import { getSiteStats, siteDescription, siteTitle } from "@/lib/site-stats";
import "./globals.css";
import "./cppref.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display-face",
  axes: ["opsz", "SOFT", "WONK"],
  display: "swap",
});

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans-face",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-face",
  display: "swap",
});

export function generateMetadata(): Metadata {
  const stats = getSiteStats();
  const defaultTitle = siteTitle(stats);
  const description = siteDescription(stats);
  return {
    metadataBase: new URL(SITE.url),
    title: {
      default: defaultTitle,
      template: `%s | ${SITE.name}`,
    },
    description,
    applicationName: SITE.name,
    authors: [{ name: AUTHOR.name, url: AUTHOR.githubUrl }],
    creator: AUTHOR.name,
    keywords: [
      "C++",
      "C++20",
      "C++23",
      "C++26",
      "cppreference",
      "C++ memory model",
      "value categories",
      "coroutines",
      "templates",
      "ISO C++",
    ],
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      title: defaultTitle,
      description,
      siteName: SITE.name,
      type: "website",
      url: "/",
      locale: "en",
      images: [
        {
          url: "/opengraph-image",
          width: 1200,
          height: 630,
          alt: defaultTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: defaultTitle,
      description,
      images: ["/opengraph-image"],
    },
  };
}

/**
 * Runs before first paint so the page never flashes the wrong theme. The
 * reader's choice (ThemeToggle) wins; otherwise the system setting decides.
 */
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem("theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf6" },
    { media: "(prefers-color-scheme: dark)", color: "#0c1220" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-20 focus:left-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper"
        >
          Skip to content
        </a>
        <TooltipProvider delay={0}>
          <ProgressProvider>
            <GoogleNotebookProvider>
              <StudyWorkbenchProvider>
                <GeminiTutorProvider>
                  <SocraticTutorProvider>
                    <SiteChrome
                      header={
                        <>
                          <Navbar />
                          <CommandPalette
                            referencePages={getSiteStats().referencePages}
                          />
                        </>
                      }
                      footer={<Footer />}
                    >
                      {children}
                    </SiteChrome>
                  </SocraticTutorProvider>
                </GeminiTutorProvider>
              </StudyWorkbenchProvider>
            </GoogleNotebookProvider>
          </ProgressProvider>
        </TooltipProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
