// app/(store)/category/[categorySlug]/[subcategorySlug]/[productSlug]/page.tsx

import type { Metadata } from "next";
import {
  notFound,
  permanentRedirect,
} from "next/navigation";
import { cache } from "react";

import { findProductVariants } from "@/lib/products/product-variant-service";
import AbayaProductView from "@/components/products/abaya-product-view";
import ProductDetailView from "@/components/products/product-detail-view";
import { isAbayaProduct } from "@/lib/products/abaya-details";
import { siteConfig } from "@/config/site";
import {
  getProductBySlug,
} from "@/lib/products/product-service";
import {
  getProductPath,
} from "@/lib/products/product-url";
import type { Product } from "@/types/product";

/**
 * Product pages use request-time rendering.
 *
 * The shared AthiMart storefront header reads the
 * current Supabase authentication session from cookies,
 * so this route must not be statically rendered.
 */
export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{
    categorySlug: string;
    subcategorySlug: string;
    productSlug: string;
  }>;
}

/**
 * Reuse the product query between generateMetadata()
 * and the product page during the same render.
 */
const getProduct = cache(
  getProductBySlug
);

/**
 * Create fallback product copy when the database
 * does not yet contain a full description.
 */
function createFallbackDescription(
  product: Product
): string {
  const brandName =
    product.brand ??
    product.companyName;

  return `Explore ${product.name} by ${brandName}. View its current AthiMart price, availability, product images, specifications and marketplace information.`;
}

/**
 * Content displayed visibly on the product page.
 */
function getVisibleDescription(
  product: Product
): string {
  return (
    product.description.trim() ||
    createFallbackDescription(
      product
    )
  );
}

/**
 * Metadata descriptions should be useful
 * but not excessively long.
 */
function getMetadataDescription(
  product: Product
): string {
  const description =
    product.seoDescription?.trim() ||
    product.description.trim() ||
    createFallbackDescription(
      product
    );

  if (
    description.length <= 160
  ) {
    return description;
  }

  return `${description
    .slice(0, 157)
    .trimEnd()}...`;
}

/**
 * Generate unique SEO metadata
 * for each product.
 */
export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const {
    productSlug,
  } = await params;

  const product =
    await getProduct(
      productSlug
    );

  if (!product) {
    notFound();
  }

  const canonicalPath =
    getProductPath(product);

  const description =
    getMetadataDescription(
      product
    );

  const brandName =
    product.brand ??
    product.companyName;

  const title =
    product.seoTitle?.trim() ||
    `${product.name} by ${brandName}`;

  const socialImage =
    product.imageUrls[0] ||
    siteConfig.socialImage;

  return {
    title,
    description,

    alternates: {
      canonical:
        canonicalPath,
    },

    openGraph: {
      type: "website",
      url: canonicalPath,
      siteName:
        siteConfig.name,
      title,
      description,
      images: [
        {
          url: socialImage,
          alt: `${product.name} by ${brandName}`,
        },
      ],
    },

    twitter: {
      card:
        "summary_large_image",
      title,
      description,
      images: [
        socialImage,
      ],
    },
  };
}

export default async function ProductPage({
  params,
}: ProductPageProps) {
  const {
    categorySlug,
    subcategorySlug,
    productSlug,
  } = await params;

  const product =
    await getProduct(
      productSlug
    );

  if (!product) {
    notFound();
  }

  const canonicalPath =
    getProductPath(product);

  const requestedPath = [
    "/category",
    categorySlug,
    subcategorySlug,
    productSlug,
  ].join("/");

  /**
   * Redirect incorrect or outdated category
   * paths to the permanent canonical URL.
   */
  if (
    requestedPath !==
    canonicalPath
  ) {
    permanentRedirect(
      canonicalPath
    );
  }

  const variants = await findProductVariants(product);
  const currentPrice = product.prices.LKR;
  const hasPrice = currentPrice > 0;
  const isOutOfStock = product.stock <= 0;
  const visibleDescription = getVisibleDescription(product);
  const brandName = product.brand ?? product.companyName;

  const absoluteProductUrl =
    new URL(
      canonicalPath,
      siteConfig.url
    ).toString();

  const absoluteHomeUrl =
    new URL(
      "/",
      siteConfig.url
    ).toString();

  const absoluteCategoryUrl =
    new URL(
      `/category/${categorySlug}`,
      siteConfig.url
    ).toString();

  const absoluteSubcategoryUrl =
    new URL(
      `/category/${categorySlug}/${subcategorySlug}`,
      siteConfig.url
    ).toString();

  const fallbackImage =
    new URL(
      siteConfig.socialImage,
      siteConfig.url
    ).toString();

  const productImages =
    product.imageUrls.length >
    0
      ? product.imageUrls
      : [fallbackImage];

  /**
   * Only include Offer structured data
   * when a valid price exists.
   *
   * The shippingDetails block references
   * AthiMart's global ShippingService
   * declared on the homepage OnlineStore
   * structured data.
   */
  const offerJsonLd =
    hasPrice
      ? {
          "@type":
            "Offer",

          url:
            absoluteProductUrl,

          priceCurrency:
            "LKR",

          price:
            currentPrice.toFixed(
              2
            ),

          availability:
            isOutOfStock
              ? "https://schema.org/OutOfStock"
              : "https://schema.org/InStock",

          itemCondition:
            "https://schema.org/NewCondition",

          shippingDetails: {
            "@type":
              "OfferShippingDetails",

            hasShippingService: {
              "@id":
                `${siteConfig.url}/#standard-shipping`,
            },
          },

          hasMerchantReturnPolicy: {
            "@id":
              `${siteConfig.url}/#return-policy`,
          },
        }
      : undefined;

  const productJsonLd = {
    "@context":
      "https://schema.org",

    "@type":
      "Product",

    name:
      product.name,

    description:
      visibleDescription,

    image:
      productImages,

    sku:
      product.sku ??
      product.id,

    brand: {
      "@type":
        "Brand",

      name:
        brandName,
    },

    category:
      `${product.category} > ${product.subCategory}`,

    ...(offerJsonLd
      ? {
          offers:
            offerJsonLd,
        }
      : {}),
  };

  const breadcrumbJsonLd = {
    "@context":
      "https://schema.org",

    "@type":
      "BreadcrumbList",

    itemListElement: [
      {
        "@type":
          "ListItem",

        position: 1,

        name:
          "Home",

        item:
          absoluteHomeUrl,
      },
      {
        "@type":
          "ListItem",

        position: 2,

        name:
          product.category,

        item:
          absoluteCategoryUrl,
      },
      {
        "@type":
          "ListItem",

        position: 3,

        name:
          product.subCategory,

        item:
          absoluteSubcategoryUrl,
      },
      {
        "@type":
          "ListItem",

        position: 4,

        name:
          product.name,

        item:
          absoluteProductUrl,
      },
    ],
  };

  return (
    <>
      {/* Product structured data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html:
            JSON.stringify(
              productJsonLd
            ).replace(
              /</g,
              "\\u003c"
            ),
        }}
      />

      {/* Breadcrumb structured data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html:
            JSON.stringify(
              breadcrumbJsonLd
            ).replace(
              /</g,
              "\\u003c"
            ),
        }}
      />

      {isAbayaProduct(product.category, product.subCategory) ? <AbayaProductView key={product.id} product={product} variants={variants} /> : (
      <ProductDetailView key={product.id} product={product} variants={variants} />
      )}
    </>
  );
}
