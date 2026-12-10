export const productOptionKinds = ["colour", "import_country", "import_origin"] as const;
export type ProductOptionKind = typeof productOptionKinds[number];

export const defaultColours = [
  "Black", "White", "Ivory", "Cream", "Beige", "Nude", "Taupe", "Brown", "Chocolate",
  "Grey", "Silver", "Gold", "Navy", "Blue", "Royal Blue", "Sky Blue", "Teal", "Turquoise",
  "Green", "Olive", "Sage", "Emerald", "Maroon", "Burgundy", "Red", "Pink", "Dusty Pink",
  "Rose", "Peach", "Purple", "Lavender", "Lilac", "Orange", "Yellow", "Mustard",
];

// ISO 3166-1 alpha-2 codes; use English names rather than forcing sellers to know codes.
const countryCodes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
export const importCountries = countryCodes.map(code => countryNames.of(code) ?? code).sort((a, b) => a.localeCompare(b, "en"));
export const importOrigins = [
  "Dubai, UAE", "Abu Dhabi, UAE", "Sharjah, UAE", "Ajman, UAE",
  "Riyadh, Saudi Arabia", "Jeddah, Saudi Arabia", "Makkah, Saudi Arabia", "Madinah, Saudi Arabia",
  "Istanbul, Turkey", "Doha, Qatar", "Kuwait City, Kuwait", "Muscat, Oman", "Manama, Bahrain",
  ...importCountries,
];

export function mergeOptionValues(...groups: string[][]) {
  const unique = new Map<string, string>();
  for (const value of groups.flat()) {
    const cleaned = value.trim().replace(/\s+/g, " ");
    if (cleaned && !unique.has(cleaned.toLowerCase())) unique.set(cleaned.toLowerCase(), cleaned);
  }
  return [...unique.values()].sort((a, b) => a.localeCompare(b, "en"));
}

export function optionValuesFromAttributes(attributes: Record<string, unknown>, kind: ProductOptionKind) {
  const variants = attributes.variant_options;
  const value = kind === "colour"
    ? variants && typeof variants === "object" && !Array.isArray(variants) ? (variants as Record<string, unknown>).colour : undefined
    : attributes[kind === "import_country" ? "Import country" : "Imported from"];
  return typeof value === "string" && value.trim() ? [value.trim()] : [];
}
