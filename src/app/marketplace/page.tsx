"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Heart,
  Info,
  Ruler,
  Search,
  ShieldAlert,
  Sparkles,
  Star,
} from "lucide-react";
import { useWardrobe } from "@/context/WardrobeContext";
import { CLOTHING_CATEGORIES } from "@/data/catalog";
import { computeSizeRecommendation } from "@/lib/sizing-engine";
import { LuxuryDialog } from "@/components/ui/LuxuryDialog";
import type { GarmentCategorySlug, MarketplaceProduct } from "@/types/wardrobe";

function formatInr(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function MarketplaceContent() {
  const searchParams = useSearchParams();
  const { products, wishlistIds, toggleWishlist, profile } = useWardrobe();

  const [tab, setTab] = useState<"browse" | "wishlist">(
    searchParams.get("tab") === "wishlist" ? "wishlist" : "browse"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<
    "all" | GarmentCategorySlug
  >("all");
  const [activeProduct, setActiveProduct] = useState<MarketplaceProduct | null>(
    null
  );

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (tab === "wishlist" && !wishlistIds.includes(p.id)) return false;
      if (selectedCategory !== "all" && p.categorySlug !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.seller.brandName.toLowerCase().includes(q) ||
        p.fabric.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [products, tab, wishlistIds, selectedCategory, searchQuery]);

  const activeSizeRec = activeProduct
    ? computeSizeRecommendation(profile.measurements, activeProduct)
    : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#8E6254]">
            Approved Designer &amp; Couture Partners
          </p>
          <h1 className="mt-1 font-editorial text-4xl font-semibold text-[#0B0A0C] sm:text-5xl">
            Fashion Marketplace
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-[#5E5866]">
            Discover vetted luxury labels and Indian couture houses, compare
            partner prices, check voluntary measurement-based size estimates,
            and preview pieces in the Virtual Trial Room before visiting the
            seller.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("browse")}
            className={`min-h-[44px] rounded-full px-5 text-xs font-semibold uppercase tracking-[0.14em] transition ${
              tab === "browse"
                ? "bg-[#0B0A0C] text-white"
                : "border border-black/15 bg-white text-[#4E4955]"
            }`}
          >
            Browse Catalog ({products.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("wishlist")}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-5 text-xs font-semibold uppercase tracking-[0.14em] transition ${
              tab === "wishlist"
                ? "bg-[#0B0A0C] text-white"
                : "border border-black/15 bg-white text-[#4E4955]"
            }`}
          >
            <Heart className="h-3.5 w-3.5" aria-hidden="true" />
            Wishlist ({wishlistIds.length})
          </button>
        </div>
      </div>

      {/* Honest Seller Availability Disclosure */}
      <div className="mt-5 flex items-start gap-3 rounded-2xl border border-[#C89B8B]/40 bg-[#F4EFE8] px-4 py-3 text-xs text-[#3C3643]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#8E6254]" aria-hidden="true" />
        <p>
          <strong>Availability &amp; Affiliate Transparency:</strong> Products
          listed below are curated from approved partner catalogs. Real-time
          inventory is never claimed as &ldquo;In Stock&rdquo; unless a live
          merchant inventory feed is connected — verify exact stock and final
          checkout price on the seller&apos;s site via the purchase link.
        </p>
      </div>

      {/* Search & Category Filter */}
      <search className="mt-6 space-y-4">
        <div className="relative max-w-xl">
          <label htmlFor="market-search" className="visually-hidden">
            Search marketplace designers, garments, or fabrics
          </label>
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#65606C]"
            aria-hidden="true"
          />
          <input
            id="market-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Banarasi saree, cashmere blazer, Atelier Noir..."
            className="min-h-[48px] w-full rounded-full border border-black/12 bg-white pl-11 pr-4 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] ${
              selectedCategory === "all"
                ? "bg-[#0B0A0C] text-white"
                : "border border-black/10 bg-white text-[#4E4955]"
            }`}
          >
            All Categories
          </button>
          {CLOTHING_CATEGORIES.filter(
            (c) => c.slug !== "footwear" && c.slug !== "accessories"
          ).map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => setSelectedCategory(c.slug)}
              className={`rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] ${
                selectedCategory === c.slug
                  ? "bg-[#0B0A0C] text-white"
                  : "border border-black/10 bg-white text-[#4E4955]"
              }`}
            >
              {c.shortLabel}
            </button>
          ))}
        </div>
      </search>

      {/* Product Grid */}
      <section aria-label="Marketplace products" className="mt-8">
        {visibleProducts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-black/15 bg-white p-12 text-center">
            <p className="font-editorial text-2xl text-[#0B0A0C]">
              {tab === "wishlist"
                ? "Your shopping wishlist is empty"
                : "No designer pieces match that filter"}
            </p>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => {
              const wishlisted = wishlistIds.includes(product.id);
              const sizeEst = computeSizeRecommendation(
                profile.measurements,
                product
              );

              return (
                <article
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-black/10 bg-white shadow-xs transition hover:border-[#C89B8B]/70 hover:shadow-md"
                >
                  <div className="relative aspect-[3/4] bg-[#FAF8F5] p-5">
                    <img
                      src={product.imageUrl}
                      alt={product.title}
                      loading="lazy"
                      className="h-full w-full object-contain"
                    />
                    <div className="absolute left-3 top-3 flex flex-col gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#0B0A0C]/85 px-2.5 py-1 text-[10px] font-semibold text-white">
                        <CheckCircle2
                          className="h-3 w-3 text-[#DFB6A7]"
                          aria-hidden="true"
                        />
                        Approved Seller
                      </span>
                      <span className="rounded-full bg-white/92 px-2.5 py-0.5 text-[10px] font-medium text-[#5E5866] ring-1 ring-black/10">
                        {product.availabilityStatus === "verified_in_stock"
                          ? "Verified In Stock"
                          : "Verify Stock at Seller"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleWishlist(product.id)}
                      aria-label={
                        wishlisted
                          ? `Remove ${product.title} from wishlist`
                          : `Save ${product.title} to wishlist`
                      }
                      aria-pressed={wishlisted}
                      className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 shadow-xs"
                    >
                      <Heart
                        className={`h-4 w-4 ${
                          wishlisted
                            ? "fill-[#C89B8B] text-[#C89B8B]"
                            : "text-[#0B0A0C]"
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between text-xs text-[#65606C]">
                      <span className="font-semibold text-[#8E6254]">
                        {product.seller.brandName} · {product.seller.originCity}
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-medium text-[#0B0A0C]">
                        <Star
                          className="h-3 w-3 fill-[#C89B8B] text-[#C89B8B]"
                          aria-hidden="true"
                        />
                        {product.seller.rating}
                      </span>
                    </div>

                    <h2 className="mt-1.5 font-editorial text-2xl font-semibold text-[#0B0A0C]">
                      {product.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-xs text-[#5E5866]">
                      {product.description}
                    </p>

                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-lg font-bold text-[#0B0A0C]">
                        {formatInr(product.priceInr)}
                      </span>
                      {product.compareAtPriceInr && (
                        <span className="text-xs text-[#8A8492] line-through">
                          {formatInr(product.compareAtPriceInr)}
                        </span>
                      )}
                      <span className="ml-auto text-[11px] text-[#65606C]">
                        {product.priceComparisons.length} retailer listing
                        {product.priceComparisons.length > 1 ? "s" : ""}
                      </span>
                    </div>

                    {sizeEst.recommendedSize && (
                      <div className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#EFEAF8] px-3 py-1.5 text-[11px] font-medium text-[#3B2E5B]">
                        <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
                        Est. Size Match: <strong>{sizeEst.recommendedSize}</strong>{" "}
                        ({sizeEst.confidence} match)
                      </div>
                    )}

                    <div className="mt-auto flex flex-wrap gap-2 pt-4">
                      {product.supportsLiveTryOn && (
                        <Link
                          href={`/try-on?garment=${encodeURIComponent(product.id)}`}
                          className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0B0A0C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#221F28]"
                        >
                          <Camera
                            className="h-3.5 w-3.5 text-[#DFB6A7]"
                            aria-hidden="true"
                          />
                          Try Virtually
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => setActiveProduct(product)}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center rounded-full border border-black/15 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#0B0A0C] hover:bg-[#EAE2D6]"
                      >
                        Details &amp; Prices
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* PRODUCT DETAILS, PRICE COMPARISON & SIZE CHART DIALOG */}
      <LuxuryDialog
        open={Boolean(activeProduct)}
        onClose={() => setActiveProduct(null)}
        title={activeProduct?.title || "Product Details"}
        subtitle={
          activeProduct
            ? `${activeProduct.seller.brandName} · ${activeProduct.fabric}`
            : undefined
        }
      >
        {activeProduct && activeSizeRec && (
          <div className="grid gap-6 md:grid-cols-12">
            <div className="space-y-4 md:col-span-5">
              <div className="aspect-[3/4] overflow-hidden rounded-2xl bg-[#FAF8F5] p-4 ring-1 ring-black/8">
                <img
                  src={activeProduct.imageUrl}
                  alt={activeProduct.title}
                  className="h-full w-full object-contain"
                />
              </div>

              <div className="flex gap-2">
                <Link
                  href={`/try-on?garment=${encodeURIComponent(activeProduct.id)}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#0B0A0C] px-4 text-xs font-semibold text-white"
                >
                  <Camera className="h-4 w-4 text-[#DFB6A7]" aria-hidden="true" />
                  Live Try-On
                </Link>
                <Link
                  href={`/try-on?mode=photo&garment=${encodeURIComponent(
                    activeProduct.id
                  )}`}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#D8CEF0] px-4 text-xs font-semibold text-[#0B0A0C]"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  AI Photo Try-On
                </Link>
              </div>
            </div>

            <div className="space-y-5 md:col-span-7">
              <p className="text-sm leading-relaxed text-[#4E4955]">
                {activeProduct.description}
              </p>

              {/* Size Recommendation Box */}
              <div className="rounded-2xl border border-[#D8CEF0] bg-[#F7F4FD] p-4">
                <div className="flex items-center justify-between">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3B2E5B]">
                    <Ruler className="h-4 w-4" aria-hidden="true" />
                    Measurement-Based Size Estimate
                  </p>
                  {activeSizeRec.recommendedSize && (
                    <span className="rounded-full bg-[#0B0A0C] px-3 py-0.5 text-xs font-bold text-white">
                      {activeSizeRec.recommendedSize}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-[#4E4955]">
                  {activeSizeRec.fitNote}
                </p>
                <p className="mt-1.5 text-[11px] text-[#6E6778]">
                  {activeSizeRec.disclaimer}
                </p>
              </div>

              {/* Accessible Garment Size Chart Table */}
              {activeProduct.sizeChart.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <caption className="mb-2 text-left text-xs font-semibold uppercase tracking-wider text-[#4E4955]">
                      Published Seller Measurement Chart (cm)
                    </caption>
                    <thead>
                      <tr className="border-b border-black/15 text-[#65606C]">
                        <th scope="col" className="py-2 pr-3">
                          Size
                        </th>
                        <th scope="col" className="py-2 pr-3">
                          Chest
                        </th>
                        <th scope="col" className="py-2 pr-3">
                          Waist
                        </th>
                        <th scope="col" className="py-2 pr-3">
                          Hip
                        </th>
                        <th scope="col" className="py-2">
                          Shoulder
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeProduct.sizeChart.map((row) => (
                        <tr
                          key={row.size}
                          className={`border-b border-black/8 ${
                            row.size === activeSizeRec.recommendedSize
                              ? "bg-[#EFEAF8]/60 font-semibold"
                              : ""
                          }`}
                        >
                          <th scope="row" className="py-2 pr-3 text-[#0B0A0C]">
                            {row.size}
                          </th>
                          <td className="py-2 pr-3">
                            {row.chestCm ? `${row.chestCm[0]}–${row.chestCm[1]}` : "—"}
                          </td>
                          <td className="py-2 pr-3">
                            {row.waistCm ? `${row.waistCm[0]}–${row.waistCm[1]}` : "—"}
                          </td>
                          <td className="py-2 pr-3">
                            {row.hipCm ? `${row.hipCm[0]}–${row.hipCm[1]}` : "—"}
                          </td>
                          <td className="py-2">
                            {row.shoulderCm
                              ? `${row.shoulderCm[0]}–${row.shoulderCm[1]}`
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Price Comparisons & Affiliate Redirection */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4E4955]">
                  Partner Price Comparison &amp; Purchase Redirect
                </h3>
                <ul className="mt-2 space-y-2">
                  {activeProduct.priceComparisons.map((entry) => (
                    <li
                      key={entry.retailer}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/10 bg-[#FAF8F5] px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#0B0A0C]">
                          {entry.retailer}
                        </p>
                        <p className="text-[11px] text-[#65606C]">{entry.note}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-bold text-[#0B0A0C]">
                          {formatInr(entry.priceInr)}
                        </span>
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer sponsored"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-rosegold-gradient px-3.5 py-1.5 text-xs font-bold text-[#0B0A0C]"
                        >
                          Visit Seller
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[#65606C]">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Affiliate link disclosure: External seller stock is unverified
                  until confirmed on the retailer&apos;s website.
                </p>
              </div>
            </div>
          </div>
        )}
      </LuxuryDialog>
    </div>
  );
}

export default function MarketplacePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-[#65606C]">
          Loading Marketplace...
        </div>
      }
    >
      <MarketplaceContent />
    </Suspense>
  );
}
