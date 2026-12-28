// Checks the Gemini code path without calling Google: the SDK is replaced by a fake that
// returns canned replies, so parsing, validation and the retry are tested offline.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_POLICY } from "./sample-policy";

const replies: string[] = [];
const calls: unknown[] = [];
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async (req: unknown) => {
        calls.push(req);
        return { text: replies.shift() ?? "" };
      },
    };
  },
}));

const { extractPolicyGemini, askPolicyGemini } = await import("./gemini");

beforeEach(() => {
  replies.length = 0;
  calls.length = 0;
});

describe("Gemini provider", () => {
  it("parses a JSON reply wrapped in a code fence", async () => {
    replies.push("```json\n" + JSON.stringify(SAMPLE_POLICY) + "\n```");
    const p = await extractPolicyGemini("cGRm");
    expect(p.sumInsured.value).toBe(500000);
    expect(p.meta.isDemo).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("retries once when the first reply doesn't match the schema", async () => {
    replies.push(JSON.stringify({ meta: { policyName: "x" } }), JSON.stringify(SAMPLE_POLICY));
    const p = await extractPolicyGemini("cGRm");
    expect(p.roomRent.value).toEqual({ kind: "percentOfSI", percent: 1 });
    expect(calls).toHaveLength(2);
    expect(JSON.stringify(calls[1])).toContain("previous answer was invalid");
  });

  it("fails clearly after two bad replies", async () => {
    replies.push("not json", "still not json");
    await expect(extractPolicyGemini("cGRm")).rejects.toThrow(/did not match/);
  });

  it("sends the PDF and maps chat history to Gemini roles", async () => {
    replies.push("Covered after 24 months (Section 4.3).");
    const a = await askPolicyGemini("cGRm", "Is cataract covered?", [
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello" },
    ]);
    expect(a).toContain("4.3");
    const req = JSON.stringify(calls[0]);
    expect(req).toContain("application/pdf");
    expect(req).toContain('"role":"model"');
  });
});
