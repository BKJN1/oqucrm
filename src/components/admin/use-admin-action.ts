"use client";
import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action";

/**
 * Runs a server action, shows a success / error toast and calls onOk.
 * Error codes come from the `errors` namespace (see runAction in src/lib/action.ts).
 */
export function useAdminAction() {
  const te = useTranslations("errors");
  const [pending, startTransition] = useTransition();

  function run<T>(action: () => Promise<ActionResult<T>>, successMessage: string, onOk?: () => void) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) {
        toast.success(successMessage);
        onOk?.();
      } else {
        toast.error(te(res.error as never));
      }
    });
  }

  return { run, pending };
}
