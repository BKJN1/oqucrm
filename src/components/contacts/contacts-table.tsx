"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { toast } from "sonner";
import { MoreHorizontal, Pencil, Trash2, Users } from "lucide-react";
import { Link, useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteContact } from "@/app/[locale]/(app)/contacts/actions";
import { BulkBar } from "./bulk-bar";
import { SourceBadge, StatusBadge, TagBadge } from "./badges";
import { ConfirmDialog } from "./confirm-dialog";
import { ContactFormDialog } from "./contact-form-dialog";
import type { ContactRow, OwnerRow, TagRow } from "./constants";

type Props = {
  rows: ContactRow[];
  owners: OwnerRow[];
  tags: TagRow[];
  isHead: boolean;
};

export function ContactsTable({ rows, owners, tags, isHead }: Props) {
  const t = useTranslations("contacts");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const format = useFormatter();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<ContactRow | null>(null);
  const [deleting, setDeleting] = useState<ContactRow | null>(null);

  const allSelected = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const toggleAll = () => setSelected(allSelected ? [] : rows.map((r) => r.id));
  const toggleOne = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  function confirmDelete() {
    if (!deleting) return;
    const id = deleting.id;
    startTransition(async () => {
      const res = await deleteContact(id);
      if (res.ok) {
        toast.success(tc("deleted"));
        setSelected((s) => s.filter((x) => x !== id));
      } else {
        toast.error(te(res.error));
      }
      setDeleting(null);
    });
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-16 text-muted-foreground">
        <Users className="size-8" />
        <p className="text-sm">{t("empty")}</p>
      </div>
    );
  }

  return (
    <>
      {selected.length > 0 && <BulkBar ids={selected} owners={owners} tags={tags} isHead={isHead} onClear={() => setSelected([])} />}
      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10 pl-3">
                <Checkbox checked={allSelected} indeterminate={!allSelected && selected.length > 0} onCheckedChange={toggleAll} aria-label={tc("all")} />
              </TableHead>
              <TableHead>{tc("name")}</TableHead>
              <TableHead>{tc("phone")}</TableHead>
              <TableHead>{t("fields.source")}</TableHead>
              <TableHead>{tc("status")}</TableHead>
              <TableHead>{t("tags")}</TableHead>
              <TableHead>{tc("owner")}</TableHead>
              <TableHead>{tc("createdAt")}</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((c) => (
              <TableRow key={c.id} className="cursor-pointer" data-state={selected.includes(c.id) ? "selected" : undefined} onClick={() => router.push(`/contacts/${c.id}`)}>
                <TableCell className="pl-3" onClick={(e) => e.stopPropagation()}>
                  <Checkbox checked={selected.includes(c.id)} onCheckedChange={() => toggleOne(c.id)} aria-label={c.full_name} />
                </TableCell>
                <TableCell className="font-medium">
                  <Link href={`/contacts/${c.id}`} onClick={(e) => e.stopPropagation()} className="hover:underline">
                    {c.full_name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{c.phone ?? "—"}</TableCell>
                <TableCell>
                  <SourceBadge source={c.source} />
                </TableCell>
                <TableCell>
                  <StatusBadge status={c.status} />
                </TableCell>
                <TableCell>
                  <div className="flex max-w-56 flex-wrap gap-1">
                    {c.tags.map((tag) => (
                      <TagBadge key={tag.id} tag={tag} />
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{c.owner?.full_name ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{format.dateTime(new Date(c.created_at), { dateStyle: "medium" })}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={tc("actions")} />}>
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-auto">
                      <DropdownMenuItem onClick={() => setEditing(c)}>
                        <Pencil /> {tc("edit")}
                      </DropdownMenuItem>
                      {isHead && (
                        <DropdownMenuItem variant="destructive" onClick={() => setDeleting(c)}>
                          <Trash2 /> {tc("delete")}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ContactFormDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        contact={editing ?? undefined}
        owners={owners}
        canPickOwner={isHead}
      />
      <ConfirmDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)} pending={pending} onConfirm={confirmDelete} />
    </>
  );
}
