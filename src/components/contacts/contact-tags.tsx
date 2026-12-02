"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addTagToContact, createTagForContact, removeTagFromContact } from "@/app/[locale]/(app)/contacts/actions";
import { TagBadge } from "./badges";
import { OptionSelect } from "./option-select";
import { TAG_COLOR_KEYS, TAG_COLORS, type TagRow } from "./constants";
import { cn } from "@/lib/utils";

type Props = {
  contactId: string;
  current: TagRow[];
  allTags: TagRow[];
  /** head/admin can also create brand-new tags (RLS on `tags`) */
  canCreate: boolean;
};

/** Tags of one contact: remove with the x, add an existing one from the select, or create a new one (head/admin). */
export function ContactTags({ contactId, current, allTags, canCreate }: Props) {
  const t = useTranslations("contacts");
  const te = useTranslations("errors");
  const [pending, startTransition] = useTransition();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState("blue");

  const available = allTags.filter((tag) => !current.some((c) => c.id === tag.id));

  /** Run an action and show the toast; the page refreshes itself through revalidatePath. */
  function run(action: () => Promise<{ ok: boolean; error?: string }>, onOk?: () => void) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) onOk?.();
      else toast.error(te(res.error ?? "unknown"));
    });
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {current.length === 0 && <span className="text-sm text-muted-foreground">{t("noTags")}</span>}
        {current.map((tag) => (
          <span key={tag.id} className="inline-flex items-center">
            <TagBadge tag={tag} className="pr-1" />
            <button
              type="button"
              disabled={pending}
              aria-label={t("removeTag", { name: tag.name })}
              className="-ml-4 rounded-full p-0.5 hover:bg-foreground/10"
              onClick={() => run(() => removeTagFromContact(contactId, tag.id))}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {available.length > 0 && (
          <OptionSelect
            className="w-44"
            value={null}
            disabled={pending}
            placeholder={t("addTag")}
            onValueChange={(id) => run(() => addTagToContact(contactId, id))}
            options={available.map((tag) => ({ value: tag.id, label: tag.name }))}
          />
        )}
        {canCreate && !creating && (
          <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
            <Plus /> {t("newTag")}
          </Button>
        )}
      </div>
      {canCreate && creating && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => createTagForContact(contactId, { name, color }),
              () => {
                setName("");
                setCreating(false);
              },
            );
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("tagName")} className="w-40" maxLength={40} autoFocus />
          <div className="flex gap-1">
            {TAG_COLOR_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                aria-label={key}
                onClick={() => setColor(key)}
                className={cn("size-5 rounded-full border-2", TAG_COLORS[key], color === key ? "border-foreground" : "border-transparent")}
              />
            ))}
          </div>
          <Button type="submit" size="sm" disabled={pending || !name.trim()}>
            {t("createTag")}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setCreating(false)}>
            <X />
          </Button>
        </form>
      )}
    </div>
  );
}
