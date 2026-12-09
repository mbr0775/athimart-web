import type { Product } from "@/types/product";
import { nameWithoutOptions, readVariant, variantSummary } from "./product-variants";
import { isAbayaProduct } from "./abaya-details";

export function groupCatalogProducts(products: Product[]) {
  const groups = new Map<string, number>();
  const grouped: Product[] = [];
  for (const product of products) {
    const { group, values } = readVariant(product.attributes);
    const abaya = isAbayaProduct(product.category, product.subCategory);
    if (!product.shopId || !group || !variantSummary(values)) {
      grouped.push(abaya && values.size ? { ...product, availableSizes: [values.size] } : product);
      continue;
    }
    const key = JSON.stringify([product.countryCode, product.shopId, group]);
    const existing = groups.get(key);
    if (existing !== undefined) {
      if (abaya) {
        const previous = grouped[existing];
        const selected = previous.stock <= 0 && product.stock > 0 ? product : previous;
        const sizes = new Set([...(previous.availableSizes ?? []), ...(values.size ? [values.size] : [])]);
        grouped[existing] = { ...selected, name: nameWithoutOptions(selected.name, readVariant(selected.attributes).values),
          availableSizes: [...sizes].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) };
      }
      continue;
    }
    groups.set(key, grouped.length);
    grouped.push({ ...product, name: nameWithoutOptions(product.name, values), ...(abaya ? { availableSizes: values.size ? [values.size] : [] } : {}) });
  }
  return grouped;
}
