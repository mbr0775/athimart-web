import { readProductVideo } from "@/lib/products/product-video";
import type { Product } from "@/types/product";
import type { VariantOption } from "./product-variant-service";
import { readVariant, variantSummary, type VariantValues } from "./product-variants";

export function isClothingProduct(category: string, type: string) {
  return category === "Fashion" && ["Abayas", "Men Clothing", "Women Clothing", "Shoes"].includes(type);
}

const normalized = (value = "") => value.trim().toLowerCase().replace(/\s+/g, " ");

export function clothingVariantOptions(product: Product, variants: VariantOption[]) {
  const current = readVariant(product.attributes).values;
  const options = variants.filter(option => option.product.productId !== product.id);
  if (variantSummary(current)) options.push({
    label: variantSummary(current), values: current,
    details: product,
    product: {
      productId: product.id, slug: product.slug, name: product.name, companyName: product.companyName,
      category: product.category, subCategory: product.subCategory, imageUrl: product.imageUrls[0] ?? null, video: readProductVideo(product.attributes),
      emoji: product.emoji, unitPrice: product.prices.LKR, stock: product.stock, currencyCode: "LKR",
    },
  });
  return options.sort((a, b) => (a.values.size ?? "").localeCompare(b.values.size ?? "", undefined, { numeric: true })
    || a.label.localeCompare(b.label, undefined, { numeric: true }));
}

export function clothingChoices(options: VariantOption[], selected: VariantValues, selectedId: string) {
  const basic = options.every(option => Object.keys(option.values).every(key => key === "size" || key === "colour"));
  const preferred = (items: VariantOption[]) => items.find(item => item.product.productId === selectedId)
    || items.find(item => normalized(item.values.colour) === normalized(selected.colour))
    || items.find(item => item.product.stock > 0) || items[0];
  const sizes = [...new Map(options.filter(option => option.values.size).map(option => [normalized(option.values.size), option.values.size!])).values()]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const sizeChoices = sizes.map(size => {
    const matches = options.filter(option => normalized(option.values.size) === normalized(size));
    return { size, option: preferred(matches), inStock: matches.some(option => option.product.stock > 0), selected: normalized(size) === normalized(selected.size) };
  });
  // Only offer colours that are stored for this exact size. No cartesian
  // product is inferred from independent lists of sizes and colours.
  const matchingSize = options.filter(option => normalized(option.values.size) === normalized(selected.size));
  const colours = options.some(option => option.values.colour)
    ? [...new Set(matchingSize.map(option => normalized(option.values.colour)))] : [];
  const colourChoices = colours.map(colour => {
    const option = preferred(matchingSize.filter(item => normalized(item.values.colour) === colour));
    return { colour: option.values.colour || "As listed", option, selected: option.product.productId === selectedId };
  });
  return { basic, sizeChoices, colourChoices };
}
