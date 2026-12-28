// Picks the AI provider. Gemini (free tier) is used if GEMINI_API_KEY is set;
// otherwise Claude if ANTHROPIC_API_KEY is set; otherwise the app runs in demo mode.
import type { PolicyFacts } from "./types";
import { askPolicyClaude, extractPolicyClaude, hasClaudeKey, MODEL as CLAUDE_MODEL } from "./claude";
import { askPolicyGemini, extractPolicyGemini, GEMINI_MODEL, hasGeminiKey } from "./gemini";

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

export function extractPolicy(pdfBase64: string): Promise<PolicyFacts> {
  return provider() === "gemini" ? extractPolicyGemini(pdfBase64) : extractPolicyClaude(pdfBase64);
}

export function askPolicy(pdfBase64: string, question: string, history: { role: "user" | "assistant"; content: string }[]) {
  return provider() === "gemini" ? askPolicyGemini(pdfBase64, question, history) : askPolicyClaude(pdfBase64, question, history);
}

/** Plain-language message, plus the technical reason so problems can be diagnosed. */
export function friendlyError(e: unknown, fallback: string) {
  const raw = e instanceof Error ? e.message : String(e);
  const busy = /\b429\b|RESOURCE_EXHAUSTED/i.test(raw);
  const detail = raw.replace(/key=[^&\s"]+/gi, "key=…").replace(/\s+/g, " ").slice(0, 240);
  return {
    error: busy ? "The free AI service has hit its limit for the moment. Please wait a minute and try again." : fallback,
    detail,
  };
}
