"use client";

import Link from "@/components/navigation/navigation-link";
import { ArrowLeft, ArrowUpRight, CheckCircle2, ChevronRight, CircleX, PackageCheck, ShieldCheck, ShoppingBag, Truck } from "lucide-react";
import { getShopPath } from "@/lib/shops/shop-identity";
import { productSpecifications, readVariant, variantSummary } from "@/lib/products/product-variants";
import AddToCartButton from "@/components/cart/add-to-cart-button";
import { ProductGallery } from "./product-gallery";
import { IMPORT_COUNTRY_LABEL } from "@/lib/products/fashion-details";
import { isClothingProduct } from "@/lib/products/clothing-variants";
import ClothingVariantPicker from "./clothing-variant-picker";
import { getProductPath, getProductRouteParams } from "@/lib/products/product-url";
import { useProductVariantSelection } from "@/lib/hooks/use-product-variant-selection";
import type { VariantOption } from "@/lib/products/product-variant-service";
import type { Product } from "@/types/product";
import { editorialFont } from "@/lib/fonts";
import styles from "./product-detail.module.css";

function formatLkr(
  value: number
): string {
  const formattedAmount =
    new Intl.NumberFormat(
      "en-LK",
      {
        maximumFractionDigits: 2,
      }
    ).format(value);

  return `Rs ${formattedAmount}`;
}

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

function formatAttributeValue(
  value: unknown
): string {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }

  if (
    Array.isArray(value)
  ) {
    return value
      .map((item) =>
        String(item)
      )
      .join(", ");
  }

  if (
    value !== null &&
    typeof value === "object"
  ) {
    return Object.entries(
      value
    )
      .map(
        ([key, item]) => {
          const readableKey =
            key
              .replaceAll(
                "_",
                " "
              )
              .replace(
                /\b\w/g,
                (character) =>
                  character.toUpperCase()
              );

          return `${readableKey}: ${String(
            item
          )}`;
        }
      )
      .join(", ");
  }

  return "Not specified";
}

/**
 * Convert attribute field names
 * into readable labels.
 */
function formatAttributeLabel(
  label: string
): string {
  return label
    .replaceAll("_", " ")
    .replace(
      /\b\w/g,
      (character) =>
        character.toUpperCase()
    );
}

export default function ProductDetailView({ product: initialProduct, variants: initialVariants }: { product: Product; variants: VariantOption[] }) {
  const { product, variants, video, mediaKey, selectVariant } = useProductVariantSelection(initialProduct, initialVariants);
  const { categorySlug, subcategorySlug } = getProductRouteParams(product);
  const currentOptions = readVariant(product.attributes).values;
  const currentOptionLabel = variantSummary(currentOptions);
  const packSizesOnly = variants.length > 1
    ? variants.every(({ values }) => values.packSize && Object.keys(values).length === 1)
    : Boolean(currentOptions.packSize && Object.keys(currentOptions).length === 1);
  const optionHeading = packSizesOnly ? "Pack size" : "Product options";
  const currentPrice =
    product.prices.LKR;

  const originalPrice =
    product.originalPrices.LKR;

  const hasPrice =
    currentPrice > 0;

  const hasDiscount =
    hasPrice && product.discountPercent >
      0 &&
    originalPrice >
      currentPrice;

  const isOutOfStock =
    product.stock <= 0;

  const visibleDescription =
    getVisibleDescription(
      product
    );

  const brandName =
    product.brand ??
    product.companyName;

  const attributeEntries =
    Object.entries(
      productSpecifications(product.attributes)
    ).filter(
      ([, value]) => {
        if (
          value === null ||
          value === undefined
        ) {
          return false;
        }

        if (
          typeof value ===
            "string" &&
          value.trim() === ""
        ) {
          return false;
        }

        return true;
      }
    ).sort(([first], [second]) => product.category === "Fashion"
      ? Number(second === IMPORT_COUNTRY_LABEL) - Number(first === IMPORT_COUNTRY_LABEL) : 0);

  return (
      <article className={`${styles.page} ${editorialFont.variable}`}>
        <div className={styles.container}>
          <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
            <ol>
              <li><Link href="/">Home</Link></li>
              <li aria-hidden="true"><ChevronRight size={11} /></li>
              <li><Link href={`/category/${categorySlug}`}>{product.category}</Link></li>
              <li aria-hidden="true"><ChevronRight size={11} /></li>
              <li><Link href={`/category/${categorySlug}/${subcategorySlug}`}>{product.subCategory}</Link></li>
              <li aria-hidden="true"><ChevronRight size={11} /></li>
              <li aria-current="page">{product.name}</li>
            </ol>
          </nav>

          <div className={styles.main}>
            <ProductGallery
              key={mediaKey}
              images={product.imageUrls} video={video}
              productName={product.name}
              companyName={brandName || "AthiMart"}
              fallbackEmoji={product.emoji}
              discountPercent={hasDiscount ? product.discountPercent : 0}
            />

            <section aria-labelledby="product-title" className={styles.details}>
              <div className={styles.headingTop}><p className={styles.eyebrow}>{brandName || "The AthiMart collection"}</p><span>{product.subCategory}</span></div>
              <h1 id="product-title" className={styles.title}>{product.name}<span aria-hidden="true">.</span></h1>
              {(product.model || product.sku) && <div className={styles.identifiers}>{product.model && <span>Model {product.model}</span>}{product.sku && <span>SKU {product.sku}</span>}</div>}
              <p className={styles.intro}>{visibleDescription.length > 200 ? `${visibleDescription.slice(0, 200).trimEnd()}…` : visibleDescription}</p>
              <a href="#product-description-heading" className={styles.readMore}>Discover the details <ArrowUpRight size={14} aria-hidden="true" /></a>

              {attributeEntries.length > 0 && <dl className={styles.quickFacts}>{attributeEntries.slice(0, 3).map(([label, value]) => <div key={label}><dt>{formatAttributeLabel(label)}</dt><dd>{formatAttributeValue(value)}</dd></div>)}</dl>}

              <div className={styles.purchase}>
                <div className={styles.priceRow}>
                  <div>
                    <p className={styles.priceLabel}>Your price</p>
                    {hasPrice ? <div className={styles.prices}><p className={styles.price}>{formatLkr(currentPrice)}</p>{hasDiscount && <del>{formatLkr(originalPrice)}</del>}</div> : <p className={styles.priceUnavailable}>Price unavailable</p>}
                  </div>
                  <span className={styles.stock} data-unavailable={isOutOfStock}>{isOutOfStock ? <CircleX size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}{isOutOfStock ? "Out of stock" : `${product.stock} in stock`}</span>
                </div>
                {hasDiscount && <p className={styles.savings}>A little more to love. <span>Save {formatLkr(originalPrice - currentPrice)}</span></p>}
                {isClothingProduct(product.category, product.subCategory)
                  ? <ClothingVariantPicker product={product} variants={variants} onSelect={selectVariant} />
                  : (variants.length > 1 || currentOptionLabel) && (
                  <div className={styles.packChoices}>
                    <p>{optionHeading}</p>
                    {variants.length > 1 ? <ul aria-label={optionHeading}>
                      {variants.map(({ label, product: option, details }) => (
                        <li key={option.productId}>
                          <Link href={getProductPath(option)} onNavigate={details ? event => { event.preventDefault(); selectVariant(details); } : undefined} aria-current={option.productId === product.id ? "page" : undefined}>
                            <span>{label}</span>
                            {option.unitPrice > 0 && <span>{formatLkr(option.unitPrice)}</span>}
                            {option.stock <= 0 && <span>Out of stock</span>}
                          </Link>
                        </li>
                      ))}
                    </ul> : <span className={styles.singlePackChoice}>{currentOptionLabel}</span>}
                  </div>
                )}
                <div className={styles.actions}>
                  <AddToCartButton key={product.id} product={{
                    productId: product.id,
                    slug: product.slug,
                    name: product.name,
                    companyName: product.companyName || "AthiMart",
                    category: product.category,
                    subCategory: product.subCategory,
                    imageUrl: product.imageUrls[0] ?? null, video,
                    emoji: product.emoji || "📦",
                    unitPrice: currentPrice,
                    stock: product.stock,
                    currencyCode: "LKR",
                  }} />
                  <Link href="/cart" className={styles.bagLink} aria-label="View your shopping bag"><ShoppingBag size={20} strokeWidth={1.5} aria-hidden="true" /></Link>
                </div>
                <p className={styles.purchaseNote}><ShieldCheck size={13} aria-hidden="true" />Price and availability verified at checkout.</p>
              </div>

              <ul className={styles.serviceList} aria-label="Shopping information">
                <li><Truck size={20} strokeWidth={1.4} aria-hidden="true" /><div><span>Made for your market</span><p>Delivery options are confirmed at checkout.</p></div></li>
                <li><PackageCheck size={20} strokeWidth={1.4} aria-hidden="true" /><div><span>From the marketplace</span>
                  <p>{product.sellerName ? (<>Sold by {product.shopId ? <Link className="underline underline-offset-2" href={getShopPath(product.shopId)}>{product.sellerName}</Link> : product.sellerName}</>) : "Seller not listed"}</p>
                  {product.shippedBy && <p>Shipped by {product.shippedBy}</p>}
                  </div></li>
              </ul>
              <div className={styles.collectionLink}><span>Part of the collection</span><Link href={`/category/${categorySlug}/${subcategorySlug}`}>{product.subCategory}<ArrowUpRight size={15} aria-hidden="true" /></Link></div>
            </section>
          </div>

          <div className={styles.information}>
            <section aria-labelledby="product-description-heading" className={styles.description}>
              <p className={styles.eyebrow}>Considered in every detail</p>
              <h2 id="product-description-heading" className={styles.sectionTitle}>Meet your next<br />everyday favourite.</h2>
              <p className={styles.descriptionText}>{visibleDescription}</p>
              <Link href={`/category/${categorySlug}/${subcategorySlug}`} className={styles.backLink}><ArrowLeft size={15} aria-hidden="true" />Explore more {product.subCategory}</Link>
            </section>
            {attributeEntries.length > 0 && <section aria-labelledby="product-specifications-heading" className={styles.specifications}>
              <p className={styles.eyebrow}>The finer points</p>
              <h2 id="product-specifications-heading" className={styles.sectionTitle}>At a glance.</h2>
              <dl>{attributeEntries.map(([label, value]) => <div key={label}><dt>{formatAttributeLabel(label)}</dt><dd>{formatAttributeValue(value)}</dd></div>)}</dl>
            </section>}
          </div>
        </div>
      </article>
  );
}
