import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Pwa } from "@/components/pwa";
import "./globals.css";
const barlow = localFont({
  src: [
    { path: "./fonts/barlow-400-latin.woff2", weight: "400" },
    { path: "./fonts/barlow-500-latin.woff2", weight: "500" },
    { path: "./fonts/barlow-600-latin.woff2", weight: "600" },
    { path: "./fonts/barlow-700-latin.woff2", weight: "700" },
  ],
  variable: "--font-text",
  display: "swap",
});
const barlowCondensed = localFont({
  src: [
    { path: "./fonts/barlow-condensed-500-latin.woff2", weight: "500" },
    { path: "./fonts/barlow-condensed-600-latin.woff2", weight: "600" },
    { path: "./fonts/barlow-condensed-700-latin.woff2", weight: "700" },
  ],
  variable: "--font-label",
  display: "swap",
});
export const metadata: Metadata = {
  title: { default: "TSV Vereinsmanager", template: "%s · TSV Vereinsmanager" },
  description:
    "Der digitale Vereinsraum der Handballabteilung des TSV Denkendorf.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/tsv-icon-192.png", apple: "/tsv-apple-touch-icon.png" },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "TSV Manager",
  },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#24384f",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="de" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body>
        <a className="skip-link" href="#main">
          Zum Inhalt springen
        </a>
        <Pwa />
        {children}
      </body>
    </html>
  );
}
