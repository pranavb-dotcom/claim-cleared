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
  const busy = /\b(429|503)\b|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand/i.test(raw);
  const detail = raw.replace(/key=[^&\s"]+/gi, "key=…").replace(/\s+/g, " ").slice(0, 600);
  return {
    error: busy
      ? "Google's free AI service is busy right now, so your policy couldn't be read this time. Nothing is wrong with your file. Please try again in a minute."
      : fallback,
    detail,
  };
}
