"use client";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { KeyRoundIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createUser, deleteUser, resetUserPassword, setUserActive, updateUser } from "@/app/[locale]/(app)/admin/users/actions";
import { ConfirmDialog } from "./confirm-dialog";
import { SimpleSelect } from "./simple-select";
import { useAdminAction } from "./use-admin-action";

export type UserRow = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role: "admin" | "head" | "manager";
  locale: "en" | "ru" | "kk";
  is_active: boolean;
  created_at: string;
};

type Role = UserRow["role"];
type Loc = UserRow["locale"];
const ROLES: Role[] = ["admin", "head", "manager"];
const LOCALES: Loc[] = ["en", "ru", "kk"];

const roleVariant = (r: Role) => (r === "admin" ? "default" : r === "head" ? "secondary" : "outline");

export function UsersManager({ users, currentUserId }: { users: UserRow[]; currentUserId: string }) {
  const t = useTranslations("admin.users");
  const tc = useTranslations("common");
  const tr = useTranslations("enums.role");
  const format = useFormatter();
  const { run, pending } = useAdminAction();

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [resetting, setResetting] = useState<UserRow | null>(null);
  const [deleting, setDeleting] = useState<UserRow | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreateOpen(true)}>
          <PlusIcon /> {t("add")}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">{tc("name")}</TableHead>
                <TableHead>{tc("email")}</TableHead>
                <TableHead>{tc("role")}</TableHead>
                <TableHead>{t("active")}</TableHead>
                <TableHead>{tc("createdAt")}</TableHead>
                <TableHead className="pr-4 text-right">{tc("actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">{tc("noData")}</TableCell>
                </TableRow>
              )}
              {users.map((u) => {
                const isSelf = u.id === currentUserId;
                return (
                  <TableRow key={u.id}>
                    <TableCell className="pl-4 font-medium">
                      {u.full_name || "—"}
                      {isSelf && <Badge variant="outline" className="ml-2">{t("you")}</Badge>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell><Badge variant={roleVariant(u.role)}>{tr(u.role)}</Badge></TableCell>
                    <TableCell>
                      <Switch
                        checked={u.is_active}
                        disabled={isSelf || pending}
                        aria-label={t("active")}
                        onCheckedChange={(v) =>
                          run(() => setUserActive(u.id, v), v ? t("toast.activated") : t("toast.deactivated"))
                        }
                      />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {format.dateTime(new Date(u.created_at), { dateStyle: "medium" })}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" title={tc("edit")} onClick={() => setEditing(u)}>
                          <PencilIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" title={t("resetPassword")} onClick={() => setResetting(u)}>
                          <KeyRoundIcon />
                        </Button>
                        <Button variant="ghost" size="icon-sm" title={tc("delete")} disabled={isSelf} onClick={() => setDeleting(u)}>
                          <Trash2Icon className="text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <CreateUserDialog open={createOpen} onOpenChange={setCreateOpen} />
      {editing && (
        <EditUserDialog key={editing.id} user={editing} isSelf={editing.id === currentUserId} onClose={() => setEditing(null)} />
      )}
      {resetting && <ResetPasswordDialog key={resetting.id} user={resetting} onClose={() => setResetting(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("deleteTitle", { name: deleting?.full_name ?? "" })}
        description={t("deleteText")}
        pending={pending}
        onConfirm={() => deleting && run(() => deleteUser(deleting.id), t("toast.deleted"), () => setDeleting(null))}
      />
    </div>
  );
}

/** Option lists shared by the create / edit dialogs. */
function useOptions() {
  const tr = useTranslations("enums.role");
  const tl = useTranslations("enums.language");
  return {
    roleOptions: ROLES.map((r) => ({ value: r, label: tr(r) })),
    localeOptions: LOCALES.map((l) => ({ value: l, label: tl(l) })),
  };
}

function CreateUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("admin.users");
  const tc = useTranslations("common");
  const { roleOptions, localeOptions } = useOptions();
  const { run, pending } = useAdminAction();
  const [form, setForm] = useState({ email: "", fullName: "", password: "", role: "manager" as Role, locale: "ru" as Loc });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("createTitle")}</DialogTitle>
          <DialogDescription>{t("createText")}</DialogDescription>
        </DialogHeader>
        <form
          id="create-user"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => createUser(form), t("toast.created"), () => {
              onOpenChange(false);
              setForm({ email: "", fullName: "", password: "", role: "manager", locale: "ru" });
            });
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="cu-name">{t("fullName")}</Label>
            <Input id="cu-name" required minLength={2} value={form.fullName} onChange={(e) => set("fullName", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cu-email">{tc("email")}</Label>
            <Input id="cu-email" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="cu-pass">{t("password")}</Label>
            <Input id="cu-pass" type="password" required minLength={8} autoComplete="new-password" value={form.password} onChange={(e) => set("password", e.target.value)} />
            <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>{tc("role")}</Label>
              <SimpleSelect value={form.role} onChange={(v) => set("role", v as Role)} options={roleOptions} />
            </div>
            <div className="grid gap-1.5">
              <Label>{tc("language")}</Label>
              <SimpleSelect value={form.locale} onChange={(v) => set("locale", v as Loc)} options={localeOptions} />
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{tc("cancel")}</Button>
          <Button type="submit" form="create-user" disabled={pending}>{tc("create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditUserDialog({ user, isSelf, onClose }: { user: UserRow; isSelf: boolean; onClose: () => void }) {
  const t = useTranslations("admin.users");
  const tc = useTranslations("common");
  const { roleOptions, localeOptions } = useOptions();
  const { run, pending } = useAdminAction();
  const [form, setForm] = useState({ fullName: user.full_name, phone: user.phone ?? "", role: user.role, locale: user.locale });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("editTitle")}</DialogTitle>
          <DialogDescription>{user.email}</DialogDescription>
        </DialogHeader>
        <form
          id="edit-user"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => updateUser({ id: user.id, ...form }), t("toast.updated"), onClose);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="eu-name">{t("fullName")}</Label>
            <Input id="eu-name" required minLength={2} value={form.fullName} onChange={(e) => set("fullName", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="eu-phone">{tc("phone")}</Label>
            <Input id="eu-phone" type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label>{tc("role")}</Label>
              <SimpleSelect value={form.role} onChange={(v) => set("role", v as Role)} options={roleOptions} />
              {isSelf && <p className="text-xs text-muted-foreground">{t("selfRoleHint")}</p>}
            </div>
            <div className="grid gap-1.5">
              <Label>{tc("language")}</Label>
              <SimpleSelect value={form.locale} onChange={(v) => set("locale", v as Loc)} options={localeOptions} />
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tc("cancel")}</Button>
          <Button type="submit" form="edit-user" disabled={pending}>{tc("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ user, onClose }: { user: UserRow; onClose: () => void }) {
  const t = useTranslations("admin.users");
  const tc = useTranslations("common");
  const { run, pending } = useAdminAction();
  const [password, setPassword] = useState("");

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("resetTitle")}</DialogTitle>
          <DialogDescription>{t("resetText", { name: user.full_name })}</DialogDescription>
        </DialogHeader>
        <form
          id="reset-pass"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => resetUserPassword(user.id, password), t("toast.passwordReset"), onClose);
          }}
        >
          <Label htmlFor="rp-pass" className="mb-1.5">{t("newPassword")}</Label>
          <Input id="rp-pass" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tc("cancel")}</Button>
          <Button type="submit" form="reset-pass" disabled={pending}>{t("resetPassword")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
