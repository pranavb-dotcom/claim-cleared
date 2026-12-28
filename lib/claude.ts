import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { PolicyFacts } from "./types";

export const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export function hasClaudeKey() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

export function client() {
  return new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
}

// ---------- Schema the model must fill ----------

const cite = z
  .object({ section: z.string(), page: z.number().int().optional(), quote: z.string() })
  .optional();
const fact = <T extends z.ZodTypeAny>(v: T) => z.object({ value: v, cite, unclear: z.boolean().optional() });

const limit = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("percentOfSI"), percent: z.number() }),
  z.object({ kind: z.literal("fixed"), amount: z.number() }),
  z.object({ kind: z.literal("category"), category: z.string() }),
]);

export const PolicyFactsSchema = z.object({
  meta: z.object({ policyName: z.string(), insurer: z.string(), isDemo: z.boolean().default(false) }),
  sumInsured: fact(z.number()),
  roomRent: fact(limit),
  icuLimit: fact(limit),
  proportionateDeduction: fact(z.boolean()),
  copay: fact(z.object({ percent: z.number(), minAge: z.number().optional() })),
  deductible: fact(z.number()),
  initialWaitingDays: fact(z.number()),
  pedWaitingMonths: fact(z.number()),
  specificWaiting: fact(z.object({ months: z.number(), conditions: z.array(z.string()) })),
  maternity: fact(z.object({ covered: z.boolean(), waitingMonths: z.number().optional() })),
  subLimits: fact(z.array(z.object({ treatment: z.string(), amount: z.number(), per: z.string() }))),
  consumablesCovered: fact(z.boolean()),
  preHospDays: fact(z.number()),
  postHospDays: fact(z.number()),
  dayCareCovered: fact(z.boolean()),
  intimation: fact(z.object({ plannedHours: z.number(), emergencyHours: z.number(), docsDays: z.number() })),
  exclusions: fact(z.array(z.string())),
});

export const jsonSchema = z.toJSONSchema(PolicyFactsSchema, { target: "draft-7" }) as Record<string, unknown>;

export const EXTRACT_SYSTEM = `You read Indian health insurance policy documents and record the rules that decide how much a claim pays.

Rules:
- Use only what the document says. Never fill a value from general knowledge of other policies.
- For every field, add a cite with the section number, the page number of the PDF, and a short verbatim quote (under 30 words) that supports the value.
- If the document does not state a rule, use the safest neutral value (no limit = {"kind":"none"}, 0 for percentages, false for "covered") and set "unclear": true.
- Sum insured and amounts are in rupees as plain numbers (5,00,000 -> 500000).
- roomRent: "percentOfSI" when stated as % of sum insured per day; "fixed" for a rupee amount per day; "category" for a room type such as "single private AC room"; "none" if there is no cap.
- copay.minAge: set only if the co-pay applies from a certain age; omit it if it applies to everyone.
- specificWaiting.conditions: short plain names, e.g. "Cataract", "Hernia".
- exclusions: plain-English summaries, at most 12.
- meta.isDemo: false.`;

export async function extractPolicyClaude(pdfBase64: string): Promise<PolicyFacts> {
  const res = await client().messages.create({
    model: MODEL,
    max_tokens: 4096,
    system: EXTRACT_SYSTEM,
    tools: [
      {
        name: "record_policy",
        description: "Record the claim-relevant rules of the health insurance policy.",
        input_schema: jsonSchema as Anthropic.Tool.InputSchema,
      },
    ],
    tool_choice: { type: "tool", name: "record_policy" },
    messages: [
      {
        role: "user",
        content: [
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: pdfBase64 } },
          { type: "text", text: "Record this policy's rules with record_policy." },
        ],
      },
    ],
  });
  const block = res.content.find((b) => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("The model did not return policy data.");
  const parsed = PolicyFactsSchema.parse(block.input);
  return { ...parsed, meta: { ...parsed.meta, isDemo: false } } as PolicyFacts;
}

export const ASK_SYSTEM = `You help a policyholder in India understand their own health insurance policy, which is attached.

- Answer only from the attached policy. If it doesn't say, say so plainly.
- Write in plain, short sentences a non-expert understands. Use rupees.
- Quote the section number for every rule you rely on, like (Section 4.2).
- If the answer depends on facts you don't have (dates, age, whether a condition existed before), say what it depends on.
- Do not give medical or legal advice, and do not tell the user what to buy. You explain what this policy says.
- Reply in the language the user writes in (English or Hindi).`;

export async function askPolicyClaude(pdfBase64: string, question: string, history: { role: "user" | "assistant"; content: string }[]) {
  const res = await client().messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: ASK_SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "document",
            source: { type: "base64", media_type: "application/pdf", data: pdfBase64 },
            cache_control: { type: "ephemeral" },
          },
          { type: "text", text: "This is my policy." },
        ],
      },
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
