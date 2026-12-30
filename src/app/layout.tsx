import type { Metadata, Viewport } from "next";
import "./globals.css";
import { WardrobeProvider } from "@/context/WardrobeContext";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title:
    "WARDROBEVERSE — Your Style. Your Digital Wardrobe. Your Virtual Trial Room.",
  description:
    "Luxury AI virtual fashion platform with real-time WebRTC + MediaPipe + Three.js Live Camera Try-On, generative AI Photo Try-On, intelligent Digital Wardrobe, AI Stylist, Fashion Community, and Curated Marketplace.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0B0A0C",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased selection:bg-[#D8CEF0] selection:text-[#0B0A0C]">
        <a href="#main-content" className="skip-link visually-hidden">
          Skip to main content
        </a>
        <WardrobeProvider>
          <AppShell>{children}</AppShell>
        </WardrobeProvider>
      </body>
    </html>
  );
}
