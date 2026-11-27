"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type Option = { value: string; label: string };

/** Thin wrapper over the shadcn Select: pass a list of {value,label}. `value=null` shows the placeholder. */
export function OptionSelect({
  value,
  onValueChange,
  options,
  placeholder,
  id,
  className,
  disabled,
  invalid,
}: {
  value: string | null;
  onValueChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  invalid?: boolean;
}) {
  return (
    <Select items={options} value={value} onValueChange={(v) => v !== null && onValueChange(v)} disabled={disabled}>
      <SelectTrigger id={id} className={className ?? "w-full"} aria-invalid={invalid}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
