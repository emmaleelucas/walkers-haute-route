import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";
import { SiteHeader } from "@/components/layout/site-header";
import { unitsBootScript } from "@/components/units/units";
import { TRIP } from "@/data/trip";
import "./globals.css";

// Fonts feed the theme variables in globals.css: Inter for text, Newsreader for the site title.
const sans = Inter({ variable: "--font-sans", subsets: ["latin"] });
const serif = Newsreader({ variable: "--font-serif", subsets: ["latin"], weight: ["400", "500"], style: ["normal"] });

export const metadata: Metadata = {
  title: { default: "Walker's Haute Route 2027", template: "%s · Walker's Haute Route" },
  description: "Ten days on foot from Chamonix to Zermatt, Aug 28 – Sep 6, 2027.",
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-units="imperial"
      // data-units may be changed by the boot script before hydration.
      suppressHydrationWarning
      className={`${sans.variable} ${serif.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: unitsBootScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <SiteHeader title={TRIP.name} />
        <main id="main" className="flex-1">
          {children}
        </main>
      </body>
    </html>
  );
}
