"use client";

import { useId } from "react";
import { fashionImportCountry, IMPORT_COUNTRY_FIELD, IMPORT_COUNTRY_LABEL, IMPORT_COUNTRY_MAX_LENGTH } from "@/lib/products/fashion-details";
import ProductOptionSelect from "./product-option-select";

export default function FashionCountryField({ attributes = {}, errors = {}, onChange }: {
  attributes?: Record<string, unknown>;
  errors?: Record<string, string | undefined>;
  onChange?: (field: string) => void;
}) {
  const id = useId();
  const error = errors[IMPORT_COUNTRY_FIELD];
  return (
    <div data-product-field={IMPORT_COUNTRY_FIELD} className="mt-5 rounded-xl border border-[var(--border)] p-4">
      <label htmlFor={id} className="text-sm font-medium">
        {IMPORT_COUNTRY_LABEL} <span className="font-normal text-[var(--text-muted)]">(optional)</span>
      </label>
      <ProductOptionSelect id={id} name={IMPORT_COUNTRY_FIELD} kind="import_country" maxLength={IMPORT_COUNTRY_MAX_LENGTH}
        defaultValue={fashionImportCountry(attributes)} placeholder="Search and select an import country"
        invalid={Boolean(error)} describedBy={`${id}-help${error ? ` ${id}-error` : ""}`}
        onValueChange={() => onChange?.(IMPORT_COUNTRY_FIELD)} />
      <p id={`${id}-help`} className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
        Search by country name, for example United Arab Emirates for Dubai imports. Leave blank if unspecified.
      </p>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-xs text-[var(--sale)]">{error}</p>}
    </div>
  );
}
