"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { FileText, Loader2, Paperclip, Save, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AiReplyButton } from "@/components/ai";
import { createTemplate, deleteTemplate, sendAttachment, sendMessage } from "@/app/[locale]/(app)/inbox/actions";
import type { TemplateItem } from "./types";

const LANGS = ["ru", "kk", "en"] as const;
const MAX_FILE_BYTES = 4 * 1024 * 1024;

export function Composer({
  conversationId,
  templates,
  canManageTemplates,
  defaultLanguage,
  disabled,
  onSent,
}: {
  conversationId: string;
  templates: TemplateItem[];
  canManageTemplates: boolean;
  /** Template language filter starts at the client's language. */
  defaultLanguage: string | null;
  disabled?: boolean;
  onSent?: () => void;
}) {
  const t = useTranslations("inbox");
  const te = useTranslations("errors");
  const tl = useTranslations("enums.language");
  const [draft, setDraft] = useState("");
  const [pending, startTransition] = useTransition();
  const [lang, setLang] = useState<string>(LANGS.includes(defaultLanguage as never) ? (defaultLanguage as string) : "all");
  const [saving, setSaving] = useState(false);
  const [tplTitle, setTplTitle] = useState("");
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);

  const shown = templates.filter((x) => lang === "all" || x.language === lang);

  function pickFile(f: File | null | undefined) {
    if (!f) return;
    if (f.size > MAX_FILE_BYTES) {
      toast.error(te("fileTooLarge"));
      return;
    }
    setFile(f);
  }

  function submit() {
    const body = draft.trim();
    if (!body && !file) {
      toast.error(t("composer.empty"));
      return;
    }
    startTransition(async () => {
      let res;
      if (file) {
        const form = new FormData();
        form.set("conversationId", conversationId);
        form.set("caption", body);
        form.set("file", file);
        res = await sendAttachment(form);
      } else {
        res = await sendMessage({ conversationId, body });
      }
      if (!res.ok) {
        toast.error(te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      setDraft("");
      setFile(null);
      onSent?.();
      if (res.data?.status === "failed") {
        const err = res.data.error;
        toast.error(t("composer.sendFailed", { error: err && te.has(err) ? te(err) : (err ?? "") }));
      }
      areaRef.current?.focus();
    });
  }

  function saveTemplate() {
    const body = draft.trim();
    if (!body || !tplTitle.trim()) return;
    startTransition(async () => {
      const res = await createTemplate({
        title: tplTitle,
        body,
        language: LANGS.includes(lang as never) ? (lang as (typeof LANGS)[number]) : "ru",
      });
      if (!res.ok) {
        toast.error(te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      toast.success(t("composer.templateSaved"));
      setTplTitle("");
      setSaving(false);
    });
  }

  function removeTemplate(id: string) {
    startTransition(async () => {
      const res = await deleteTemplate({ templateId: id });
      if (!res.ok) {
        toast.error(te.has(res.error) ? te(res.error) : te("unknown"));
        return;
      }
      toast.success(t("composer.templateDeleted"));
    });
  }

  return (
    <div className="space-y-2 border-t p-3">
      <Textarea
        ref={areaRef}
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          // Enter sends, Shift+Enter inserts a newline (IME composition is left alone).
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            if (!pending) submit();
          }
        }}
        onPaste={(e) => {
          // Pasting a screenshot attaches it.
          const f = e.clipboardData.files?.[0];
          if (f) {
            e.preventDefault();
            pickFile(f);
          }
        }}
        placeholder={t("composer.placeholder")}
        className="max-h-40 min-h-[4.5rem] resize-none"
      />
      {file && (
        <div className="flex w-fit max-w-full items-center gap-2 rounded-md border bg-muted/50 px-2 py-1 text-sm">
          <Paperclip className="size-3.5 shrink-0" />
          <span className="truncate">{file.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">{(file.size / 1024 < 1000 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1048576).toFixed(1)} MB`)}</span>
          <Button type="button" variant="ghost" size="icon-xs" aria-label={t("composer.attachRemove")} onClick={() => setFile(null)}>
            <X />
          </Button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Popover>
          <PopoverTrigger render={<Button type="button" variant="outline" size="sm" disabled={disabled} />}>
            <FileText /> {t("composer.templates")}
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 gap-2">
            <div className="flex flex-wrap gap-1">
              {(["all", ...LANGS] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`rounded-full border px-2 py-0.5 text-xs ${lang === l ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
                >
                  {l === "all" ? t("composer.allLanguages") : tl(l)}
                </button>
              ))}
            </div>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {shown.length === 0 && <p className="py-4 text-center text-sm text-muted-foreground">{t("composer.noTemplates")}</p>}
              {shown.map((tpl) => (
                <div key={tpl.id} className="group flex items-start gap-1 rounded-md hover:bg-muted">
                  <button
                    type="button"
                    className="min-w-0 flex-1 px-2 py-1.5 text-left"
                    title={t("composer.insertTemplate")}
                    onClick={() => {
                      setDraft((d) => (d ? `${d}\n${tpl.body}` : tpl.body));
                      areaRef.current?.focus();
                    }}
                  >
                    <div className="truncate text-sm font-medium">{tpl.title}</div>
                    <div className="line-clamp-2 text-xs text-muted-foreground">{tpl.body}</div>
                  </button>
                  {canManageTemplates && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="mt-1.5 mr-1 opacity-0 group-hover:opacity-100"
                      aria-label={t("composer.deleteTemplate")}
                      onClick={() => removeTemplate(tpl.id)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {canManageTemplates && (
              <div className="border-t pt-2">
                {saving ? (
                  <div className="flex gap-1">
                    <Input value={tplTitle} onChange={(e) => setTplTitle(e.target.value)} placeholder={t("composer.templateTitle")} />
                    <Button type="button" size="sm" disabled={!draft.trim() || !tplTitle.trim() || pending} onClick={saveTemplate}>
                      <Save />
                    </Button>
                  </div>
                ) : (
                  <Button type="button" variant="ghost" size="sm" disabled={!draft.trim()} onClick={() => setSaving(true)}>
                    <Save /> {t("composer.saveAsTemplate")}
                  </Button>
                )}
              </div>
            )}
          </PopoverContent>
        </Popover>

        <input
          ref={fileRef}
          type="file"
          className="hidden"
          onChange={(e) => {
            pickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <Button type="button" variant="outline" size="sm" disabled={disabled || pending} title={t("composer.attachHint")} onClick={() => fileRef.current?.click()}>
          <Paperclip /> {t("composer.attach")}
        </Button>

        <AiReplyButton conversationId={conversationId} onText={(text) => setDraft(text)} disabled={disabled || pending} />

        <span className="hidden flex-1 text-right text-xs text-muted-foreground sm:block">{t("composer.hint")}</span>
        <Button type="button" onClick={submit} disabled={disabled || pending || (!draft.trim() && !file)} className="ml-auto sm:ml-0">
          {pending ? <Loader2 className="animate-spin" /> : <Send />} {t("composer.send")}
        </Button>
      </div>
    </div>
  );
}
