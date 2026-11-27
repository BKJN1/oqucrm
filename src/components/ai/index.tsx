"use client";

/**
 * AI UI contract. Owned by the AI work package — these are STUBS with the final props.
 * Other features import from "@/components/ai" and must not change these signatures.
 */

/** Button in the inbox composer: streams a suggested reply in the client's language into the composer. */
export function AiReplyButton(_props: { conversationId: string; onText: (fullText: string) => void; disabled?: boolean }) {
  return null;
}

/** Side panel in the inbox: extracts course / age / budget / time from the chat and offers "Create deal". */
export function AiExtractDealPanel(_props: { conversationId: string; contactId: string }) {
  return null;
}

/** Small hot/warm/cold badge for a conversation (reads cached ai_insights; may trigger analysis). */
export function AiLeadBadge(_props: { conversationId: string; compact?: boolean }) {
  return null;
}

/** Contact card block: 3-bullet summary + churn risk explanation. */
export function AiContactSummary(_props: { contactId: string }) {
  return null;
}

/** Dashboard box: ask analytics in natural language (mapped to predefined safe queries). */
export function AiAskAnalytics() {
  return null;
}
