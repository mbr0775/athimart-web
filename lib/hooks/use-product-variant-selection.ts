"use client";

import { useState } from "react";
import { clothingVariantOptions } from "@/lib/products/clothing-variants";
import { getProductPath } from "@/lib/products/product-url";
import { readProductVideo } from "@/lib/products/product-video";
import type { VariantOption } from "@/lib/products/product-variant-service";
import type { Product } from "@/types/product";

export function useProductVariantSelection(initialProduct: Product, variants: VariantOption[]) {
  const [product, setProduct] = useState(initialProduct);
  const video = readProductVideo(product.attributes);
  const mediaKey = JSON.stringify([product.imageUrls, video?.url]);
  // Retain the original option even when it fell outside the variant query limit.
  const options = clothingVariantOptions(initialProduct, variants);
  function selectVariant(next: Product) {
    if (next.id === product.id) return;
    setProduct(next);
    // Update the shareable URL without a route request, loader or scroll reset.
    window.history.replaceState(null, "", getProductPath(next));
  }
  return { product, variants: options, video, mediaKey, selectVariant };
}
