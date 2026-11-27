import { useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { STATUS_STYLES, TAG_COLORS, type Source, type Status, type TagRow } from "./constants";

export function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations("enums.contactStatus");
  return <Badge className={cn("border-0", STATUS_STYLES[status])}>{t(status)}</Badge>;
}

export function SourceBadge({ source }: { source: Source }) {
  const t = useTranslations("enums.source");
  return <Badge variant="outline">{t(source)}</Badge>;
}

export function TagBadge({ tag, className }: { tag: TagRow; className?: string }) {
  return <Badge className={cn("border-0", TAG_COLORS[tag.color] ?? TAG_COLORS.gray, className)}>{tag.name}</Badge>;
}
