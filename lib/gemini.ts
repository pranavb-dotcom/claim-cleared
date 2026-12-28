import { GoogleGenAI } from "@google/genai";
import type { BillReading, DocPart, PolicyFacts } from "./types";
import { ASK_SYSTEM, BILL_SYSTEM, billJsonSchema, EXTRACT_SYSTEM, factsText, parseBill, parsePolicy, policyJsonSchema } from "./schema";

// Google Gemini, used by default because its API has a free tier.
// Google renames and retires models often, and free-tier quotas differ by model, so the app
// tries these in order and remembers the first one that works. GEMINI_MODEL, if set, goes first.
export const GEMINI_MODELS = [
  ...new Set([
    ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : []),
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
  ]),
];
let workingModel: string | null = null;
export const GEMINI_MODEL = GEMINI_MODELS[0];

export function hasGeminiKey() {
  return Boolean(process.env.GEMINI_API_KEY);
}

function client() {
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

/** True when another model might work: this one doesn't exist, has no quota, or is overloaded. */
function tryNextModel(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return /\b(404|429|500|503)\b|NOT_FOUND|RESOURCE_EXHAUSTED|UNAVAILABLE|INTERNAL|not found|quota|overloaded|high demand/i.test(
    msg,
  );
}

/** Overloaded or a server hiccup: worth one more try on the same model after a short wait. */
function isTemporary(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return /\b(500|503)\b|UNAVAILABLE|INTERNAL|overloaded|high demand/i.test(msg);
}

const RETRY_DELAY_MS = process.env.NODE_ENV === "test" ? 0 : 2000;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** "404 NOT_FOUND: models/x is not found" from Google's JSON error text. */
function shortReason(msg: string) {
  try {
    const j = JSON.parse(msg.slice(msg.indexOf("{")));
    const err = j.error ?? j;
    return `${err.code ?? ""} ${err.status ?? ""}: ${String(err.message ?? "").slice(0, 90)}`.trim();
  } catch {
    return msg.slice(0, 90);
  }
}

type Req = Parameters<GoogleGenAI["models"]["generateContent"]>[0];

async function generate(req: Omit<Req, "model">) {
  const ai = client();
  const order = workingModel
    ? [workingModel, ...GEMINI_MODELS.filter((m) => m !== workingModel)]
    : GEMINI_MODELS;
  const failures: string[] = [];
  for (const model of order) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const res = await ai.models.generateContent({ ...req, model });
        workingModel = model;
        return res;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        console.error(
          `Gemini model ${model} failed (attempt ${attempt}):`,
          msg,
        );
        if (!tryNextModel(e)) throw e;
        if (attempt === 1 && isTemporary(e)) {
          await wait(RETRY_DELAY_MS);
          continue; // same model, once more
        }
        failures.push(`${model}: ${shortReason(msg)}`);
        break; // next model
      }
    }
  }
  // Every model failed: report each one, so the cause is visible in the app.
  throw new Error(failures.join(" | "));
}

/** Gemini sometimes wraps JSON in a code fence; take the outermost object. */
function parseJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON in model reply.");
  return JSON.parse(text.slice(start, end + 1));
}

const docParts = (docs: DocPart[]) => docs.map((d) => ({ inlineData: { mimeType: d.mimeType, data: d.data } }));

/** Asks for JSON matching a schema; if the first answer doesn't fit, asks once more with the error. */
async function structured<T>(docs: DocPart[], system: string, ask: string, schema: Record<string, unknown>, parse: (raw: unknown) => T, what: string): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const instruction =
      `${ask} Reply with a single JSON object that matches this JSON Schema exactly:\n` +
      JSON.stringify(schema) +
      (lastError ? `\n\nYour previous answer was invalid: ${lastError}. Fix it.` : "");
    const res = await generate({
      contents: [{ role: "user", parts: [...docParts(docs), { text: instruction }] }],
      config: { systemInstruction: system, responseMimeType: "application/json", temperature: 0 },
    });
    try {
      return parse(parseJson(res.text ?? ""));
    } catch (e) {
      lastError = e instanceof Error ? e.message.slice(0, 800) : "invalid JSON";
    }
  }
  throw new Error(`The model's answer did not match the ${what} format: ` + lastError);
}

export function extractPolicyGemini(docs: DocPart[]): Promise<PolicyFacts> {
  return structured(docs, EXTRACT_SYSTEM, "Record this policy's rules.", policyJsonSchema, parsePolicy, "policy");
}

export function readBillGemini(docs: DocPart[]): Promise<BillReading> {
  return structured(docs, BILL_SYSTEM, "Record this hospital estimate's amounts.", billJsonSchema, parseBill, "bill");
}

export async function askPolicyGemini(
  docs: DocPart[],
  question: string,
  history: { role: "user" | "assistant"; content: string }[],
  facts?: PolicyFacts,
) {
  const res = await generate({
    contents: [
      { role: "user", parts: [...docParts(docs), { text: "This is my policy. " + factsText(facts) }] },
      { role: "model", parts: [{ text: "Thanks. What would you like to know about it?" }] },
      ...history.slice(-6).map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      { role: "user", parts: [{ text: question }] },
    ],
    config: { systemInstruction: ASK_SYSTEM, temperature: 0.2 },
  });
  return res.text ?? "";
}
