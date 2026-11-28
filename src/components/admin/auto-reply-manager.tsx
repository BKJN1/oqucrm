"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { BotIcon, MoonIcon, PencilIcon, PlusIcon, Trash2Icon, UtensilsIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "./confirm-dialog";
import { useAdminAction } from "./use-admin-action";
import {
  createAutoReplyWindow, deleteAutoReplyWindow, setAutoReplyMode, toggleAutoReplyWindow, updateAutoReplyWindow,
} from "@/app/[locale]/(app)/admin/auto-reply/actions";

export type WindowRow = { id: string; label: string; days: number[]; startTime: string; endTime: string; isActive: boolean };
type Mode = "off" | "schedule" | "always";
type Draft = Omit<WindowRow, "id" | "isActive">;

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const MODES: Mode[] = ["off", "schedule", "always"];

/** Admin: when the AI answers Telegram clients by itself (off / inside time windows / always). */
export function AutoReplyManager({ mode, activeNow, windows }: { mode: Mode; activeNow: boolean; windows: WindowRow[] }) {
  const t = useTranslations("admin.autoReply");
  const tc = useTranslations("common");
  const { run, pending } = useAdminAction();
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [toDelete, setToDelete] = useState<WindowRow | null>(null);

  const dayShort = (d: number) => t(`days.${d}`);
  const daysLabel = (days: number[]) =>
    days.length === 7 ? t("everyDay") : days.join() === "1,2,3,4,5" ? t("weekdays") : days.join() === "6,7" ? t("weekend") : days.map(dayShort).join(", ");

  const presets: { icon: typeof MoonIcon; draft: Draft }[] = [
    { icon: MoonIcon, draft: { label: t("presetNight"), days: DAYS, startTime: "20:00", endTime: "09:00" } },
    { icon: UtensilsIcon, draft: { label: t("presetLunch"), days: [1, 2, 3, 4, 5], startTime: "13:00", endTime: "14:00" } },
  ];

  function save() {
    if (!editing) return;
    const { id, draft } = editing;
    run(() => (id ? updateAutoReplyWindow(id, draft) : createAutoReplyWindow(draft)), tc("saved"), () => setEditing(null));
  }

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BotIcon className="size-5" /> {t("modeTitle")}
          </CardTitle>
          <CardDescription>{t("modeDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={t("modeTitle")}>
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                disabled={pending}
                onClick={() => mode !== m && run(() => setAutoReplyMode(m), tc("saved"))}
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors",
                  mode === m ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                )}
              >
                <div className="text-sm font-semibold">{t(`mode.${m}`)}</div>
                <div className={cn("mt-1 text-xs", mode === m ? "text-primary-foreground/75" : "text-muted-foreground")}>{t(`modeHint.${m}`)}</div>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className={cn("size-2 rounded-full", activeNow ? "bg-emerald-500" : "bg-muted-foreground/40")} />
            {activeNow ? t("nowOn") : t("nowOff")}
          </div>
        </CardContent>
      </Card>

      <Card className={cn(mode !== "schedule" && "opacity-60")}>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div className="grid gap-1.5">
            <CardTitle>{t("windowsTitle")}</CardTitle>
            <CardDescription>{mode === "schedule" ? t("windowsDescription") : t("windowsInactive")}</CardDescription>
          </div>
          <Button size="sm" onClick={() => setEditing({ id: null, draft: { label: "", days: DAYS, startTime: "18:00", endTime: "08:00" } })}>
            <PlusIcon /> {t("add")}
          </Button>
        </CardHeader>
        <CardContent className="grid gap-3">
          {windows.length === 0 && (
            <div className="grid gap-2">
              <p className="text-sm text-muted-foreground">{t("empty")}</p>
              <div className="flex flex-wrap gap-2">
                {presets.map(({ icon: Icon, draft }) => (
                  <Button key={draft.label} variant="outline" size="sm" disabled={pending} onClick={() => run(() => createAutoReplyWindow(draft), tc("saved"))}>
                    <Icon /> {draft.label} {draft.startTime}–{draft.endTime}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {windows.map((w) => (
            <div key={w.id} className="flex flex-wrap items-center gap-3 rounded-xl border p-3">
              <Switch checked={w.isActive} disabled={pending} onCheckedChange={(v) => run(() => toggleAutoReplyWindow(w.id, v), tc("saved"))} aria-label={t("active")} />
              <div className="min-w-0 flex-1">
                <div className="font-medium">{w.label}</div>
                <div className="text-sm text-muted-foreground">
                  {w.startTime}–{w.endTime} · {daysLabel(w.days)}
                  {w.endTime < w.startTime && ` · ${t("overnight")}`}
                </div>
              </div>
              {!w.isActive && <Badge variant="secondary">{t("paused")}</Badge>}
              <Button variant="ghost" size="icon-sm" aria-label={tc("edit")} onClick={() => setEditing({ id: w.id, draft: { label: w.label, days: w.days, startTime: w.startTime, endTime: w.endTime } })}>
                <PencilIcon />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={tc("delete")} onClick={() => setToDelete(w)}>
                <Trash2Icon />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("rulesTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>{t("rule1")}</li>
            <li>{t("rule2")}</li>
            <li>{t("rule3")}</li>
          </ul>
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <form
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <DialogHeader>
              <DialogTitle>{editing?.id ? t("editTitle") : t("addTitle")}</DialogTitle>
            </DialogHeader>
            {editing && (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="arw-label">{t("label")}</Label>
                  <Input id="arw-label" required maxLength={60} placeholder={t("labelPlaceholder")} value={editing.draft.label} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, label: e.target.value } })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="arw-start">{t("from")}</Label>
                    <Input id="arw-start" type="time" required value={editing.draft.startTime} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, startTime: e.target.value } })} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="arw-end">{t("to")}</Label>
                    <Input id="arw-end" type="time" required value={editing.draft.endTime} onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, endTime: e.target.value } })} />
                  </div>
                </div>
                {editing.draft.endTime < editing.draft.startTime && <p className="text-xs text-muted-foreground">{t("overnightHint")}</p>}
                <div className="grid gap-1.5">
                  <Label>{t("daysLabel")}</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {DAYS.map((d) => {
                      const on = editing.draft.days.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={on}
                          onClick={() => {
                            const days = on ? editing.draft.days.filter((x) => x !== d) : [...editing.draft.days, d].sort();
                            setEditing({ ...editing, draft: { ...editing.draft, days } });
                          }}
                          className={cn("h-8 min-w-10 rounded-lg border px-2 text-sm", on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}
                        >
                          {dayShort(d)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
            <DialogFooter>
              <Button type="submit" disabled={pending || !editing?.draft.label.trim() || !editing?.draft.days.length || editing?.draft.startTime === editing?.draft.endTime}>
                {tc("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(v) => !v && setToDelete(null)}
        title={t("deleteTitle", { label: toDelete?.label ?? "" })}
        pending={pending}
        onConfirm={() => toDelete && run(() => deleteAutoReplyWindow(toDelete.id), tc("deleted"), () => setToDelete(null))}
      />
    </div>
  );
}
