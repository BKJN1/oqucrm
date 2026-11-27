"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRightLeftIcon, BanknoteIcon, EditIcon, UserMinusIcon, UserPlusIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { addMember, moveMember, removeMember, setMemberLessons } from "@/app/[locale]/(app)/groups/actions";
import { ConfirmDialog } from "./confirm-dialog";
import { ContactCombobox } from "./contact-combobox";
import { PaymentDialog, type PaymentOptions } from "./payment-dialog";
import { LessonsBadge, RiskBadge, type Risk } from "./risk-badge";
import { SimpleSelect } from "./simple-select";

export type MemberRow = {
  contact_id: string;
  full_name: string;
  phone: string | null;
  lessons_left: number;
  joined_at: string;
  risk: Risk;
  absences_last3: number;
};

type DialogState = { kind: "lessons" | "move"; member: MemberRow } | null;

export function MembersTab({
  groupId,
  canManage,
  members,
  otherGroups,
  paymentOptions,
  capacity,
}: {
  groupId: string;
  canManage: boolean;
  members: MemberRow[];
  otherGroups: { id: string; name: string }[];
  paymentOptions: PaymentOptions;
  capacity: number;
}) {
  const t = useTranslations("groups");
  const tc = useTranslations("common");
  const te = useTranslations("errors");
  const format = useFormatter();
  const [pending, start] = useTransition();

  // Add student
  const [newContact, setNewContact] = useState("");
  const memberIds = new Set(members.map((m) => m.contact_id));
  const candidates = paymentOptions.contacts.filter((c) => !memberIds.has(c.id));

  // Per-member dialogs
  const [dialog, setDialog] = useState<DialogState>(null);
  const [lessonsValue, setLessonsValue] = useState("0");
  const [targetGroup, setTargetGroup] = useState("");
  const [payFor, setPayFor] = useState<string | null>(null);

  function run(fn: () => Promise<{ ok: boolean; error?: string }>, okMessage: string, after?: () => void) {
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(te(res.error ?? "unknown"));
      toast.success(okMessage);
      after?.();
    });
  }

  return (
    <div className="grid gap-4">
      {/* Add student */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="grid min-w-64 flex-1 gap-1.5 sm:max-w-sm">
          <Label>{t("addStudentTitle")}</Label>
          <ContactCombobox
            contacts={candidates}
            value={newContact}
            onChange={setNewContact}
            placeholder={t("selectContact")}
            searchPlaceholder={t("searchContact")}
            emptyText={t("noContactFound")}
          />
        </div>
        <Button
          disabled={!newContact || pending}
          onClick={() => run(() => addMember(groupId, newContact), t("added"), () => setNewContact(""))}
        >
          <UserPlusIcon /> {t("addStudent")}
        </Button>
        {members.length >= capacity && <span className="text-xs text-muted-foreground">{t("groupFull")}</span>}
      </div>

      {members.length === 0 ? (
        <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">{t("membersEmpty")}</p>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("student")}</TableHead>
                <TableHead className="hidden sm:table-cell">{t("joined")}</TableHead>
                <TableHead>{t("lessonsLeft")}</TableHead>
                <TableHead>{t("risk.label")}</TableHead>
                <TableHead className="w-40" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => (
                <TableRow key={m.contact_id}>
                  <TableCell>
                    <Link href={`/contacts/${m.contact_id}`} className="font-medium hover:underline">
                      {m.full_name}
                    </Link>
                    {m.phone && <div className="text-xs text-muted-foreground">{m.phone}</div>}
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">{format.dateTime(new Date(m.joined_at), { dateStyle: "medium" })}</TableCell>
                  <TableCell>
                    <LessonsBadge value={m.lessons_left} />
                  </TableCell>
                  <TableCell>
                    <RiskBadge risk={m.risk} />
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-0.5">
                      <Button variant="ghost" size="icon-sm" title={t("recordPayment")} aria-label={t("recordPayment")} onClick={() => setPayFor(m.contact_id)}>
                        <BanknoteIcon />
                      </Button>
                      {canManage && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title={t("setLessons")}
                            aria-label={t("setLessons")}
                            onClick={() => {
                              setLessonsValue(String(m.lessons_left));
                              setDialog({ kind: "lessons", member: m });
                            }}
                          >
                            <EditIcon />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title={t("move")}
                            aria-label={t("move")}
                            onClick={() => {
                              setTargetGroup("");
                              setDialog({ kind: "move", member: m });
                            }}
                          >
                            <ArrowRightLeftIcon />
                          </Button>
                        </>
                      )}
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon-sm" title={t("remove")} aria-label={t("remove")}>
                            <UserMinusIcon className="text-destructive" />
                          </Button>
                        }
                        title={t("removeTitle")}
                        description={t("removeText")}
                        confirmLabel={t("remove")}
                        pending={pending}
                        onConfirm={() => run(() => removeMember(groupId, m.contact_id), t("removed"))}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Set lessons manually */}
      <Dialog open={dialog?.kind === "lessons"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("setLessonsTitle")} — {dialog?.member.full_name}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="lessons-value">{t("lessonsValue")}</Label>
            <Input id="lessons-value" type="number" value={lessonsValue} onChange={(e) => setLessonsValue(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              {tc("cancel")}
            </Button>
            <Button
              disabled={pending || lessonsValue === ""}
              onClick={() =>
                dialog && run(() => setMemberLessons(groupId, dialog.member.contact_id, Number(lessonsValue)), t("lessonsUpdated"), () => setDialog(null))
              }
            >
              {tc("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move to another group */}
      <Dialog open={dialog?.kind === "move"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("moveTitle")} — {dialog?.member.full_name}
            </DialogTitle>
          </DialogHeader>
          {otherGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("noOtherGroups")}</p>
          ) : (
            <div className="grid gap-1.5">
              <Label>{t("moveTo")}</Label>
              <SimpleSelect
                value={targetGroup}
                onValueChange={setTargetGroup}
                placeholder={t("moveTo")}
                options={otherGroups.map((g) => ({ value: g.id, label: g.name }))}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(null)}>
              {tc("cancel")}
            </Button>
            <Button
              disabled={pending || !targetGroup}
              onClick={() => dialog && run(() => moveMember(groupId, targetGroup, dialog.member.contact_id), t("moved"), () => setDialog(null))}
            >
              {t("move")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One shared payment dialog; `key` remounts it with fresh defaults for each student. */}
      {payFor && (
        <PaymentDialog
          key={payFor}
          options={paymentOptions}
          defaultContactId={payFor}
          defaultGroupId={groupId}
          open
          onOpenChange={(o) => !o && setPayFor(null)}
        />
      )}
    </div>
  );
}
