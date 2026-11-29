import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ClerkProvider } from "@clerk/nextjs";
import { IS_DEMO } from "@/lib/demo";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: { default: "ThreadForge", template: "%s | ThreadForge" },
  description: "The mockup platform built for clothing brands.",
  openGraph: {
    title: "ThreadForge",
    description: "The mockup platform built for clothing brands.",
    url: "https://threadforge.io",
    siteName: "ThreadForge",
    type: "website",
    images: [{ url: "/og/og-default.png", width: 1200, height: 630, alt: "ThreadForge garment mockups" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "ThreadForge",
    description: "The mockup platform built for clothing brands.",
    images: ["/og/og-default.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const html = (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen bg-background font-sans antialiased">{children}</body>
    </html>
  );

  // Demo mode runs without any Clerk keys, so the provider is skipped entirely.
  if (IS_DEMO) return html;

  return <ClerkProvider>{html}</ClerkProvider>;
}
