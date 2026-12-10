// app/(seller)/seller/products/[productId]/edit/actions.ts

"use server";

import { mergeProductVideo } from "@/lib/storage/product-video-server";
import { applyProductVideo } from "@/lib/products/product-video";

import { applyColourImages, parseColourImages, validateColourImages } from "@/lib/products/product-colour-images";
import { loadColourImageGroup, syncColourImageGroup, type ColourImageSibling } from "@/lib/products/colour-image-group-service";
import { readVariant } from "@/lib/products/product-variants";

import { mergeFashionDetails } from "@/lib/products/fashion-details";

import { parseVariantRows, hasSharedVariantImages } from "@/lib/products/product-variants";
import { generateListingMetadata, mergeListingAttributes } from "@/lib/products/product-listing-metadata";
import { buildVariantRows, checkCustomProductSku, getListingToken, isProductSkuConflict, checkVariantGroup } from "@/lib/products/product-variant-save";
import { productListingEmoji, productListingSku } from "@/lib/products/product-listing-identifiers";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCategoryByName, getSubcategoryByName } from "@/config/categories";
import { getCurrentSeller } from "@/lib/auth/seller";
import { getRemovedProductImagePaths } from "@/lib/storage/product-image-storage";
import { createClient } from "@/lib/supabase/server";
import type { AdminProductFormState } from "@/types/admin-product-form";

interface ImageUrlResult {
  urls: string[];
  error: string;
}

interface AttributesResult {
  attributes: Record<
    string,
    unknown
  >;

  error: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Return a trimmed string from FormData.
 */
function getText(
  formData: FormData,
  name: string
): string {
  const value =
    formData.get(name);

  return typeof value ===
    "string"
    ? value.trim()
    : "";
}

function getNumber(
  formData: FormData,
  name: string
): number | null {
  const value =
    getText(
      formData,
      name
    );

  if (!value) {
    return null;
  }

  const parsedValue =
    Number(
      value.replaceAll(
        ",",
        ""
      )
    );

  return Number.isFinite(
    parsedValue
  )
    ? parsedValue
    : null;
}

/**
 * Parse image URLs submitted by the
 * ProductImageUploader component.
 */
function parseImageUrls(
  rawValue: string
): ImageUrlResult {
  /*
   * Existing products may temporarily have
   * no image URLs, so an empty value is
   * permitted during editing.
   */
  if (!rawValue.trim()) {
    return {
      urls: [],
      error: "",
    };
  }

  const urls =
    Array.from(
      new Set(
        rawValue
          .split(/\r?\n/)
          .map(
            (value) =>
              value.trim()
          )
          .filter(Boolean)
      )
    );

  if (urls.length > 6) {
    return {
      urls: [],
      error:
        "Add no more than six product images.",
    };
  }

  for (
    const imageUrl of urls
  ) {
    try {
      const parsedUrl =
        new URL(imageUrl);

      if (
        parsedUrl.protocol !==
          "https:" &&
        parsedUrl.protocol !==
          "http:"
      ) {
        return {
          urls: [],
          error:
            "Every image must use an HTTP or HTTPS URL.",
        };
      }
    } catch {
      return {
        urls: [],
        error:
          `Invalid image URL: ${imageUrl}`,
      };
    }
  }

  return {
    urls,
    error: "",
  };
}

/**
 * Parse flexible product specifications.
 */
function parseAttributes(
  rawValue: string
): AttributesResult {
  if (!rawValue.trim()) {
    return {
      attributes: {},
      error: "",
    };
  }

  try {
    const parsedValue: unknown =
      JSON.parse(
        rawValue
      );

    if (
      typeof parsedValue !==
        "object" ||
      parsedValue === null ||
      Array.isArray(
        parsedValue
      )
    ) {
      return {
        attributes: {},
        error:
          "Attributes must be a JSON object.",
      };
    }

    return {
      attributes:
        parsedValue as Record<
          string,
          unknown
        >,

      error: "",
    };
  } catch {
    return {
      attributes: {},
      error:
        "Attributes contain invalid JSON.",
    };
  }
}

/**
 * Update one product owned by the currently
 * authenticated and approved seller.
 */
export async function updateProduct(
  productId: string,
  previousState: AdminProductFormState,
  formData: FormData
): Promise<AdminProductFormState> {
  void previousState;

  const {
    user,
    profile,
  } = await getCurrentSeller();

  const cleanedProductId =
    productId.trim();

  if (
    !UUID_PATTERN.test(
      cleanedProductId
    )
  ) {
    return {
      message:
        "The selected product is invalid.",

      fieldErrors: {
        form:
          "A valid product ID was not provided.",
      },
    };
  }

  const name =
    getText(
      formData,
      "name"
    );

  const companyName =
    getText(
      formData,
      "companyName"
    );

  const brand =
    getText(
      formData,
      "brand"
    );

  const model =
    getText(
      formData,
      "model"
    );

  const sku =
    getText(
      formData,
      "sku"
    );

  const category =
    getText(
      formData,
      "category"
    );

  const subCategory =
    getText(
      formData,
      "subCategory"
    );

  const description =
    getText(
      formData,
      "description"
    );

  const seoTitle =
    getText(
      formData,
      "seoTitle"
    );

  const seoDescription =
    getText(
      formData,
      "seoDescription"
    );

  const priceLkr =
    getNumber(
      formData,
      "priceLkr"
    );

  const originalPriceLkr =
    getNumber(
      formData,
      "originalPriceLkr"
    );

  const stock =
    getNumber(
      formData,
      "stock"
    );

  const isActive =
    formData.get(
      "isActive"
    ) === "on";

  /*
   * isFeatured is intentionally not read.
   *
   * Sellers cannot control featured
   * marketplace placement.
   */
  const imageResult =
    parseImageUrls(
      getText(
        formData,
        "imageUrls"
      )
    );

  const attributesResult =
    parseAttributes(
      getText(
        formData,
        "attributes"
      )
    );

  const fieldErrors: Record<
    string,
    string
  > = {};

  if (
    name.length < 2
  ) {
    fieldErrors.name =
      "Enter a product name.";
  }

  if (
    companyName.length < 2
  ) {
    fieldErrors.companyName =
      "Enter the company or seller name.";
  }

  if (!category) {
    fieldErrors.category =
      "Select a category.";
  }

  if (!subCategory) {
    fieldErrors.subCategory =
      "Select a product type.";
  }

  /*
   * Existing products may have short
   * descriptions. Only an empty description
   * prevents the update.
   */
  if (!description) {
    fieldErrors.description =
      "Enter a product description.";
  }

  if (
    priceLkr === null ||
    priceLkr < 0
  ) {
    fieldErrors.priceLkr =
      "Enter a valid Sri Lankan price.";
  }

  if (
    originalPriceLkr !==
      null &&
    originalPriceLkr < 0
  ) {
    fieldErrors.originalPriceLkr =
      "Enter a valid original price.";
  }

  if (
    stock === null ||
    stock < 0 ||
    !Number.isInteger(
      stock
    )
  ) {
    fieldErrors.stock =
      "Stock must be a whole number of zero or more.";
  }

  if (
    seoTitle.length > 70
  ) {
    fieldErrors.seoTitle =
      "Keep the SEO title within 70 characters.";
  }

  if (
    seoDescription.length >
    160
  ) {
    fieldErrors.seoDescription =
      "Keep the SEO description within 160 characters.";
  }

  if (
    imageResult.error
  ) {
    fieldErrors.imageUrls =
      imageResult.error;
  }

  const variants = parseVariantRows(formData);
  const colourImages = parseColourImages(formData, imageResult.urls);
  if (colourImages.error) fieldErrors.imageUrls = colourImages.error;
  const abayaDetails = mergeFashionDetails(formData, attributesResult.attributes);
  Object.assign(fieldErrors, abayaDetails.fieldErrors);
  if (!variants.valid) fieldErrors.variants = variants.error;

  if (
    attributesResult.error
  ) {
    fieldErrors.attributes =
      attributesResult.error;
  }

  if (
    !variants.valid ||
    Object.keys(
      fieldErrors
    ).length > 0
  ) {
    return {
      message:
        "Correct the highlighted product fields.",

      fieldErrors,
    };
  }

  const currentPrice =
    priceLkr as number;

  /*
   * When the original price is missing or
   * lower than the selling price, use the
   * selling price as the original price.
   */
  const resolvedOriginalPrice =
    originalPriceLkr !==
      null &&
    originalPriceLkr >
      currentPrice
      ? originalPriceLkr
      : currentPrice;

  const discountPercent =
    resolvedOriginalPrice >
    currentPrice
      ? Math.round(
          (
            (
              resolvedOriginalPrice -
              currentPrice
            ) /
            resolvedOriginalPrice
          ) *
            100
        )
      : 0;

  const athimartClient =
    await createClient();

  /*
   * Load the current product only when it
   * belongs to the authenticated seller.
   */
  const {
    data: currentProduct,
    error:
      currentProductError,
  } = await athimartClient
    .from("products")
    .select(
      "id, slug, sku, emoji, seller_name, image_urls, category, sub_category, attributes, country_code"
    )
    .eq(
      "id",
      cleanedProductId
    )
    .eq(
      "vendor_id",
      user.id
    )
    .maybeSingle();

  if (
    currentProductError
  ) {
    return {
      message:
        "The product could not be verified.",

      fieldErrors: {
        form:
          currentProductError.message,
      },
    };
  }

  if (!currentProduct) {
    return {
      message:
        "The selected product does not exist or does not belong to your seller account.",

      fieldErrors: {
        form:
          "Return to your product list and select one of your own products.",
      },
    };
  }

  // Keep existing category values editable, including listings created by older apps.
  if (category !== currentProduct.category || subCategory !== currentProduct.sub_category) {
    if (getCategoryByName(category)?.name !== category) {
      fieldErrors.category = "Select a category.";
    } else if (getSubcategoryByName(category, subCategory)?.name !== subCategory) {
      fieldErrors.subCategory = "Select a product type for this category.";
    }
    if (fieldErrors.category || fieldErrors.subCategory) {
      return { message: "Check the product category.", fieldErrors };
    }
  }

  const previousImageUrls =
    Array.isArray(
      currentProduct.image_urls
    )
      ? currentProduct.image_urls.filter(
          (
            imageUrl
          ): imageUrl is string =>
            typeof imageUrl ===
              "string" &&
            imageUrl
              .trim()
              .length > 0
        )
      : [];

  const skuError = sku && !currentProduct.sku ? await checkCustomProductSku(athimartClient, sku) : null;
  if (skuError) return { message: "Check the inventory SKU.", fieldErrors: { sku: skuError } };

  const slug = currentProduct.slug;
  const token = getListingToken(formData);

  /*
   * Update only the authenticated seller's
   * own product.
   *
   * is_featured and vendor_id are not included,
   * so their protected values remain unchanged.
   */
  const metadataSource = { name, category, subCategory, description, brand };
  const metadata = generateListingMetadata(metadataSource);
  let rows = buildVariantRows({
      slug,
      name,

      seller_name: profile.publicName,
      seller_type: "individual",
      company_name:
        companyName,

      brand:
        brand || null,

      model:
        model || null,

      sku: currentProduct.sku || sku.toUpperCase() || productListingSku(name, token, "", profile.publicName),

      category,

      sub_category:
        subCategory,

      description,

      emoji: currentProduct.emoji || productListingEmoji(category, subCategory),

      price:
        currentPrice,

      price_lkr:
        currentPrice,

      original_price:
        resolvedOriginalPrice,

      original_price_lkr:
        resolvedOriginalPrice,

      stock:
        stock as number,

      discount_percent:
        discountPercent,

      is_active:
        isActive,

      image_urls:
        imageResult.urls,

      attributes:
        mergeListingAttributes(metadataSource, abayaDetails.attributes),

      updated_at:
        new Date().toISOString(),
    }, variants, currentProduct.attributes ?? {}).map((row) => ({
      ...row,
      seo_title: seoTitle || (row.name === name ? metadata.title : generateListingMetadata({ ...metadataSource, name: row.name }).title) || null,
      seo_description: seoDescription || metadata.description || null,
    }));
  const videoResult = mergeProductVideo(formData, {}, user.id, currentProduct.attributes ?? {});
  if (videoResult.error) return { message: "Check your product video.", fieldErrors: { productVideo: videoResult.error } };
  rows = applyProductVideo(rows, videoResult.attributes);
  const country = currentProduct.country_code ?? "LK";
  const vendorId = user.id;
  const official = false;
  const imageGroup = readVariant(rows[0].attributes).group;
  const imageScope = { vendorId, official, country };
  let imageSiblings: ColourImageSibling[] = [];
  if (colourImages.submitted) {
    try { imageSiblings = await loadColourImageGroup(athimartClient, imageGroup, imageScope); }
    catch { return { message: "The other colours could not be loaded. Please try again.", fieldErrors: {} }; }
    const colourImageError = validateColourImages(colourImages, [...variants.rows.map(row => row.values), ...imageSiblings.filter(row => row.id !== cleanedProductId).map(row => readVariant(row.attributes).values)]);
    if (colourImageError) return { message: "Check the colour assigned to each photo.", fieldErrors: { imageUrls: colourImageError } };
  }
  rows = applyColourImages(rows, colourImages, currentProduct.attributes ?? {});
  const variantConflict = await checkVariantGroup(athimartClient, vendorId, official, country, cleanedProductId, rows);
  if (variantConflict) return { message: "Check product variants.", fieldErrors: { variants: variantConflict } };

  const colourSyncError = await syncColourImageGroup(athimartClient, imageSiblings, [cleanedProductId], colourImages, imageGroup, imageScope);
  if (colourSyncError) {
    revalidatePath("/", "layout");
    return { message: colourSyncError, fieldErrors: { imageUrls: colourSyncError } };
  }

  // Bulk upsert saves the existing SKU and new variants in a single statement.
  const result = rows.length > 1
    ? await athimartClient.from("products").upsert(rows.map((row, index) => ({
      ...row,
      id: index === 0 ? cleanedProductId : randomUUID(),
      vendor_id: vendorId,
      is_official_listing: official,
      country_code: country,
    })), { onConflict: "id", defaultToNull: false }).select("id")
    : await athimartClient.from("products").update(rows[0])
      .eq("id", cleanedProductId).eq("vendor_id", user.id).select("id");
  const { error: updateError } = result;
  const updatedProduct = result.data?.find((row) => row.id === cleanedProductId);

  if (updateError) {
    if (isProductSkuConflict(updateError)) return { message: "Check the inventory SKU.", fieldErrors: { sku: "This SKU is already in use. Choose another or retry with a new listing." } };

    return {
      message:
        "The product could not be updated.",

      fieldErrors: {
        form:
          updateError.message,
      },
    };
  }

  if (!updatedProduct) {
    return {
      message:
        "No product was updated.",

      fieldErrors: {
        form:
          "The AthiMart database rejected the update. Confirm that the product belongs to your approved seller account.",
      },
    };
  }

  /*
   * Remove uploaded image files that are no
   * longer attached to the updated product.
   */
  const removedImagePaths =
    hasSharedVariantImages(currentProduct.attributes) ? [] : getRemovedProductImagePaths(
      previousImageUrls,
      imageResult.urls
    );

  if (
    removedImagePaths.length >
    0
  ) {
    const {
      error:
        imageRemovalError,
    } =
      await athimartClient.storage
        .from(
          "product-images"
        )
        .remove(
          removedImagePaths
        );

    /*
     * Image cleanup failure must not reverse
     * an otherwise successful product update.
     */
    if (
      imageRemovalError
    ) {
      console.error(
        "AthiMart seller product image cleanup failed:",
        imageRemovalError.message
      );
    }
  }

  revalidatePath(
    "/seller"
  );

  revalidatePath(
    "/seller/products"
  );

  revalidatePath(
    `/seller/products/${cleanedProductId}/edit`
  );

  revalidatePath(
    "/admin/products"
  );

  revalidatePath(
    "/shop"
  );

  revalidatePath(
    "/",
    "layout"
  );

  redirect(
    "/seller/products?updated=1"
  );
}
