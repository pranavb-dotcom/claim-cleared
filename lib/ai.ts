// Picks the AI provider. Gemini (free tier) is used if GEMINI_API_KEY is set;
// otherwise Claude if ANTHROPIC_API_KEY is set; otherwise the app runs in demo mode.
import type { BillReading, DocPart, PolicyFacts } from "./types";
import { askPolicyClaude, extractPolicyClaude, hasClaudeKey, MODEL as CLAUDE_MODEL, readBillClaude } from "./claude";
import { askPolicyGemini, extractPolicyGemini, GEMINI_MODEL, hasGeminiKey, readBillGemini } from "./gemini";

export type Provider = "gemini" | "claude" | null;

export function provider(): Provider {
  if (hasGeminiKey()) return "gemini";
  if (hasClaudeKey()) return "claude";
  return null;
}

export function hasKey() {
  return provider() !== null;
}

export function modelName() {
  const p = provider();
  return p === "gemini" ? GEMINI_MODEL : p === "claude" ? CLAUDE_MODEL : null;
}

export function extractPolicy(docs: DocPart[]): Promise<PolicyFacts> {
  return provider() === "gemini" ? extractPolicyGemini(docs) : extractPolicyClaude(docs);
}

export function readBill(docs: DocPart[]): Promise<BillReading> {
  return provider() === "gemini" ? readBillGemini(docs) : readBillClaude(docs);
}

export function askPolicy(
  docs: DocPart[],
  question: string,
  history: { role: "user" | "assistant"; content: string }[],
  facts?: PolicyFacts,
) {
  return provider() === "gemini"
    ? askPolicyGemini(docs, question, history, facts)
    : askPolicyClaude(docs, question, history, facts);
}

/** Plain-language message, plus the technical reason so problems can be diagnosed. */
export function friendlyError(e: unknown, fallback: string) {
  const raw = e instanceof Error ? e.message : String(e);
  const busy = /\b(429|503)\b|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand/i.test(raw);
  const detail = raw.replace(/key=[^&\s"]+/gi, "key=…").replace(/\s+/g, " ").slice(0, 600);
  return {
    error: busy
      ? "The free AI service is busy right now, so this couldn't be done this time. Nothing is wrong with your file. Please try again in a minute."
      : fallback,
    detail,
  };
}
