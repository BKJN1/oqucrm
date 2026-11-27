import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type Risk = "high" | "medium" | "low";

const STYLES: Record<Risk, string> = {
  high: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  medium: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  low: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
};

/** Churn-risk badge. The rule itself lives in the SQL view `member_risk`. */
export function RiskBadge({ risk }: { risk: Risk }) {
  const t = useTranslations("groups.risk");
  return <Badge className={cn(STYLES[risk])}>{t(risk)}</Badge>;
}

/** Lessons-left badge: 0 or less is red, 1-2 amber, otherwise neutral green. */
export function LessonsBadge({ value }: { value: number }) {
  const style = value <= 0 ? STYLES.high : value <= 2 ? STYLES.medium : STYLES.low;
  return <Badge className={cn("tabular-nums", style)}>{value}</Badge>;
}
