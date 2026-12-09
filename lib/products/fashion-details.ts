import { mergeAbayaDetails } from "./abaya-details";

export const IMPORT_COUNTRY_FIELD = "importCountry";
export const IMPORT_COUNTRY_LABEL = "Import country";
export const IMPORT_COUNTRY_MAX_LENGTH = 100;

export function fashionImportCountry(attributes: Record<string, unknown>) {
  const value = attributes[IMPORT_COUNTRY_LABEL];
  return typeof value === "string" ? value.trim() : "";
}

export function mergeFashionDetails(form: FormData, attributes: Record<string, unknown>) {
  const result = mergeAbayaDetails(form, attributes);
  if (form.get("category") !== "Fashion" || !form.has(IMPORT_COUNTRY_FIELD)) return result;
  const raw = form.get(IMPORT_COUNTRY_FIELD);
  if (typeof raw !== "string" || raw.trim().length > IMPORT_COUNTRY_MAX_LENGTH) {
    result.fieldErrors[IMPORT_COUNTRY_FIELD] = `Keep the import country within ${IMPORT_COUNTRY_MAX_LENGTH} characters.`;
    return result;
  }
  // Keep the marketplace's country_code unchanged: it identifies the sales
  // market, rather than the country this fashion item was imported from.
  delete result.attributes[IMPORT_COUNTRY_LABEL];
  const country = raw.trim();
  if (country) result.attributes[IMPORT_COUNTRY_LABEL] = country;
  return result;
}
