// Anthropic Claude: the alternative provider, used only if ANTHROPIC_API_KEY is set and GEMINI_API_KEY isn't.
import Anthropic from "@anthropic-ai/sdk";
import type { BillReading, DocPart, PolicyFacts } from "./types";
import { ASK_SYSTEM, BILL_SYSTEM, billJsonSchema, EXTRACT_SYSTEM, factsText, parseBill, parsePolicy, policyJsonSchema } from "./schema";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export function hasClaudeKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

function client() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

type ImageType = "image/jpeg" | "image/png" | "image/webp" | "image/gif";

/** PDFs go in as documents, photos as images. The last block is cached for follow-up questions. */
function docBlocks(docs: DocPart[], cache = false): Anthropic.ContentBlockParam[] {
  return docs.map((d, i) => {
    const cache_control = cache && i === docs.length - 1 ? ({ type: "ephemeral" } as const) : undefined;
    if (d.mimeType === "application/pdf") {
      return { type: "document", source: { type: "base64", media_type: "application/pdf", data: d.data }, cache_control };
    }
    return { type: "image", source: { type: "base64", media_type: d.mimeType as ImageType, data: d.data }, cache_control };
  });
}

async function toolCall(docs: DocPart[], system: string, name: string, description: string, schema: Record<string, unknown>, ask: string) {
  const res = await client().messages.create({
    model: MODEL,
    max_tokens: 4096,
    system,
    tools: [{ name, description, input_schema: schema as Anthropic.Tool.InputSchema }],
    tool_choice: { type: "tool", name },
    messages: [{ role: "user", content: [...docBlocks(docs), { type: "text", text: ask }] }],
  });
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("The model did not return structured data.");
  return block.input;
}

export async function extractPolicyClaude(docs: DocPart[]): Promise<PolicyFacts> {
  const input = await toolCall(docs, EXTRACT_SYSTEM, "record_policy", "Record the claim-relevant rules of the health insurance policy.", policyJsonSchema, "Record this policy's rules with record_policy.");
  return parsePolicy(input);
}

export async function readBillClaude(docs: DocPart[]): Promise<BillReading> {
  const input = await toolCall(docs, BILL_SYSTEM, "record_bill", "Record the amounts on the hospital estimate or bill.", billJsonSchema, "Record this estimate's amounts with record_bill.");
  return parseBill(input);
}

export async function askPolicyClaude(
  docs: DocPart[],
  question: string,
  history: { role: "user" | "assistant"; content: string }[],
  facts?: PolicyFacts,
) {
  const res = await client().messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: ASK_SYSTEM,
    messages: [
      { role: "user", content: [...docBlocks(docs, true), { type: "text", text: "This is my policy. " + factsText(facts) }] },
      { role: "assistant", content: "Thanks. What would you like to know about it?" },
      ...history.slice(-6),
      { role: "user", content: question },
    ],
  });
  return res.content
    .filter((b) => b.type === "text")
    .map((b) => (b.type === "text" ? b.text : ""))
    .join("\n");
}
