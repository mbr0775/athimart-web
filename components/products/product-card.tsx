// components/products/product-card.tsx

import Image from "next/image";
import ProductVideoPreview, { ProductVideoPoster } from "./product-video-preview";
import { readProductVideo } from "@/lib/products/product-video";
import Link from "@/components/navigation/navigation-link";
import {
  ArrowUpRight,
  CheckCircle2,
  CircleX,
  Globe2,
} from "lucide-react";

import { getProductPath } from "@/lib/products/product-url";
import type { Product } from "@/types/product";
import styles from "./product-card.module.css";
import { isAbayaProduct } from "@/lib/products/abaya-details";
import { abayaAttribute, abayaOrigin } from "@/lib/products/abaya-storefront";
import { readVariant } from "@/lib/products/product-variants";
import { fashionImportCountry } from "@/lib/products/fashion-details";

interface ProductCardProps {
  product: Product;
  priority?: boolean;
  variant?: "default" | "editorial";
}

/**
 * Format Sri Lankan product prices.
 *
 * Example:
 * 2000 → Rs 2,000
 */
function formatLkr(value: number): string {
  const formattedAmount = new Intl.NumberFormat(
    "en-LK",
    {
      maximumFractionDigits: 0,
    }
  ).format(value);

  return `Rs ${formattedAmount}`;
}

export function ProductCard({
  product,
  priority = false,
  variant = "editorial",
}: Readonly<ProductCardProps>) {
  const video = readProductVideo(product.attributes);
  const currentPrice = product.prices.LKR;
  const originalPrice =
    product.originalPrices.LKR;

  const hasPrice = currentPrice > 0;

  const hasDiscount =
    hasPrice &&
    product.discountPercent > 0 &&
    originalPrice > currentPrice;

  const isOutOfStock = product.stock <= 0;
  const sellerName = product.sellerName;
  const shippedBy = product.shippedBy?.trim();

  const brandName =
    product.brand ??
    product.companyName;

  const productType =
    product.subCategory ||
    product.category;
  const abaya = isAbayaProduct(product.category, product.subCategory);
  const collection = abaya ? abayaAttribute(product.attributes, "Collection") : "";
  const fabric = abaya ? abayaAttribute(product.attributes, "Material") : "";
  const design = abaya ? abayaAttribute(product.attributes, "Design or work") : "";
  const origin = abaya ? abayaOrigin(product.attributes) : "";
  const currentSize = abaya ? readVariant(product.attributes).values.size : undefined;
  const importCountry = product.category === "Fashion" ? fashionImportCountry(product.attributes) : "";
  const sizes = product.availableSizes ?? (currentSize ? [currentSize] : []);
  const fashionDetails = (abaya && (fabric || design || sizes.length > 0)) || (!abaya && importCountry) ? (
    <div className={styles.fashionDetails}>
      {fabric && <p>{fabric}</p>}
      {design && <p>{design}</p>}
      {abaya && sizes.length > 0 && <p>Sizes <span>{sizes.join(" · ")}</span></p>}
      {!abaya && importCountry && <p>Imported from <span>{importCountry}</span></p>}
    </div>
  ) : null;

  if (variant === "editorial") {
    return (
      <article className={styles.card} data-product-presentation={abaya ? "abaya" : undefined}>
        <Link href={getProductPath(product)} aria-label={`View ${product.name}`} className={styles.productLink}>
          <div className={styles.imageStage}>
            {product.imageUrls[0] ? (
              <Image
                src={product.imageUrls[0]}
                alt={`${product.name} by ${brandName}`}
                fill
                priority={priority}
                sizes="(max-width: 767px) 45vw, (max-width: 1023px) 30vw, 22vw"
                className={styles.image}
              />
            ) : video ? <ProductVideoPoster video={video} name={product.name} className={styles.image} /> : (
              <div className={styles.placeholder}>
                <span aria-hidden="true">{product.emoji || "📦"}</span>
                <span className="sr-only">No product image available</span>
              </div>
            )}
            <div className={styles.badges}>
              {hasDiscount && <span className={styles.discountBadge}>{product.discountPercent}% off</span>}
              {isOutOfStock && <span className={styles.stockBadge}>Out of stock</span>}
            </div>
            <span className={styles.imageCta} aria-hidden="true">
              Take a closer look <ArrowUpRight size={16} />
            </span>
          </div>
          <div className={styles.details}>
            {abaya && <div className={styles.importOrigin}><Globe2 size={15} strokeWidth={1.4} aria-hidden="true" /><div><span>Imported from</span><strong>{origin || "Origin not specified"}</strong></div></div>}
            <p className={styles.category}>{abaya ? collection || "The Abaya edit" : `${brandName} · ${productType}`}</p>
            <h3 className={styles.productName}>{product.name}</h3>
            {fashionDetails}
            <p className={styles.sellerName}>{sellerName ? `Sold by ${sellerName}` : "Seller not listed"}</p>
            {shippedBy && <p className={styles.shippedBy}>Shipped by {shippedBy}</p>}
            <div className={styles.cardFooter}>
              <div>
                <div className={styles.priceRow}>
                  <span className={styles.price}>{hasPrice ? formatLkr(currentPrice) : "Price unavailable"}</span>
                  {hasDiscount && (
                    <span className={styles.originalPrice}>
                      <span className="sr-only">Original price </span><s>{formatLkr(originalPrice)}</s>
                    </span>
                  )}
                </div>
                <p className={styles.availability} data-unavailable={isOutOfStock}>
                  {isOutOfStock ? "Currently unavailable" : `${product.stock} in stock`}
                </p>
              </div>
              <span className={styles.productArrow} aria-hidden="true"><ArrowUpRight size={18} /></span>
            </div>
          </div>
        </Link>
        <ProductVideoPreview video={video} name={product.name} />
      </article>
    );
  }

  return (
    <article className="group relative h-full min-w-0">
      <Link
        data-product-presentation={abaya ? "abaya" : undefined}
        href={getProductPath(product)}
        aria-label={`View ${product.name}`}
        className="flex h-full flex-col overflow-hidden border border-[var(--border)] bg-[var(--surface)] transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-[var(--black)] hover:shadow-[0_18px_45px_rgba(23,23,23,0.11)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--black)]"
      >
        {/* Product image */}
        <div className="relative aspect-[4/5] overflow-hidden border-b border-[var(--border)] bg-[var(--surface)]">
          {product.imageUrls[0] ? (
            <Image
              src={product.imageUrls[0]}
              alt={`${product.name} by ${brandName}`}
              fill
              priority={priority}
              sizes="
                (max-width: 767px) 50vw,
                (max-width: 1279px) 33vw,
                380px
              "
              className="object-contain p-3 transition-transform duration-500 ease-out group-hover:scale-[1.045] sm:p-4"
            />
          ) : video ? <ProductVideoPoster video={video} name={product.name} /> : (
            <div className="flex h-full items-center justify-center text-5xl">
              <span aria-hidden="true">
                {product.emoji}
              </span>

              <span className="sr-only">
                No product image available
              </span>
            </div>
          )}

          {/* Discount badge */}
          {product.discountPercent > 0 && (
            <span className="absolute left-0 top-0 z-10 bg-[var(--sale)] px-3 py-2 font-body text-[9px] font-semibold uppercase tracking-[0.18em] text-white">
              {product.discountPercent}% off
            </span>
          )}

          {/* Out-of-stock overlay */}
          {isOutOfStock && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/80 backdrop-blur-[1px]">
              <span className="athimart-label border border-[var(--black)] bg-[var(--surface)] px-4 py-2.5 text-center">
                Out of stock
              </span>
            </div>
          )}
        </div>

        {/* Product information */}
        <div className="flex flex-1 flex-col p-3.5 sm:p-5">
          {abaya && <div className={styles.importOrigin}><Globe2 size={15} strokeWidth={1.4} aria-hidden="true" /><div><span>Imported from</span><strong>{origin || "Origin not specified"}</strong></div></div>}
          <div>
            <p className="truncate font-body text-[9px] font-semibold uppercase leading-normal tracking-[0.2em] text-[var(--text-muted)] sm:text-[10px]">
              {brandName}
            </p>

            <h3 className="mt-1.5 line-clamp-2 font-editorial text-[21px] font-normal leading-[1.1] tracking-[-0.035em] text-[var(--text)] transition-opacity duration-200 group-hover:opacity-70 sm:mt-2 sm:text-[26px]">
              {product.name}
            </h3>

            <p className="mt-2 truncate font-body text-[9px] font-medium uppercase leading-normal tracking-[0.14em] text-[var(--text-muted)] sm:mt-2.5 sm:text-[10px]">
              {productType}
            </p>
            <p className={styles.sellerName}>{sellerName ? `Sold by ${sellerName}` : "Seller not listed"}</p>
            {fashionDetails}
            {shippedBy && <p className={styles.shippedBy}>Shipped by {shippedBy}</p>}
          </div>

          {/* Price and availability */}
          <div className="mt-auto pt-4 sm:pt-5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              {hasPrice ? (
                <>
                  <p className="font-body text-sm font-bold leading-tight text-[var(--text)] sm:text-lg">
                    {formatLkr(currentPrice)}
                  </p>

                  {hasDiscount && (
                    <p className="font-body text-[10px] leading-tight text-[var(--text-muted)] line-through sm:text-xs">
                      {formatLkr(
                        originalPrice
                      )}
                    </p>
                  )}
                </>
              ) : (
                <p className="font-body text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--warning)] sm:text-xs">
                  Price unavailable
                </p>
              )}
            </div>

            <div
              className={`mt-3 inline-flex min-h-7 max-w-full items-center gap-1.5 border px-2 py-1 sm:gap-2 sm:px-2.5 ${
                isOutOfStock
                  ? "border-[var(--sale)] text-[var(--sale)]"
                  : "border-[var(--success)] text-[var(--success)]"
              }`}
            >
              {isOutOfStock ? (
                <CircleX
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={2}
                />
              ) : (
                <CheckCircle2
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                  strokeWidth={2}
                />
              )}

              <span className="truncate font-body text-[8px] font-semibold uppercase tracking-[0.11em] sm:text-[9px] sm:tracking-[0.14em]">
                {isOutOfStock
                  ? "Currently unavailable"
                  : `${product.stock} in stock`}
              </span>
            </div>
          </div>
        </div>
      </Link>
      <ProductVideoPreview video={video} name={product.name} />
    </article>
  );
}
