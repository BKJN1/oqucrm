"use client";
import { useTranslations } from "next-intl";
import type { StageRow } from "./types";

/** Returns a function that gives a stage its translated label (code -> enums.stage.*, custom stage -> its name). */
export function useStageLabel() {
  const t = useTranslations("enums");
  return (s: Pick<StageRow, "code" | "name">) => (s.code && t.has(`stage.${s.code}`) ? t(`stage.${s.code}`) : s.name);
}
