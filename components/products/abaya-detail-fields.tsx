"use client";

import { useId } from "react";
import { abayaDetailFields } from "@/lib/products/abaya-details";

const control = "mt-2 min-h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] focus:border-[var(--brand)]";

export default function AbayaDetailFields({ attributes = {}, errors = {}, onChange }: {
  attributes?: Record<string, unknown>;
  errors?: Record<string, string | undefined>;
  onChange?: (field: string) => void;
}) {
  const id = useId();
  return (
    <fieldset className="mt-5 min-w-0 rounded-xl border border-[var(--border)] p-4">
      <legend className="px-2 text-sm font-semibold">Abaya details</legend>
      <p className="mb-4 text-sm text-[var(--text-muted)]">
        Add the details customers need. All fields are optional. Under Product variants, add each colour with its available sizes, such as 52, 54, 56 and 58. Each size and colour combination has its own price and stock.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {abayaDetailFields.map(({ name, label, placeholder }) => (
          <label key={name} data-product-field={name} className="min-w-0 text-sm font-medium">
            {label}
            {name === "abayaHijab" ? (
              <select name={name} defaultValue={typeof attributes[label] === "string" ? attributes[label] : ""}
                className={control} aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `${id}-${name}-error` : undefined} onChange={() => onChange?.(name)}>
                <option value="">Not specified</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
              </select>
            ) : (
              <input name={name} type="text" maxLength={240} placeholder={placeholder}
                defaultValue={typeof attributes[label] === "string" ? attributes[label] : ""}
                className={control} aria-invalid={Boolean(errors[name])}
                aria-describedby={errors[name] ? `${id}-${name}-error` : undefined} onChange={() => onChange?.(name)} />
            )}
            {errors[name] && <span id={`${id}-${name}-error`} role="alert" className="mt-1 block text-xs text-[var(--sale)]">{errors[name]}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
