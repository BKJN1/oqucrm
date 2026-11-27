import "server-only";
import { handleUpdate, type HandleResult } from "./handle-update";

/** The simulator is always on in dev; in production it needs ALLOW_SIMULATE=1 (demo plan B). */
export const simulateEnabled = () => process.env.NODE_ENV !== "production" || process.env.ALLOW_SIMULATE === "1";

/** Stable negative chat id per (org, name): the same name always lands in the same simulated chat. */
function fakeChatId(name: string): number {
  let h = 7;
  for (const ch of name.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) % 1_000_000_000;
  return -(h + 1);
}

/** Builds a fake Telegram Update and feeds it to the real handler. */
export async function simulateIncoming(input: {
  orgId: string;
  name: string;
  language: string;
  text: string;
}): Promise<HandleResult> {
  const [first, ...rest] = input.name.trim().split(/\s+/);
  const chatId = fakeChatId(`${input.orgId}:${input.name}`);
  return handleUpdate(
    {
      // Unique and below 2^53: ms timestamp * 1000 + random
      update_id: Date.now() * 1000 + Math.floor(Math.random() * 1000),
      message: {
        message_id: Math.floor(Math.random() * 1_000_000),
        date: Math.floor(Date.now() / 1000),
        chat: { id: chatId, type: "private" },
        from: {
          id: Math.abs(chatId),
          first_name: first,
          last_name: rest.join(" ") || undefined,
          language_code: input.language,
        },
        text: input.text,
      },
    },
    { orgId: input.orgId },
  );
}
