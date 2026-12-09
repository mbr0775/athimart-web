import { generateVariantCombinations, variantKey, type VariantKey, type VariantValues } from "./product-variants";

export function buildVariantEntry(keys: VariantKey[], input: VariantValues, editing: boolean, singleColour: boolean):
  { valid: true; values: VariantValues[] } | { valid: false; error: string } {
  const chosen = Object.fromEntries(keys.map(key => {
    const text = input[key] ?? "";
    const values = (editing ? [text] : text.split(",")).map(value => value.trim()).filter(Boolean);
    return [key, [...new Map(values.map(value => [variantKey({ [key]: value }), value])).values()]];
  }));
  if (!keys.length || Object.values(chosen).some(values => !values.length)) {
    return { valid: false, error: "Enter a value for each option, or remove any option you do not need." };
  }
  if (singleColour && chosen.colour && (chosen.colour.length > 1 || chosen.colour[0].includes(","))) {
    return { valid: false, error: "Add one colour at a time, with only the sizes available in that colour." };
  }
  if (Object.values(chosen).some(values => values.some(value => value.length > 48))) {
    return { valid: false, error: "Use 48 characters or fewer per option value." };
  }
  const values = generateVariantCombinations(chosen);
  return values ? { valid: true, values } : { valid: false, error: "These options create more than 100 variants. Remove some values and try again." };
}
