"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { createStage, deleteStage, moveStage, updateStage } from "@/app/[locale]/(app)/admin/stages/actions";
import { ColorPicker } from "./color-picker";
import { badgeClass, dotClass } from "./colors";
import { ConfirmDialog } from "./confirm-dialog";
import { SimpleSelect } from "./simple-select";
import { useAdminAction } from "./use-admin-action";

export type StageRow = {
  id: string;
  code: string | null;
  name: string;
  position: number;
  color: string;
  is_won: boolean;
  is_lost: boolean;
};

const CODES = ["new", "trial_booked", "trial_done", "paid", "lost"] as const;
type Code = (typeof CODES)[number];
const CUSTOM = "custom";

export function StagesManager({ stages }: { stages: StageRow[] }) {
  const t = useTranslations("admin.stages");
  const tc = useTranslations("common");
  const ts = useTranslations("enums.stage");
  const { run, pending } = useAdminAction();
  const [editing, setEditing] = useState<StageRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<StageRow | null>(null);

  const label = (s: StageRow) => (s.code && (CODES as readonly string[]).includes(s.code) ? ts(s.code as Code) : s.name);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setEditing("new")}>
          <PlusIcon /> {t("add")}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {stages.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="divide-y">
              {stages.map((s, i) => (
                <li key={s.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-6 text-sm text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className={`size-3 shrink-0 rounded-full ${dotClass(s.color)}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{label(s)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {s.code ? `${t("code")}: ${s.code}` : t("customStage")}
                    </p>
                  </div>
                  {s.is_won && <Badge className={badgeClass("green")}>{t("won")}</Badge>}
                  {s.is_lost && <Badge className={badgeClass("red")}>{t("lost")}</Badge>}
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" title={t("moveUp")} disabled={i === 0 || pending}
                      onClick={() => run(() => moveStage(s.id, "up"), t("toast.moved"))}>
                      <ArrowUpIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" title={t("moveDown")} disabled={i === stages.length - 1 || pending}
                      onClick={() => run(() => moveStage(s.id, "down"), t("toast.moved"))}>
                      <ArrowDownIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" title={tc("edit")} onClick={() => setEditing(s)}>
                      <PencilIcon />
                    </Button>
                    <Button variant="ghost" size="icon-sm" title={tc("delete")} onClick={() => setDeleting(s)}>
                      <Trash2Icon className="text-destructive" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {editing && (
        <StageDialog key={editing === "new" ? "new" : editing.id} stage={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("deleteTitle", { name: deleting ? label(deleting) : "" })}
        description={t("deleteText")}
        pending={pending}
        onConfirm={() => deleting && run(() => deleteStage(deleting.id), tc("deleted"), () => setDeleting(null))}
      />
    </div>
  );
}

function StageDialog({ stage, onClose }: { stage: StageRow | null; onClose: () => void }) {
  const t = useTranslations("admin.stages");
  const tc = useTranslations("common");
  const ts = useTranslations("enums.stage");
  const { run, pending } = useAdminAction();
  const [form, setForm] = useState({
    name: stage?.name ?? "",
    code: stage?.code ?? CUSTOM,
    color: stage?.color ?? "slate",
    isWon: stage?.is_won ?? false,
    isLost: stage?.is_lost ?? false,
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const codeOptions = [
    { value: CUSTOM, label: t("customStage") },
    ...CODES.map((c) => ({ value: c, label: ts(c) })),
  ];

  function submit() {
    const payload = { ...form, code: form.code === CUSTOM ? null : (form.code as Code) };
    run(() => (stage ? updateStage(stage.id, payload) : createStage(payload)), tc("saved"), onClose);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{stage ? t("editTitle") : t("createTitle")}</DialogTitle>
        </DialogHeader>
        <form id="stage-form" className="grid gap-4" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="grid gap-1.5">
            <Label htmlFor="st-name">{tc("name")}</Label>
            <Input id="st-name" required maxLength={60} value={form.name} onChange={(e) => set("name", e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label>{t("code")}</Label>
            <SimpleSelect value={form.code} onChange={(v) => set("code", v)} options={codeOptions} />
            <p className="text-xs text-muted-foreground">{t("codeHint")}</p>
          </div>
          <div className="grid gap-1.5">
            <Label>{t("color")}</Label>
            <ColorPicker value={form.color} onChange={(c) => set("color", c)} />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <Label htmlFor="st-won">{t("isWon")}</Label>
            <Switch id="st-won" checked={form.isWon} onCheckedChange={(v) => setForm((f) => ({ ...f, isWon: v, isLost: v ? false : f.isLost }))} />
          </div>
          <div className="flex items-center justify-between rounded-lg border p-3">
            <Label htmlFor="st-lost">{t("isLost")}</Label>
            <Switch id="st-lost" checked={form.isLost} onCheckedChange={(v) => setForm((f) => ({ ...f, isLost: v, isWon: v ? false : f.isWon }))} />
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tc("cancel")}</Button>
          <Button type="submit" form="stage-form" disabled={pending}>{tc("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
