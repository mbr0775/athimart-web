import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FeaturedProductsCarousel } from "@/components/home/featured-products-carousel";
import AbayaShowcase from "@/components/home/abaya-showcase";
import GalleryCoverflow from "@/components/home/gallery-coverflow";
import HeroCollectionSection from "@/components/home/hero-collection-section";
import HomeScrollReveal from "@/components/home/home-scroll-reveal";
import LatestProductsSection from "@/components/home/latest-products-section";
import MarketsSection from "@/components/home/markets-section";
import ProductDiscoverySection from "@/components/home/product-discovery-section";
import ShopCategorySection from "@/components/home/shop-category-section";
import StorefrontDeliverySection from "@/components/home/storefront-delivery-section";
import WhyAthiMartSection from "@/components/home/why-athimart-section";
import SellerShowcase from "@/components/home/seller-showcase";
import { siteConfig } from "@/config/site";
import { getHomeCategoryPreviews } from "@/lib/products/product-category-service";
import { getFeaturedDrops } from "@/lib/products/product-home-service";
import { getActiveProducts, getProductsBySubcategory } from "@/lib/products/product-service";
import { findHomeShops } from "@/lib/shops/shop-service";
import type { HomeShop } from "@/lib/shops/shop-service";
import type { CategoryPreviews } from "@/lib/products/product-category-service";
import type { Product } from "@/types/product";

const title = "AthiMart Online Marketplace";
const description = "Explore local sellers, groceries, technology, fashion and everyday essentials on AthiMart.";

export const metadata: Metadata = {
  title: "Online Marketplace for Local Shops and Everyday Essentials",
  description,
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: "/", siteName: siteConfig.name, title, description, images: [siteConfig.socialImage] },
  twitter: { card: "summary_large_image", title, description, images: [siteConfig.socialImage] },
};

function SectionPlaceholder({ height = 480 }: { height?: number }) {
  return <div aria-busy="true" aria-label="Loading marketplace section" style={{ minHeight: height }} />;
}

async function Sellers({ data }: { data: Promise<HomeShop[]> }) {
  return <SellerShowcase shops={await data} />;
}

async function Latest({ data }: { data: Promise<Product[]> }) {
  return <LatestProductsSection products={await data} />;
}

async function Abayas({ data }: { data: Promise<{ products: Product[]; hasError: boolean }> }) {
  return <AbayaShowcase {...await data} />;
}

async function Featured({ data }: { data: Promise<Product[]> }) {
  return <FeaturedProductsCarousel products={await data} />;
}

async function Categories({ data }: { data: Promise<CategoryPreviews> }) {
  return <ShopCategorySection previews={await data} anchorId={null} />;
}

async function Discovery({ data }: { data: Promise<Product[]> }) {
  return <ProductDiscoverySection products={await data} />;
}

export default async function StoreHomePage() {
  await connection();
  // Begin the independent reads together, but let the hero and each section
  // stream without waiting for the slowest database/photo lookup.
  const shops = findHomeShops().catch(() => []);
  const latest = getActiveProducts({ countryCode: "LK", limit: 10 }).catch(() => []);
  const featured = getFeaturedDrops({ countryCode: "LK", limit: 8 }).catch(() => []);
  const previews = getHomeCategoryPreviews("LK").catch(() => ({}));
  const abayas = getProductsBySubcategory({ categoryName: "Fashion", subcategoryName: "Abayas", countryCode: "LK", limit: 48 })
    .then(products => ({ products, hasError: false }), () => ({ products: [], hasError: true }));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "OnlineStore",
          name: siteConfig.name,
          url: siteConfig.url,
          description,
        }),
      }} />
      <HomeScrollReveal>
        <HeroCollectionSection />
        <Suspense fallback={<SectionPlaceholder height={500} />}><Sellers data={shops} /></Suspense>
        <Suspense fallback={<SectionPlaceholder height={650} />}><Latest data={latest} /></Suspense>
        <Suspense fallback={<SectionPlaceholder height={850} />}><Abayas data={abayas} /></Suspense>
        <Suspense fallback={<SectionPlaceholder />}><Featured data={featured} /></Suspense>
        <div id="categories" style={{ scrollMarginTop: 145 }}><Suspense fallback={<SectionPlaceholder height={1000} />}><Categories data={previews} /></Suspense></div>
        <GalleryCoverflow />
        <Suspense fallback={<SectionPlaceholder height={600} />}><Discovery data={latest} /></Suspense>
        <StorefrontDeliverySection />
        <MarketsSection />
        <WhyAthiMartSection />
      </HomeScrollReveal>
    </>
  );
}
