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

export type TemplateItem = { id: string; title: string; body: string; language: "en" | "ru" | "kk" };
export type ManagerOption = { id: string; fullName: string };
export type StartableContact = { id: string; fullName: string; telegramUsername: string | null };

export type InboxViewer = { id: string; role: "admin" | "head" | "manager" };
