"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { MoonIcon, SunIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

const noop = () => () => {};

/** One click flips light <-> dark. next-themes keeps the choice in localStorage; the change plays as a circular reveal from the button. */
export function ThemeSwitcher() {
  const t = useTranslations("common.theme");
  const { resolvedTheme, setTheme } = useTheme();
  const ref = useRef<HTMLButtonElement>(null);
  // The theme is only known in the browser; render a neutral icon on the server to avoid a hydration mismatch.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [override, setOverride] = useState<boolean | null>(null);
  const isDark = override ?? (mounted && resolvedTheme === "dark");
  const next = isDark ? "light" : "dark";

  function toggle() {
    const root = document.documentElement;
    const flip = () => root.classList.toggle("dark", next === "dark");
    // next-themes does its own reflow work, so it saves the choice only after the animation, not during it.
    const save = () => {
      setTheme(next);
      setOverride(null);
    };
    setOverride(next === "dark");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !document.startViewTransition || !ref.current) {
      flip();
      return save();
    }

    const r = ref.current.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(flip);
    transition.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 220, easing: "ease-out", fill: "forwards", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => {});
    transition.finished.then(save, save);
  }

  return (
    <Button ref={ref} variant="outline" size="icon-sm" onClick={toggle} aria-label={t(next)} title={t(next)}>
      {isDark ? <SunIcon /> : <MoonIcon />}
    </Button>
  );
}
