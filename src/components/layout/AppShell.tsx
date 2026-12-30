"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bookmark,
  Camera,
  Heart,
  Menu,
  Shirt,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";

const NAV_ITEMS = [
  { href: "/wardrobe", label: "Wardrobe", icon: Shirt },
  { href: "/try-on", label: "Trial Room", icon: Camera, featured: true },
  { href: "/match", label: "AI Match", icon: Wand2 },
  { href: "/stylist", label: "AI Stylist", icon: Sparkles },
  { href: "/looks", label: "Saved", icon: Bookmark },
  { href: "/community", label: "Community", icon: Users },
  { href: "/marketplace", label: "Market", icon: ShoppingBag },
  { href: "/profile", label: "Profile", icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { savedLooks, wishlistIds, profile } = useWardrobe();

  // Dedicated full-screen camera interface hides site header & footer on /try-on
  const isFullScreenTrialRoom = pathname === "/try-on";

  if (isFullScreenTrialRoom) {
    return (
      <main id="main-content" tabIndex={-1} className="min-h-[100dvh] bg-[#0B0A0C]">
        {children}
      </main>
    );
  }

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#FAF8F5] text-[#17151A]">
      <header className="sticky top-0 z-40 border-b border-black/8 bg-[#FAF8F5]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group flex items-center gap-3 focus-visible:rounded-lg"
          >
            <span
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0B0A0C] text-xs font-semibold tracking-widest text-[#FAF8F5] ring-1 ring-[#C89B8B]/60 transition-transform group-hover:scale-105"
              aria-hidden="true"
            >
              WV
            </span>
            <span className="flex flex-col">
              <span className="font-editorial text-xl font-semibold tracking-[0.14em] text-[#0B0A0C]">
                WARDROBEVERSE
              </span>
              <span className="hidden text-[10px] uppercase tracking-[0.22em] text-[#65606C] sm:block">
                Virtual Atelier &amp; AI Fashion
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
            <ul className="flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/" && pathname.startsWith(item.href));

                if (item.featured) {
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="mx-1 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#0B0A0C] px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#FAF8F5] shadow-sm ring-1 ring-[#C89B8B]/50 transition hover:bg-[#1E1B22]"
                      >
                        <Icon className="h-3.5 w-3.5 text-[#DFB6A7]" aria-hidden="true" />
                        {item.label}
                      </Link>
                    </li>
                  );
                }

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium tracking-wide transition ${
                        active
                          ? "bg-[#EAE2D6] text-[#0B0A0C] font-semibold"
                          : "text-[#4D4854] hover:bg-[#F3EDE4] hover:text-[#0B0A0C]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                      <span>{item.label}</span>
                      {item.href === "/looks" && savedLooks.length > 0 && (
                        <span className="ml-0.5 rounded-full bg-[#D8CEF0] px-1.5 py-0.2 text-[10px] font-semibold text-[#0B0A0C]">
                          {savedLooks.length}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/marketplace?tab=wishlist"
              aria-label={`Shopping wishlist (${wishlistIds.length} items)`}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/10 bg-white text-[#17151A] transition hover:border-[#C89B8B]"
            >
              <Heart className="h-4 w-4" aria-hidden="true" />
              {wishlistIds.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#C89B8B] px-1 text-[10px] font-bold text-[#0B0A0C]">
                  {wishlistIds.length}
                </span>
              )}
            </Link>

            <Link
              href="/profile"
              className="hidden items-center gap-2 rounded-full border border-black/10 bg-white px-3 py-1.5 text-xs font-medium text-[#17151A] transition hover:border-[#C89B8B] sm:inline-flex"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D8CEF0] text-[11px] font-semibold text-[#0B0A0C]">
                {profile.displayName.slice(0, 1).toUpperCase()}
              </span>
              <span className="max-w-[110px] truncate">{profile.displayName}</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/10 bg-white text-[#0B0A0C] lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            id="mobile-nav-drawer"
            aria-label="Mobile"
            className="border-t border-black/10 bg-[#FAF8F5] px-4 py-4 lg:hidden"
          >
            <ul className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-[48px] items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                        item.featured
                          ? "col-span-2 bg-[#0B0A0C] text-[#FAF8F5]"
                          : active
                          ? "bg-[#EAE2D6] text-[#0B0A0C]"
                          : "bg-white text-[#34303A] border border-black/5"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${item.featured ? "text-[#DFB6A7]" : ""}`}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1">
        {children}
      </main>

      <footer className="border-t border-black/10 bg-[#0B0A0C] text-[#EAE2D6]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div className="lg:col-span-2">
            <p className="font-editorial text-2xl tracking-[0.14em] text-white">
              WARDROBEVERSE
            </p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#B9B2C0]">
              Your Style. Your Digital Wardrobe. Your Virtual Trial Room. Real-time
              pose-tracked AR draping meets generative AI styling and curated designer
              couture.
            </p>
            <p className="mt-4 max-w-lg text-xs leading-relaxed text-[#8E8796]">
              Transparency Notice: Live Camera and AI Photo Try-On preview visual styling,
              silhouette, and palette harmony only — they do not guarantee physical
              garment sizing or real-world tailoring fit. Seller stock is only marked
              available when verified through live merchant integration.
            </p>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#DFB6A7]">
              Atelier Studio
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[#CFC8D4]">
              <li>
                <Link href="/try-on" className="hover:text-white">
                  Virtual Trial Room
                </Link>
              </li>
              <li>
                <Link href="/wardrobe" className="hover:text-white">
                  Digital Wardrobe
                </Link>
              </li>
              <li>
                <Link href="/match" className="hover:text-white">
                  AI Perfect Match
                </Link>
              </li>
              <li>
                <Link href="/stylist" className="hover:text-white">
                  AI Outfit Stylist
                </Link>
              </li>
              <li>
                <Link href="/looks" className="hover:text-white">
                  Saved Looks
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-[#DFB6A7]">
              Ecosystem
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-[#CFC8D4]">
              <li>
                <Link href="/community" className="hover:text-white">
                  Fashion Community
                </Link>
              </li>
              <li>
                <Link href="/marketplace" className="hover:text-white">
                  Designer Marketplace
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-white">
                  Body Measurements &amp; Privacy
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
