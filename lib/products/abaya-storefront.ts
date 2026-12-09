import type { Product } from "@/types/product";
import { abayaDetailFields } from "./abaya-details";
import { IMPORT_COUNTRY_LABEL } from "./fashion-details";
import { nameWithoutOptions, productSpecifications, readVariant } from "./product-variants";
export { clothingVariantOptions as abayaVariantOptions } from "./clothing-variants";

export function abayaAttribute(attributes: Record<string, unknown>, label: string) {
  const value = attributes[label];
  return typeof value === "string" ? value.trim() : "";
}

export function abayaTitle(product: Pick<Product, "name" | "attributes">) {
  return nameWithoutOptions(product.name, readVariant(product.attributes).values);
}

export function abayaSpecifications(attributes: Record<string, unknown>) {
  const specifications = productSpecifications(attributes);
  const fields = [...abayaDetailFields, { label: IMPORT_COUNTRY_LABEL }];
  const details = fields.flatMap(({ label }) => {
    const value = abayaAttribute(specifications, label);
    return value ? [{ label: label === "Material" ? "Fabric" : label, value }] : [];
  });
  const known = new Set<string>([...fields.map(field => field.label), "Brand", "Category", "Product type", "Size", "Colour"]);
  for (const [label, value] of Object.entries(specifications)) {
    if (known.has(label) || value === null || value === undefined || value === "") continue;
    const text = Array.isArray(value) ? value.map(String).join(", ")
      : typeof value === "object" ? JSON.stringify(value) : String(value);
    if (text.trim()) details.push({ label: label.replaceAll("_", " "), value: text });
  }
  return details;
}

