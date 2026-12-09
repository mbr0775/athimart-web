export const abayaSizes = ["52", "54", "56", "58"];

export function isAbayaProduct(category: string, subCategory: string) {
  return category === "Fashion" && subCategory === "Abayas";
}

export const abayaDetailFields = [
  { name: "abayaMaterial", label: "Material", placeholder: "e.g. Premium Nidha, chiffon or velvet" },
  { name: "abayaCollection", label: "Collection", placeholder: "e.g. Premium wedding collection" },
  { name: "abayaImportOrigin", label: "Imported from", placeholder: "e.g. Dubai, UAE" },
  { name: "abayaDesign", label: "Design or work", placeholder: "e.g. Beadwork, lace or embroidery" },
  { name: "abayaStyle", label: "Abaya style", placeholder: "e.g. Open front, closed or coat style" },
  { name: "abayaHijab", label: "Hijab included", placeholder: "Select an option" },
  { name: "abayaCare", label: "Care instructions", placeholder: "e.g. Hand wash gently; do not tumble dry" },
] as const;

// Store readable specification labels in the existing attributes column so the
// storefront and mobile app can display them without a database migration.
export function mergeAbayaDetails(
  form: FormData,
  attributes: Record<string, unknown>,
): { attributes: Record<string, unknown>; fieldErrors: Record<string, string> } {
  const result = { ...attributes };
  const fieldErrors: Record<string, string> = {};
  if (!isAbayaProduct(String(form.get("category") ?? ""), String(form.get("subCategory") ?? ""))) {
    return { attributes: result, fieldErrors };
  }
  for (const { name, label } of abayaDetailFields) {
    // Older callers may omit these fields. A submitted blank explicitly clears
    // the specification, including on the admin edit form.
    if (!form.has(name)) continue;
    const raw = form.get(name);
    if (typeof raw !== "string" || raw.trim().length > 240) {
      fieldErrors[name] = `Keep ${label.toLowerCase()} within 240 characters.`;
      continue;
    }
    const value = raw.trim();
    if (name === "abayaHijab" && value && value !== "Yes" && value !== "No") {
      fieldErrors[name] = "Choose Yes or No, or leave this unspecified.";
      continue;
    }
    delete result[label];
    if (value) result[label] = value;
  }
  return { attributes: result, fieldErrors };
}
