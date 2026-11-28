/** Plain serializable shapes passed from the server page to the client inbox components. */

export type ConversationItem = {
  id: string;
  contactId: string;
  contactName: string | null;
  channel: "telegram" | "web" | "simulated";
  assigneeId: string | null;
  status: "open" | "closed";
  lastMessageAt: string;
  preview: string | null;
  unread: number;
};

export type MessageItem = {
  id: string;
  direction: "in" | "out";
  body: string;
  senderId: string | null;
  status: "received" | "pending" | "sent" | "failed";
  error: string | null;
  createdAt: string;
  /** Written by the AI auto-reply (night / lunch / always), not by a manager. */
  isAuto: boolean;
  /** Photo or document the client sent in Telegram (e.g. a payment receipt). */
  attachment: { kind: "photo" | "document"; name: string | null } | null;
};

export type ContactInfo = {
  id: string;
  fullName: string;
  phone: string | null;
  source: string;
  telegramUsername: string | null;
  languageCode: string | null;
  ownerName: string | null;
};

export type DealItem = {
  id: string;
  title: string;
  amountKzt: number;
  stageCode: string | null;
  stageName: string;
};

export type InvoiceItem = {
  id: string;
  number: number;
  description: string;
  amountKzt: number;
  lessons: number;
  status: "pending" | "paid" | "cancelled";
  method: string | null;
  dealId: string | null;
  createdAt: string;
  paidAt: string | null;
};

/** Active group for the invoice form: paying for it credits lessons to the client. */
export type GroupOption = { id: string; name: string; courseName: string; priceKzt: number };

export type TemplateItem = { id: string; title: string; body: string; language: "en" | "ru" | "kk" };
export type ManagerOption = { id: string; fullName: string };
export type StartableContact = { id: string; fullName: string; telegramUsername: string | null };

export type InboxViewer = { id: string; role: "admin" | "head" | "manager" };
