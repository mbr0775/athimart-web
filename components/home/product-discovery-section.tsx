import ProductVideoPreview, { ProductVideoPoster } from "@/components/products/product-video-preview";
import { readProductVideo } from "@/lib/products/product-video";
import Image from "next/image";
import Link from "@/components/navigation/navigation-link";
import { ArrowUpRight } from "lucide-react";

import { editorialFont } from "@/lib/fonts";
import { getProductPath } from "@/lib/products/product-url";
import type { Product } from "@/types/product";
import styles from "./product-discovery-section.module.css";

const categoryCards = [
  { id: "digital", name: "Digital devices", category: "Explore technology", href: "/category/digital-products", image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1000&q=85", price: null, sellerName: "", emoji: "", video: null },
  { id: "fashion", name: "Everyday style", category: "Explore fashion", href: "/category/fashion", image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=85", price: null, sellerName: "", emoji: "", video: null },
  { id: "audio", name: "Audio essentials", category: "Explore accessories", href: "/category/digital-products/audio-devices", image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=800&q=85", price: null, sellerName: "", emoji: "", video: null },
];

export default function ProductDiscoverySection({ products }: { products: Product[] }) {
  const catalogCards = products.slice(0, 3).map((product) => ({
    id: product.id,
    name: product.name,
    category: product.category,
    sellerName: product.sellerName,
    href: getProductPath(product),
    image: product.imageUrls[0],
    video: readProductVideo(product.attributes),
    price: product.prices.LKR > 0 ? `Rs ${product.prices.LKR.toLocaleString("en-LK")}` : null,
    emoji: product.emoji || "📦",
  }));
  const cards = catalogCards.length > 0 ? catalogCards : categoryCards;

  return (
    <section
      aria-labelledby="product-discovery-heading"
      data-home-static
      className={`${styles.section} ${editorialFont.variable}`}
    >
      <div className={styles.layout}>
        <div className={styles.copy}>
          <h2 id="product-discovery-heading" className={styles.heading}>
            Discover more
          </h2>
          <Link href="/shop" className={styles.shopLink}>
            Shop our products <ArrowUpRight size={20} aria-hidden="true" />
          </Link>
          <Link href="/#categories" className={styles.categoryLink}>Explore all categories</Link>
        </div>

        <div className={styles.productGrid} data-count={cards.length}>
          {cards.map((card, index) => (
            <div key={card.id} className={`${styles.cardShell} ${index === 0 ? styles.primaryCard : ""}`}>
            <Link
              href={card.href}
              aria-label={catalogCards.length > 0 ? `View ${card.name}` : `Browse ${card.name.toLowerCase()}`}
              className={`${styles.productCard} ${index === 0 ? styles.primaryCard : ""}`}
            >
              <div className={styles.productImage}>
                {card.image ? (
                  <Image
                    src={card.image}
                    alt={card.name}
                    fill
                    sizes={index === 0 ? "(max-width: 767px) calc(100vw - 40px), 28vw" : "(max-width: 767px) 45vw, 28vw"}
                    className={catalogCards.length > 0 ? styles.catalogImage : styles.categoryImage}
                  />
                ) : card.video ? <ProductVideoPoster video={card.video} name={card.name} className={styles.catalogImage} /> : (
                  <span className={styles.placeholder} aria-hidden="true">{card.emoji}</span>
                )}
              </div>
              <div className={styles.productDetails}>
                <p className={styles.productCategory}>{card.category}</p>
                <h3 className={styles.productName}>{card.name}</h3>
                {card.sellerName && <p className="mt-1 break-words text-xs">Sold by {card.sellerName}</p>}
                {card.price && <p className={styles.productPrice}>{card.price}</p>}
                <ArrowUpRight size={18} aria-hidden="true" className={styles.productArrow} />
              </div>
            </Link>
            <ProductVideoPreview video={card.video} name={card.name} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
