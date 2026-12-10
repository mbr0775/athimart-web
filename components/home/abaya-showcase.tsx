"use client";

import { useId, useState } from "react";
import { ArrowUpRight, Globe2, MoveRight } from "lucide-react";
import Link from "@/components/navigation/navigation-link";
import { ProductCard } from "@/components/products/product-card";
import { abayaOrigin } from "@/lib/products/abaya-storefront";
import { isAbayaProduct } from "@/lib/products/abaya-details";
import { editorialFont } from "@/lib/fonts";
import type { Product } from "@/types/product";
import styles from "./abaya-showcase.module.css";

interface AbayaShowcaseProps {
  products: Product[];
  collection?: boolean;
  hasError?: boolean;
}

export default function AbayaShowcase({ products, collection = false, hasError = false }: AbayaShowcaseProps) {
  const [selectedOrigin, setSelectedOrigin] = useState<string | null>(null);
  const id = useId();
  const abayas = products.filter(product => isAbayaProduct(product.category, product.subCategory));
  const origins = new Map<string, { label: string; count: number }>();
  for (const product of abayas) {
    const origin = abayaOrigin(product.attributes);
    if (!origin) continue;
    const key = origin.toLowerCase();
    const existing = origins.get(key);
    origins.set(key, { label: existing?.label ?? origin, count: (existing?.count ?? 0) + 1 });
  }
  const filtered = selectedOrigin === null ? abayas : abayas.filter(product => abayaOrigin(product.attributes).toLowerCase() === selectedOrigin);
  const visible = collection ? filtered : filtered.slice(0, 4);
  const Heading = collection ? "h1" : "h2";

  return (
    <section className={`${styles.section} ${editorialFont.variable}`} aria-labelledby={`${id}-title`} data-abaya-showcase data-home-static>
      <div className={styles.container}>
        {collection && <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
          <Link href="/">Home</Link><span aria-hidden="true">/</span><Link href="/category/fashion">Fashion</Link><span aria-hidden="true">/</span><span aria-current="page">Abayas</span>
        </nav>}
        <header className={styles.header}>
          <div className={styles.intro}>
            <p className={styles.eyebrow}><span aria-hidden="true" />AthiMart / The Abaya edit</p>
            <Heading id={`${id}-title`} className={styles.title}><span className="sr-only">Abayas. </span>Beautiful in every detail.<br /><em>Distinct in origin.</em></Heading>
            <p className={styles.description}>Discover abayas by where they’re imported from. Find your piece through its fabric, silhouette and finishing touches.</p>
          </div>
          <div className={styles.originNote}>
            <Globe2 size={30} strokeWidth={1.1} aria-hidden="true" />
            <p className={styles.noteTitle}>Every origin has a story.</p>
            <p>Import origins are provided by each seller. Explore the details that make every abaya its own.</p>
            {!collection && <Link href="/category/fashion/abayas">Explore all abayas <ArrowUpRight size={17} aria-hidden="true" /></Link>}
          </div>
        </header>
        <div className={styles.catalog}>
          <div className={styles.catalogHeading}><p>Find your abaya</p><span>Origin. Fabric. Finish.</span></div>
          {origins.size > 0 && <div className={styles.filterRow}>
            <span className={styles.filterLabel}><Globe2 size={15} aria-hidden="true" /> Browse by import origin</span>
            <div className={styles.filters} role="group" aria-label="Filter abayas by import origin">
              <button type="button" aria-pressed={selectedOrigin === null} aria-controls={`${id}-products`} onClick={() => setSelectedOrigin(null)}>All origins <span>{abayas.length}</span></button>
              {[...origins].sort((a, b) => a[1].label.localeCompare(b[1].label)).map(([key, origin]) => <button type="button" key={key} aria-pressed={selectedOrigin === key} aria-controls={`${id}-products`} onClick={() => setSelectedOrigin(key)}>{origin.label} <span>{origin.count}</span></button>)}
            </div>
          </div>}
          <p className={styles.results} role="status">{hasError ? "The collection is temporarily unavailable." : visible.length > 0 ? `Showing ${visible.length} of ${filtered.length} abayas${selectedOrigin ? ` · ${origins.get(selectedOrigin)?.label ?? ""}` : ""}` : "New pieces will appear here as sellers add them."}</p>
          <div id={`${id}-products`} className={styles.grid}>
            {visible.map(product => <ProductCard key={product.id} product={product} />)}
          </div>
          {visible.length === 0 && <div className={styles.empty}><Globe2 size={32} strokeWidth={1.2} aria-hidden="true" /><h3>{hasError ? "A little pause in the edit" : "A new edit is on its way"}</h3><p>{hasError ? "Please try again shortly to explore the abaya collection." : "Explore our fashion collection while sellers prepare their abaya listings."}</p><Link href="/category/fashion">Explore fashion <MoveRight size={16} aria-hidden="true" /></Link></div>}
          {!collection && visible.length > 0 && <div className={styles.footer}><p>A closer look makes all the difference.</p><Link href="/category/fashion/abayas">Shop the Abaya edit <MoveRight size={18} aria-hidden="true" /></Link></div>}
        </div>
      </div>
    </section>
  );
}
