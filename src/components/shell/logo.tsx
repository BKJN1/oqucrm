import { cn } from "@/lib/utils";

/**
 * OquCRM mark: a shanyrak (the crown of a Kazakh yurt) — "home" for the center's clients.
 * Colors come from the theme (primary / primary-foreground), so it always matches the buttons.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={cn("size-8 shrink-0", className)}>
      <rect width="120" height="120" rx="28" className="fill-primary" />
      <g fill="none" strokeLinecap="round" className="stroke-primary-foreground">
        <circle cx="60" cy="60" r="38" strokeWidth="7" />
        <path d="M28 42 Q60 68 92 42" strokeWidth="5" />
        <path d="M28 78 Q60 52 92 78" strokeWidth="5" />
        <path d="M42 28 Q68 60 42 92" strokeWidth="5" />
        <path d="M78 28 Q52 60 78 92" strokeWidth="5" />
      </g>
    </svg>
  );
}
