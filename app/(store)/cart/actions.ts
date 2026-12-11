"use server";

import { publicSupabase } from "@/lib/supabase/public-client";
import { isShopId, OFFICIAL_SHOP_ID } from "@/lib/shops/shop-identity";
import { PRODUCT_COLUMNS } from "@/lib/products/product-columns";
import { mapProduct } from "@/lib/products/product-mapper";
import { readVariant, variantSummary } from "@/lib/products/product-variants";
import { findProductVariants, type VariantOption } from "@/lib/products/product-variant-service";
import { readProductVideo } from "@/lib/products/product-video";
import type { CartProductMedia } from "@/types/cart";

export async function loadCartMedia(ids: string[]): Promise<Record<string, CartProductMedia>> {
  if (!Array.isArray(ids) || !ids.length || ids.length > 100) return {};
  const validIds = [...new Set(ids.filter(id => typeof id === "string" && isShopId(id) && id !== OFFICIAL_SHOP_ID))];
  if (!validIds.length) return {};
  const { data, error } = await publicSupabase.from("products").select(PRODUCT_COLUMNS)
    .eq("is_active", true).eq("country_code", "LK").in("id", validIds);
  if (error || !data) throw new Error("Product media could not be refreshed.");
  const media: Record<string, CartProductMedia> = Object.fromEntries(validIds.map(id => [id, { imageUrl: null, video: null }]));
  for (const row of data) {
    const product = mapProduct(row as Record<string, unknown>);
    media[product.id] = { imageUrl: product.imageUrls[0] ?? null, video: readProductVideo(product.attributes) };
  }
  return media;
}

export async function loadCartVariants(ids: string[]): Promise<Record<string, VariantOption[]>> {
  if (!Array.isArray(ids) || !ids.length || ids.length > 100) return {};
  const validIds = [...new Set(ids.filter((id) => typeof id === "string" && isShopId(id) && id !== OFFICIAL_SHOP_ID))];
  if (!validIds.length) return {};
  const { data, error } = await publicSupabase.from("products").select(PRODUCT_COLUMNS)
    .eq("is_active", true).eq("country_code", "LK").in("id", validIds);
  if (error || !data) return {};

  const groups = new Map<string, Promise<VariantOption[]>>();
  const entries = await Promise.all(data.map(async (row) => {
    const product = mapProduct(row as Record<string, unknown>);
    const { group, values } = readVariant(product.attributes);
    if (!group || !variantSummary(values) || !product.shopId) return [product.id, []] as const;
    const key = `${product.shopId}/${group}`;
    let options = groups.get(key);
    if (!options) {
      options = findProductVariants(product, false);
      groups.set(key, options);
    }
    const variants = await options;
    return [product.id, variants.some((variant) => variant.product.productId === product.id) ? variants : []] as const;
  }));
  return Object.fromEntries(entries);
}
