"use client";

import { Check, Ruler } from "lucide-react";
import Link from "@/components/navigation/navigation-link";
import { clothingChoices, clothingVariantOptions } from "@/lib/products/clothing-variants";
import { readVariant } from "@/lib/products/product-variants";
import { getProductPath } from "@/lib/products/product-url";
import type { VariantOption } from "@/lib/products/product-variant-service";
import type { Product } from "@/types/product";
import styles from "./clothing-variant-picker.module.css";

export default function ClothingVariantPicker({ product, variants, fitHref, onSelect }: {
  product: Product; variants: VariantOption[]; fitHref?: string; onSelect?: (product: Product) => void;
}) {
  const selected = readVariant(product.attributes).values;
  const options = clothingVariantOptions(product, variants);
  if (!options.length) return null;
  const { basic, sizeChoices, colourChoices } = clothingChoices(options, selected, product.id);
  const money = (value: number) => `Rs ${new Intl.NumberFormat("en-LK", { maximumFractionDigits: 2 }).format(value)}`;
  return (
    <section className={styles.picker} aria-label="Choose clothing size and colour">
      <div className={styles.heading}>
        <h2>{sizeChoices.length ? "Choose your size" : "Choose your option"}</h2>
        {fitHref && <a href={fitHref}><Ruler size={15} aria-hidden="true" />Size &amp; fit</a>}
      </div>
      {basic && sizeChoices.length > 0 && <ul className={styles.choices} aria-label="Clothing sizes">
        {sizeChoices.map(({ size, option, inStock, selected: current }) => <li key={size}>
          <Link href={getProductPath(option.product)} scroll={false} aria-current={current ? "page" : undefined}
            onNavigate={onSelect && option.details ? event => { event.preventDefault(); onSelect(option.details!); } : undefined}
            aria-label={`Size ${size}${option.values.colour ? `, ${option.values.colour}` : ""}, ${inStock ? "available" : "out of stock"}`}
            data-unavailable={!inStock}>
            <span>{size}{current && <Check size={14} aria-hidden="true" />}</span>
            {!inStock && <small>Sold out</small>}
          </Link>
        </li>)}
      </ul>}
      {basic && colourChoices.length > 0 && <>
        <h3 className={styles.colourHeading}>{selected.size ? `Colours for size ${selected.size}` : "Choose your colour"}</h3>
        <ul className={styles.choices} aria-label={selected.size ? `Colours for size ${selected.size}` : "Clothing colours"}>
          {colourChoices.map(({ colour, option, selected: current }) => <li key={colour}>
            <Link href={getProductPath(option.product)} scroll={false} aria-current={current ? "page" : undefined}
              onNavigate={onSelect && option.details ? event => { event.preventDefault(); onSelect(option.details!); } : undefined}
              aria-label={`${colour}${selected.size ? `, size ${selected.size}` : ""}, ${option.product.unitPrice > 0 ? money(option.product.unitPrice) : "price unavailable"}, ${option.product.stock > 0 ? `${option.product.stock} in stock` : "out of stock"}`}
              data-unavailable={option.product.stock <= 0}>
              <span>{colour}{current && <Check size={14} aria-hidden="true" />}</span>
              {option.product.stock <= 0 && <small>Sold out</small>}
            </Link>
          </li>)}
        </ul>
        <p className={styles.help}>Only colours listed for {selected.size ? `size ${selected.size}` : "this option"} are shown.</p>
      </>}
      {!basic && <ul className={styles.choices} aria-label="Clothing combinations">
        {options.map(option => <li key={option.product.productId}>
          <Link href={getProductPath(option.product)} scroll={false} aria-current={option.product.productId === product.id ? "page" : undefined}
            onNavigate={onSelect && option.details ? event => { event.preventDefault(); onSelect(option.details!); } : undefined}
            data-unavailable={option.product.stock <= 0}>
            <span>{option.label}</span><small>{money(option.product.unitPrice)}{option.product.stock <= 0 ? " · Sold out" : ""}</small>
          </Link>
        </li>)}
      </ul>}
      <p className={styles.selected}>{selected.size ? `Selected size: ${selected.size}` : "Selected option"}{selected.colour ? ` · ${selected.colour}` : ""}</p>
    </section>
  );
}
