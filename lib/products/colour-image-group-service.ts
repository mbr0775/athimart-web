import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { VARIANT_GROUP_KEY, readVariant } from "./product-variants";
import { COLOUR_GALLERY_KEY, COLOUR_IMAGES_KEY, COLOUR_OPTIONS_KEY, colourGalleryUrls, colourImageAttributes, imagesForColour, type ColourImageSubmission } from "./product-colour-images";
import { isClothingProduct } from "./clothing-variants";

export type ImageGroupScope = { vendorId: string | null; official: boolean; country: string };
export type ColourImageSibling = { id: string; attributes: Record<string, unknown>; image_urls: string[] };

export async function loadColourImageGroup(client: SupabaseClient, group: string, scope: ImageGroupScope): Promise<ColourImageSibling[]> {
  if (!group) return [];
  const query = client.from("products").select("id,attributes,image_urls").eq("country_code", scope.country)
    .eq("is_official_listing", scope.official).eq(`attributes->>${VARIANT_GROUP_KEY}`, group);
  if (scope.vendorId) query.eq("vendor_id", scope.vendorId);
  else query.is("vendor_id", null);
  const { data, error } = await query.limit(100);
  if (error) throw new Error("The other colours could not be loaded. Please try again.");
  return (data ?? []) as ColourImageSibling[];
}

export async function syncColourImageGroup(client: SupabaseClient, siblings: ColourImageSibling[], savedIds: string[], submission: ColourImageSubmission, group: string, scope: ImageGroupScope): Promise<string> {
  if (!submission.submitted || !group) return "";
  const incomplete = "Some colour photo updates could not be completed. Your product details have not been saved; please try again.";
  try {
  // Update only media fields. Stock, prices, SKU and the stored combination
  // remain untouched even if checkout changes stock while this form is open.
  for (const sibling of siblings.filter(row => !savedIds.includes(row.id))) {
    const query = client.from("products").update({
      image_urls: imagesForColour(submission.gallery, submission.map, readVariant(sibling.attributes).values.colour ?? ""),
      attributes: { ...sibling.attributes, ...colourImageAttributes(submission), shared_variant_images: true }, updated_at: new Date().toISOString(),
    }).eq("id", sibling.id).eq("country_code", scope.country).eq("is_official_listing", scope.official)
      .eq(`attributes->>${VARIANT_GROUP_KEY}`, group);
    if (scope.vendorId) query.eq("vendor_id", scope.vendorId);
    else query.is("vendor_id", null);
    const { data, error } = await query.select("id").maybeSingle();
    if (error || !data) return incomplete;
  }
  return "";
  } catch { return incomplete; }
}

export async function editableColourGallery<T extends { category: string; subCategory: string; attributes: Record<string, unknown>; imageUrls: string[] }>(client: SupabaseClient, product: T, scope: ImageGroupScope): Promise<T> {
  if (!isClothingProduct(product.category, product.subCategory)) return product;
  const { group, values } = readVariant(product.attributes);
  const siblings = await loadColourImageGroup(client, group, scope);
  const colours = [...new Set([values.colour, ...siblings.map(row => readVariant(row.attributes).values.colour)].filter((value): value is string => Boolean(value)))];
  const gallery = colourGalleryUrls(product.attributes, product.imageUrls);
  return { ...product, imageUrls: gallery, attributes: { ...product.attributes, [COLOUR_OPTIONS_KEY]: colours,
    ...(Object.hasOwn(product.attributes, COLOUR_IMAGES_KEY) ? { [COLOUR_GALLERY_KEY]: gallery } : {}) } };
}
