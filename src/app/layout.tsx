import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

export const metadata: Metadata = {
  title: "Walker's Haute Route 2027",
  description: "Family itinerary: Chamonix to Zermatt, Aug 24 – Sep 8, 2027.",
  robots: { index: false, follow: false, nocache: true },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${GeistSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#f6f3ec] text-stone-900">{children}</body>
    </html>
  );
}
