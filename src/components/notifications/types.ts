export type NotificationKind =
  | "message"
  | "conversation_assigned"
  | "deal_assigned"
  | "task_assigned"
  | "invoice_paid";

export type NotificationRow = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  link: string | null;
  is_read: boolean;
  created_at: string;
};

export const NOTIFICATION_SELECT = "id, kind, title, body, link, is_read, created_at";
