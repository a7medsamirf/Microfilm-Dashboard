"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
}

/** A native dropdown, styled to match the app: one field, one choice, works on phones too. */
export function Select({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="border-input bg-background focus-visible:ring-ring/60 h-9 w-full cursor-pointer appearance-none rounded-xl border ps-3 pe-8 text-xs font-semibold outline-none focus-visible:ring-2"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown className="text-muted-foreground pointer-events-none absolute inset-y-0 end-2.5 my-auto size-3.5" />
    </div>
  );
}

/** The dropdown with its label above it, for filter rows. */
export function SelectField({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  className?: string;
}) {
  return (
    <label className={cn("block space-y-1", className)}>
      <span className="text-muted-foreground block text-[11px] font-semibold">{label}</span>
      <Select value={value} onChange={onChange} options={options} label={label} />
    </label>
  );
}
