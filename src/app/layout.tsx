import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { SiteHeader } from "@/components/layout/site-header";
import { unitsBootScript } from "@/components/units/units";
import { HIKE_DAYS, TRIP } from "@/data/trip";
import "./globals.css";

// The font feeds the theme variables in globals.css: Inter, for everything.
const sans = Inter({ variable: "--font-sans", subsets: ["latin"] });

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
      className={`${sans.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: unitsBootScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <SiteHeader title={`${TRIP.name} in ${HIKE_DAYS.length} days`} />
        <main id="main" className="flex-1">
          {children}
        </main>
      </body>
    </html>
  );
}
