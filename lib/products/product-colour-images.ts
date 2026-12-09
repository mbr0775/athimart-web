import { isClothingProduct } from "./clothing-variants";
import { readVariant, type VariantValues } from "./product-variants";

export const COLOUR_IMAGES_KEY = "colour_image_map";
export const COLOUR_GALLERY_KEY = "colour_gallery_urls";
export const COLOUR_OPTIONS_KEY = "colour_image_options";
export type ColourImageMap = Record<string, string>;
export type ColourImageSubmission = { submitted: boolean; gallery: string[]; map: ColourImageMap; error: string };
export const normalizeColour = (value: string) => value.trim().toLowerCase().replace(/\s+/g, "");

export function readColourImageMap(attributes: Record<string, unknown>): ColourImageMap {
  const raw = attributes[COLOUR_IMAGES_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length <= 48));
}

export function colourGalleryUrls(attributes: Record<string, unknown>, fallback: string[]): string[] {
  const raw = attributes[COLOUR_GALLERY_KEY];
  return Array.isArray(raw) && raw.length <= 6 && raw.every(value => typeof value === "string") ? [...raw] : fallback;
}

export function imagesForColour(gallery: string[], map: ColourImageMap, colour: string): string[] {
  if (!colour) return gallery;
  const matches = gallery.filter(url => map[url] && normalizeColour(map[url]) === normalizeColour(colour));
  const general = gallery.filter(url => !map[url]);
  return [...matches, ...general];
}

export function productColourImages(urls: string[], attributes: Record<string, unknown>): string[] {
  if (!Object.hasOwn(attributes, COLOUR_IMAGES_KEY)) return urls;
  return imagesForColour(colourGalleryUrls(attributes, urls), readColourImageMap(attributes), readVariant(attributes).values.colour ?? "");
}

export function parseColourImages(form: FormData, gallery: string[]): ColourImageSubmission {
  const base = { submitted: false, gallery, map: {} as ColourImageMap, error: "" };
  if (form.get("imageUploadPending") === "true") return { ...base, error: "Finish uploading and assigning colours to your photos before saving." };
  if (!isClothingProduct(String(form.get("category") ?? ""), String(form.get("subCategory") ?? "")) || !form.has("colourImages")) return base;
  const raw = form.get("colourImages");
  try {
    if (typeof raw !== "string" || raw.length > 30000) throw new Error();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    const entries = Object.entries(parsed);
    if (entries.length > 6 || entries.some(([url, colour]) => !gallery.includes(url) || typeof colour !== "string" || colour.trim().length > 48)) throw new Error();
    const map = Object.fromEntries(gallery.map(url => [url, String((parsed as Record<string, string>)[url] ?? "").trim()]));
    return { submitted: true, gallery, map, error: "" };
  } catch {
    return { ...base, error: "Check the colour assigned to each product photo." };
  }
}

export function validateColourImages(submission: ColourImageSubmission, values: VariantValues[]): string {
  if (submission.error) return submission.error;
  if (!submission.submitted) return "";
  const colours = new Map(values.flatMap(value => value.colour ? [[normalizeColour(value.colour), value.colour] as const] : []));
  for (const colour of Object.values(submission.map)) {
    if (colour && !colours.has(normalizeColour(colour))) return `Add a ${colour} colour variant, or choose another colour for its photos.`;
  }
  if (submission.gallery.length && !submission.gallery.some(url => !submission.map[url])) {
    for (const [key, colour] of colours) {
      if (!submission.gallery.some(url => normalizeColour(submission.map[url] ?? "") === key)) return `Assign a photo to ${colour}, or mark a general photo as All colours.`;
    }
  }
  return "";
}

export function colourImageAttributes(submission: ColourImageSubmission) {
  return { [COLOUR_IMAGES_KEY]: submission.map, [COLOUR_GALLERY_KEY]: submission.gallery };
}

export function applyColourImages<T extends { image_urls: string[]; attributes: Record<string, unknown> }>(rows: T[], submission: ColourImageSubmission, previous: Record<string, unknown> = {}): T[] {
  if (!submission.submitted && !Object.hasOwn(previous, COLOUR_IMAGES_KEY)) return rows;
  const saved = submission.submitted ? submission : { ...submission, submitted: true,
    map: Object.fromEntries(submission.gallery.map(url => [url, readColourImageMap(previous)[url] ?? ""])) };
  return rows.map(row => ({ ...row, attributes: { ...row.attributes, ...colourImageAttributes(saved),
    ...(readVariant(row.attributes).group ? { shared_variant_images: true } : {}) },
    image_urls: imagesForColour(saved.gallery, saved.map, readVariant(row.attributes).values.colour ?? "") }));
}
