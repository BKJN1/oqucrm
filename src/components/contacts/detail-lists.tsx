import { useFormatter, useTranslations } from "next-intl";
import { ArrowDownLeft, ArrowUpRight, CheckSquare, CreditCard, StickyNote } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Read-only lists for the contact detail tabs (plain server components). */

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">{text}</p>;
}

// ----- Timeline -----

export type TimelineItem = {
  key: string;
  kind: "note" | "message" | "task" | "payment";
  at: string;
  text: string;
  direction?: "in" | "out";
  done?: boolean;
};

const KIND_ICON = { note: StickyNote, message: ArrowDownLeft, task: CheckSquare, payment: CreditCard } as const;

export function TimelineList({ items }: { items: TimelineItem[] }) {
  const t = useTranslations("contacts.timeline");
  const format = useFormatter();
  if (items.length === 0) return <Empty text={t("empty")} />;

  return (
    <ol className="grid gap-3">
      {items.map((item) => {
        const Icon = item.kind === "message" && item.direction === "out" ? ArrowUpRight : KIND_ICON[item.kind];
        return (
          <li key={item.key} className="flex gap-3 rounded-lg border p-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="secondary">{t(`kind.${item.kind}`)}</Badge>
                <span>{format.dateTime(new Date(item.at), { dateStyle: "medium", timeStyle: "short" })}</span>
              </div>
              <p className={`mt-1 text-sm break-words whitespace-pre-wrap ${item.done ? "line-through" : ""}`}>{item.text}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ----- Deals -----

export type DealRow = {
  id: string;
  title: string;
  amount_kzt: number;
  stage: { code: string | null; name: string } | null;
};

export function DealsList({ deals }: { deals: DealRow[] }) {
  const t = useTranslations("contacts.dealsTab");
  const ts = useTranslations("enums.stage");
  const tc = useTranslations("common");
  const format = useFormatter();
  if (deals.length === 0) return <Empty text={t("empty")} />;

  return (
    <ul className="divide-y rounded-xl border">
      {deals.map((d) => (
        <li key={d.id}>
          <Link href={`/deals/${d.id}`} className="flex items-center justify-between gap-3 p-3 hover:bg-muted/50">
            <span className="min-w-0 truncate text-sm font-medium">{d.title}</span>
            <span className="flex shrink-0 items-center gap-3">
              <span className="text-sm text-muted-foreground">{tc("currency", { amount: format.number(d.amount_kzt) })}</span>
              {d.stage && <Badge variant="outline">{d.stage.code ? ts(d.stage.code) : d.stage.name}</Badge>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ----- Groups -----

export type GroupRow = {
  lessons_left: number;
  group: { id: string; name: string; teacher_name: string | null; schedule: string | null; course: { name: string } | null } | null;
};

export function GroupsList({ groups }: { groups: GroupRow[] }) {
  const t = useTranslations("contacts.groupsTab");
  if (groups.length === 0) return <Empty text={t("empty")} />;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("group")}</TableHead>
          <TableHead>{t("course")}</TableHead>
          <TableHead>{t("teacher")}</TableHead>
          <TableHead>{t("schedule")}</TableHead>
          <TableHead className="text-right">{t("lessonsLeft")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((g) => (
          <TableRow key={g.group?.id}>
            <TableCell className="font-medium">{g.group?.name}</TableCell>
            <TableCell>{g.group?.course?.name ?? "—"}</TableCell>
            <TableCell>{g.group?.teacher_name ?? "—"}</TableCell>
            <TableCell>{g.group?.schedule ?? "—"}</TableCell>
            <TableCell className="text-right">
              <Badge variant={g.lessons_left <= 0 ? "destructive" : "secondary"}>{g.lessons_left}</Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// ----- Payments -----

export type PaymentRow = {
  id: string;
  amount_kzt: number;
  method: string;
  lessons_added: number;
  paid_at: string;
  group: { name: string } | null;
};

export function PaymentsList({ payments }: { payments: PaymentRow[] }) {
  const t = useTranslations("contacts.paymentsTab");
  const tm = useTranslations("enums.paymentMethod");
  const tc = useTranslations("common");
  const format = useFormatter();
  if (payments.length === 0) return <Empty text={t("empty")} />;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("date")}</TableHead>
          <TableHead>{t("amount")}</TableHead>
          <TableHead>{t("method")}</TableHead>
          <TableHead>{t("group")}</TableHead>
          <TableHead className="text-right">{t("lessons")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {payments.map((p) => (
          <TableRow key={p.id}>
            <TableCell>{format.dateTime(new Date(p.paid_at), { dateStyle: "medium" })}</TableCell>
            <TableCell className="font-medium">{tc("currency", { amount: format.number(p.amount_kzt) })}</TableCell>
            <TableCell>{tm(p.method)}</TableCell>
            <TableCell>{p.group?.name ?? "—"}</TableCell>
            <TableCell className="text-right">{p.lessons_added > 0 ? `+${p.lessons_added}` : "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
