"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Bot, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Demo plan B: posts a fake Telegram message to /api/dev/simulate (same handler as the real webhook). */
export function SimulateDialog({ onDone }: { onDone: (conversationId?: string) => void }) {
  const t = useTranslations("inbox.simulate");
  const tl = useTranslations("enums.language");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("ru");
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();

  function submit() {
    if (!name.trim() || !text.trim()) return;
    startTransition(async () => {
      try {
        const res = await fetch("/api/dev/simulate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, language, text }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        toast.success(t("sent"));
        setText("");
        setOpen(false);
        onDone(json.result?.conversationId);
      } catch {
        toast.error(t("failed"));
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <Bot /> <span className="hidden sm:inline">{t("button")}</span>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="sim-name">{t("name")}</Label>
            <Input id="sim-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("namePlaceholder")} maxLength={100} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("language")}</Label>
            <Select
              value={language}
              onValueChange={(v) => v && setLanguage(v)}
              items={{ ru: tl("ru"), kk: tl("kk"), en: tl("en") }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["ru", "kk", "en"] as const).map((l) => (
                  <SelectItem key={l} value={l}>
                    {tl(l)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sim-text">{t("text")}</Label>
            <Textarea id="sim-text" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("textPlaceholder")} maxLength={4000} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={submit} disabled={pending || !name.trim() || !text.trim()}>
            {pending && <Loader2 className="animate-spin" />} {t("submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
