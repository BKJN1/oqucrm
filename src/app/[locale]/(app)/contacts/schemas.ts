import { z } from "zod";
import { SOURCES, STATUSES, PRIORITIES } from "@/components/contacts/constants";

/** "" -> null, so empty form fields are stored as NULL. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullish()
    .transform((v) => v ?? null);

const optionalEmail = z
  .string()
  .trim()
  .max(200)
  .refine((v) => v === "" || z.email().safeParse(v).success, "invalidEmail")
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .transform((v) => v ?? null);

const optionalDate = z
  .string()
  .trim()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "invalidDate")
  .transform((v) => (v === "" ? null : v))
  .nullish()
  .transform((v) => v ?? null);

export const contactSchema = z.object({
  full_name: z.string().trim().min(1, "required").max(200),
  phone: optionalText(40),
  email: optionalEmail,
  source: z.enum(SOURCES),
  status: z.enum(STATUSES),
  telegram_username: optionalText(64),
  birth_date: optionalDate,
  notes: optionalText(4000),
  owner_id: z.uuid().nullish(),
});
export type ContactInput = z.input<typeof contactSchema>;

export const idSchema = z.uuid();
export const idsSchema = z.array(z.uuid()).min(1).max(200);

export const tagSchema = z.object({
  name: z.string().trim().min(1, "required").max(40),
  color: z.string().max(20).default("gray"),
});

export const noteBodySchema = z.string().trim().min(1, "required").max(4000);

export const taskSchema = z.object({
  title: z.string().trim().min(1, "required").max(200),
  /** value of <input type="datetime-local">, e.g. 2026-11-28T10:00 (Asia/Almaty) */
  due_at: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v), "invalidDate")
    .nullish(),
  priority: z.enum(PRIORITIES).default("medium"),
});
