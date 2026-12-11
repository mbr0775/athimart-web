"use client";

import { useProductVariantSelection } from "@/lib/hooks/use-product-variant-selection";
import { readProductVideo } from "@/lib/products/product-video";
import Link from "@/components/navigation/navigation-link";
import { ArrowLeft, ArrowUpRight, ChevronRight, Globe2, Ruler, ShoppingBag, Store, Truck } from "lucide-react";
import AddToCartButton from "@/components/cart/add-to-cart-button";
import { ProductGallery } from "./product-gallery";
import { abayaAttribute, abayaOrigin, abayaSpecifications, abayaTitle } from "@/lib/products/abaya-storefront";
import { readVariant } from "@/lib/products/product-variants";
import ClothingVariantPicker from "./clothing-variant-picker";
import { getShopPath } from "@/lib/shops/shop-identity";
import type { VariantOption } from "@/lib/products/product-variant-service";
import type { Product } from "@/types/product";
import { editorialFont } from "@/lib/fonts";
import styles from "./abaya-product-view.module.css";
import { fashionImportCountry, IMPORT_COUNTRY_LABEL } from "@/lib/products/fashion-details";

const money = (value: number) => `Rs ${new Intl.NumberFormat("en-LK", { maximumFractionDigits: 2 }).format(value)}`;

export default function AbayaProductView({ product: initialProduct, variants: initialVariants }: { product: Product; variants: VariantOption[] }) {
  const { product, variants, video, mediaKey, selectVariant } = useProductVariantSelection(initialProduct, initialVariants);
  const title = abayaTitle(product);
  const collection = abayaAttribute(product.attributes, "Collection");
  const origin = abayaOrigin(product.attributes);
  const specifications = abayaSpecifications(product.attributes);
  const selected = readVariant(product.attributes).values;
  const hasPrice = product.prices.LKR > 0;
  const onOffer = hasPrice && product.originalPrices.LKR > product.prices.LKR && product.discountPercent > 0;
  const overview = specifications.filter(({ label }) => ["Fabric", "Design or work",
    fashionImportCountry(product.attributes) ? IMPORT_COUNTRY_LABEL : "Imported from"].includes(label));
  return (
    <article className={`${styles.page} ${editorialFont.variable}`} data-product-presentation="abaya">
      <div className={styles.container}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
          <ol>
            <li><Link href="/">Home</Link></li><li aria-hidden="true"><ChevronRight size={12} /></li>
            <li><Link href="/category/fashion">Fashion</Link></li><li aria-hidden="true"><ChevronRight size={12} /></li>
            <li><Link href="/category/fashion/abayas">Abayas</Link></li><li aria-hidden="true"><ChevronRight size={12} /></li>
            <li aria-current="page">{title}</li>
          </ol>
        </nav>
        <div className={styles.main}>
          <ProductGallery key={mediaKey} images={product.imageUrls} video={video} productName={title}
            companyName={product.brand || product.companyName || "AthiMart"} fallbackEmoji={product.emoji}
            discountPercent={onOffer ? product.discountPercent : 0} presentation="fashion" />
          <section className={styles.details} aria-labelledby="product-title">
            <p className={styles.eyebrow}>The Abaya edit</p>
            {collection && <p className={styles.collection}>{collection}</p>}
            <h1 id="product-title" className={styles.title}>{title}</h1>
            <div className={styles.origin}>
              <Globe2 size={25} strokeWidth={1.2} aria-hidden="true" />
              <div><p>Imported from</p><strong>{origin || "Origin not specified"}</strong><span>{origin ? "Import origin provided by the seller" : "This seller has not added an import origin yet"}</span></div>
            </div>
            {product.sellerName && <p className={styles.seller}>Sold by {product.shopId
              ? <Link href={getShopPath(product.shopId)}>{product.sellerName} <ArrowUpRight size={13} aria-hidden="true" /></Link>
              : product.sellerName}</p>}
            {overview.length > 0 && <dl className={styles.overview}>{overview.map(({ label, value }) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}</dl>}
            <div className={styles.purchase}>
              <p className={styles.priceLabel}>{onOffer ? "Offer price" : "Price"}{selected.size ? ` · Size ${selected.size}` : ""}{selected.colour ? ` · ${selected.colour}` : ""}</p>
              <div className={styles.priceRow}>
                <div className={styles.prices}>
                  <strong>{hasPrice ? money(product.prices.LKR) : "Price unavailable"}</strong>
                  {onOffer && <del><span className="sr-only">Original price </span>{money(product.originalPrices.LKR)}</del>}
                </div>
                {onOffer && <span className={styles.offer}>Save {money(product.originalPrices.LKR - product.prices.LKR)}</span>}
              </div>
              <ClothingVariantPicker product={product} variants={variants} fitHref="#abaya-size-and-fit" onSelect={selectVariant} />
              <p className={styles.stock} data-unavailable={product.stock <= 0}>
                <span aria-hidden="true" />{product.stock > 0
                  ? `${product.stock} in stock${selected.size ? ` in size ${selected.size}` : ""}${selected.colour ? ` · ${selected.colour}` : ""}`
                  : `${selected.size ? `Size ${selected.size}${selected.colour ? ` in ${selected.colour}` : ""} is` : "This Abaya is"} currently out of stock`}
              </p>
              <div className={styles.actions}>
                <AddToCartButton key={product.id} product={{ productId: product.id, slug: product.slug, name: product.name,
                  companyName: product.companyName, category: product.category, subCategory: product.subCategory,
                  imageUrl: product.imageUrls[0] ?? null, video: readProductVideo(product.attributes), emoji: product.emoji, unitPrice: product.prices.LKR,
                  stock: product.stock, currencyCode: "LKR" }} />
                <Link href="/cart" className={styles.bag} aria-label="View your shopping bag"><ShoppingBag size={21} aria-hidden="true" /></Link>
              </div>
              <p className={styles.note}>Price and availability are verified at checkout.</p>
            </div>
            <div className={styles.shoppingInfo}>
              <p><Truck size={18} aria-hidden="true" /><span>Delivery options are confirmed at checkout.{product.shippedBy && <> Shipped by {product.shippedBy}.</>}</span></p>
              {product.shopId && <p><Store size={18} aria-hidden="true" /><Link href={getShopPath(product.shopId)}>Explore this seller’s shop <ArrowUpRight size={13} aria-hidden="true" /></Link></p>}
            </div>
          </section>
        </div>
        <div className={styles.information}>
          <section aria-labelledby="abaya-details-heading">
            <p className={styles.eyebrow}>Fabric, finish &amp; the finer details</p>
            <h2 id="abaya-details-heading">About this Abaya</h2>
            {product.description.trim() && <p className={styles.description}>{product.description}</p>}
            {specifications.length > 0 && <dl className={styles.specifications}>{specifications.map(({ label, value }) => (
              <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
            ))}</dl>}
          </section>
          <section id="abaya-size-and-fit" className={styles.fit} aria-labelledby="abaya-fit-heading">
            <Ruler size={25} strokeWidth={1.4} aria-hidden="true" />
            <h2 id="abaya-fit-heading">Find your fit</h2>
            <p>Sizes follow this seller’s sizing. Check the measurements and fit in the product description before ordering.</p>
            {selected.size && <p className={styles.fitSelected}>You’re viewing size <strong>{selected.size}</strong>{selected.colour ? ` in ${selected.colour}` : ""}.</p>}
            <Link href="/category/fashion/abayas"><ArrowLeft size={15} aria-hidden="true" />Explore more Abayas</Link>
          </section>
        </div>
      </div>
    </article>
  );
}
