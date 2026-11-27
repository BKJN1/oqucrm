"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createTemplate, deleteTemplate, updateTemplate } from "@/app/[locale]/(app)/admin/templates/actions";
import { ConfirmDialog } from "./confirm-dialog";
import { SimpleSelect } from "./simple-select";
import { useAdminAction } from "./use-admin-action";

export type TemplateRow = { id: string; title: string; body: string; language: "en" | "ru" | "kk" };

const LANGS = ["en", "ru", "kk"] as const;

export function TemplatesManager({ templates }: { templates: TemplateRow[] }) {
  const t = useTranslations("admin.templates");
  const tc = useTranslations("common");
  const { run, pending } = useAdminAction();
  const [editing, setEditing] = useState<TemplateRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<TemplateRow | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <PlusIcon /> {t("add")}
        </Button>
      </div>

      {templates.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">{t("empty")}</CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {templates.map((tpl) => (
            <Card key={tpl.id}>
              <CardHeader className="flex-row items-center justify-between gap-2">
                <CardTitle className="flex min-w-0 items-center gap-2">
                  <span className="truncate">{tpl.title}</span>
                  <Badge variant="outline" className="uppercase">{tpl.language}</Badge>
                </CardTitle>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon-sm" title={tc("edit")} onClick={() => setEditing(tpl)}>
                    <PencilIcon />
                  </Button>
                  <Button variant="ghost" size="icon-sm" title={tc("delete")} onClick={() => setDeleting(tpl)}>
                    <Trash2Icon className="text-destructive" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <p className="line-clamp-4 text-sm whitespace-pre-wrap text-muted-foreground">{tpl.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <TemplateDialog key={editing === "new" ? "new" : editing.id} template={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("deleteTitle", { name: deleting?.title ?? "" })}
        pending={pending}
        onConfirm={() => deleting && run(() => deleteTemplate(deleting.id), tc("deleted"), () => setDeleting(null))}
      />
    </div>
  );
}

function TemplateDialog({ template, onClose }: { template: TemplateRow | null; onClose: () => void }) {
  const t = useTranslations("admin.templates");
  const tc = useTranslations("common");
  const tl = useTranslations("enums.language");
  const { run, pending } = useAdminAction();
  const [form, setForm] = useState({
    title: template?.title ?? "",
    body: template?.body ?? "",
    language: template?.language ?? ("ru" as TemplateRow["language"]),
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{template ? t("editTitle") : t("createTitle")}</DialogTitle>
        </DialogHeader>
        <form
          id="tpl-form"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => (template ? updateTemplate(template.id, form) : createTemplate(form)), tc("saved"), onClose);
          }}
        >
          <div className="grid grid-cols-[1fr_9rem] gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="tpl-title">{t("titleField")}</Label>
              <Input id="tpl-title" required maxLength={80} value={form.title} onChange={(e) => set("title", e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label>{tc("language")}</Label>
              <SimpleSelect
                value={form.language}
                onChange={(v) => set("language", v as TemplateRow["language"])}
                options={LANGS.map((l) => ({ value: l, label: tl(l) }))}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tpl-body">{t("body")}</Label>
            <Textarea id="tpl-body" required rows={6} maxLength={2000} value={form.body} onChange={(e) => set("body", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label>{t("preview")}</Label>
            <div className="rounded-xl rounded-bl-sm bg-muted px-3 py-2 text-sm whitespace-pre-wrap">
              {form.body || <span className="text-muted-foreground">{t("previewEmpty")}</span>}
            </div>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tc("cancel")}</Button>
          <Button type="submit" form="tpl-form" disabled={pending}>{tc("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
