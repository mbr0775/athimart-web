"use client";

import { useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { mergeOptionValues } from "@/lib/products/product-option-values";
import styles from "./searchable-select.module.css";

interface SearchableSelectProps {
  id: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  options: string[];
  maxLength: number;
  placeholder?: string;
  onValueChange?: (value: string) => void;
  onOpen?: () => void;
  invalid?: boolean;
  describedBy?: string;
  loading?: boolean;
}

export default function SearchableSelect({ id, name, value, defaultValue = "", options, maxLength,
  placeholder = "Search or enter a value", onValueChange, onOpen, invalid, describedBy, loading = false,
}: SearchableSelectProps) {
  const [localValue, setLocalValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const current = value ?? localValue;
  const unique = mergeOptionValues(options);
  const matches = unique.filter(option => option.toLowerCase().includes(query.trim().toLowerCase()));
  const customValue = current.trim();
  const canUseCustom = customValue && !unique.some(option => option.toLowerCase() === customValue.toLowerCase());

  function update(next: string) {
    setLocalValue(next);
    onValueChange?.(next);
  }

  function show() {
    setQuery("");
    setActive(-1);
    setOpen(true);
    onOpen?.();
  }

  function choose(next: string) {
    update(next);
    setQuery("");
    setActive(-1);
    setOpen(false);
    input.current?.focus();
  }

  return (
    <div className={styles.root} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
    }}>
      <div className={styles.control} data-invalid={invalid || undefined}>
        <Search size={16} className={styles.search} aria-hidden="true" />
        <input ref={input} id={id} name={name} value={current} maxLength={maxLength} type="text"
          role="combobox" autoComplete="off" placeholder={placeholder} aria-expanded={open}
          aria-controls={`${id}-options`} aria-autocomplete="list" aria-invalid={invalid || undefined}
          aria-describedby={describedBy} aria-activedescendant={open && active >= 0 && active < matches.length ? `${id}-option-${active}` : undefined}
          onFocus={show} onClick={() => { if (!open) show(); }}
          onChange={event => { update(event.target.value); setQuery(event.target.value); setActive(-1); setOpen(true); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (!open) { show(); return; }
              setActive(index => !matches.length ? -1 : index < 0
                ? event.key === "ArrowDown" ? 0 : matches.length - 1
                : (index + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
            } else if (event.key === "Enter") {
              event.preventDefault();
              if (open && active >= 0 && active < matches.length) choose(matches[active]);
              else choose(current.trim());
            } else if (event.key === "Escape") {
              event.preventDefault(); setOpen(false); setActive(-1);
            } else if (event.key === "Tab") setOpen(false);
          }} />
        {current && <button type="button" className={styles.iconButton} aria-label="Clear selection" onMouseDown={event => event.preventDefault()}
          onClick={() => { update(""); setQuery(""); setActive(-1); setOpen(true); input.current?.focus(); }}><X size={15} aria-hidden="true" /></button>}
        <button type="button" className={styles.iconButton} aria-label={open ? "Close options" : "Show options"} aria-controls={`${id}-options`} aria-expanded={open}
          onMouseDown={event => event.preventDefault()} onClick={() => { if (open) setOpen(false); else { input.current?.focus(); show(); } }}><ChevronDown size={16} aria-hidden="true" /></button>
      </div>
      {open && <div className={styles.dropdown}>
        <ul id={`${id}-options`} role="listbox" aria-label="Available options" className={styles.options}>
          {matches.map((option, index) => <li key={option} id={`${id}-option-${index}`} role="option"
            aria-selected={option.toLowerCase() === current.trim().toLowerCase()} data-active={active === index || undefined}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}
            ref={node => { if (node && active === index) node.scrollIntoView({ block: "nearest" }); }}>
            <span>{option}</span>{option.toLowerCase() === current.trim().toLowerCase() && <Check size={15} aria-hidden="true" />}
          </li>)}
        </ul>
        {matches.length === 0 && <p className={styles.message}>No saved match. You can use the value you entered.</p>}
        {canUseCustom && <button type="button" className={styles.customOption} onMouseDown={event => event.preventDefault()}
          onClick={() => choose(customValue)}>Use “{customValue}”</button>}
        {loading && <p className={styles.message} role="status">Loading saved options…</p>}
        <p className={styles.hint}>Search to select, or enter your own value.</p>
      </div>}
    </div>
  );
}
