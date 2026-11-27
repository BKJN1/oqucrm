"use client";
import { useTranslations } from "next-intl";
import { cn } from "cn";
import { COLOR_NAMES, dotClass } from "./colors";

/** Row of colour swatches (radio-like buttons). */
export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const t = useTranslations("admin.colors");
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup">
      {COLOR_NAMES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={t(c)}
          title={t(c)}
          onClick={() => onChange(c)}
          className={cn(
            "size-7 rounded-full ring-offset-2 ring-offset-background transition",
            dotClass(c),
            value === c ? "ring-2 ring-foreground" : "opacity-70 hover:opacity-100",
          )}
        />
      ))}
    </div>
  );
}
