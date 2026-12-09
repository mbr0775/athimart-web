"use client";

import { useId } from "react";
import { fashionImportCountry, IMPORT_COUNTRY_FIELD, IMPORT_COUNTRY_LABEL, IMPORT_COUNTRY_MAX_LENGTH } from "@/lib/products/fashion-details";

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
      <input id={id} name={IMPORT_COUNTRY_FIELD} type="text" maxLength={IMPORT_COUNTRY_MAX_LENGTH}
        defaultValue={fashionImportCountry(attributes)} placeholder="e.g. United Arab Emirates"
        aria-invalid={Boolean(error)} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
        onChange={() => onChange?.(IMPORT_COUNTRY_FIELD)}
        className="mt-2 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] focus:border-[var(--brand)]" />
      <p id={`${id}-help`} className="mt-2 text-xs leading-5 text-[var(--text-muted)]">
        Available for every Fashion product. Enter the country the item was imported from, such as United Arab Emirates for Dubai imports.
      </p>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-xs text-[var(--sale)]">{error}</p>}
    </div>
  );
}
