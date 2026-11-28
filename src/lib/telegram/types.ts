/** The small part of the Telegram Update object we care about. */
export type TgChat = { id: number; type: string };
export type TgFrom = {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
};
export type TgMessage = {
  message_id: number;
  date: number;
  chat: TgChat;
  from?: TgFrom;
  text?: string;
  caption?: string;
  /** Photo sizes, smallest first. */
  photo?: { file_id: string; file_size?: number; width: number; height: number }[];
  document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
};
export type TgUpdate = { update_id: number; message?: TgMessage };

/** Simulated chats use NEGATIVE telegram_chat_id values (real private chats are positive). */
export const isSimulatedChatId = (id: number | null | undefined) => typeof id === "number" && id < 0;
