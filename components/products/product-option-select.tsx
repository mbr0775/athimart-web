"use client";

import { useEffect, useRef, useState } from "react";
import SearchableSelect from "./searchable-select";
import { defaultColours, importCountries, importOrigins, mergeOptionValues, type ProductOptionKind } from "@/lib/products/product-option-values";

type Props = Omit<React.ComponentProps<typeof SearchableSelect>, "options" | "onOpen" | "loading"> & {
  kind: ProductOptionKind;
  extraOptions?: string[];
};

const defaults = { colour: defaultColours, import_country: importCountries, import_origin: importOrigins };

export default function ProductOptionSelect({ kind, extraOptions = [], ...props }: Props) {
  const [saved, setSaved] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function load() {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setFailed(false);
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await fetch(`/api/product-options?kind=${kind}`, { cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error("Options unavailable");
      const result: { values?: unknown } = await response.json();
      if (!Array.isArray(result.values) || result.values.some(value => typeof value !== "string")) throw new Error("Invalid options");
      setSaved(result.values as string[]);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      pending.current = false;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return <>
    <SearchableSelect {...props} options={mergeOptionValues(defaults[kind], saved, extraOptions)} loading={loading} onOpen={load} />
    {failed && <p role="status" className="mt-2 text-xs leading-5 text-[var(--text-muted)]">Saved options could not be loaded. You can still search the standard list or enter a value. Reopen to retry.</p>}
  </>;
}
