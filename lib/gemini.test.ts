// Checks the Gemini code path without calling Google: the SDK is replaced by a fake that
// returns canned replies, so parsing, validation and the retry are tested offline.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_POLICY } from "./sample-policy";

// Each queued reply is either text, or an Error the fake API throws.
const replies: (string | Error)[] = [];
const calls: { model?: string }[] = [];
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = {
      generateContent: async (req: { model?: string }) => {
        calls.push(req);
        const next = replies.shift() ?? "";
        if (next instanceof Error) throw next;
        return { text: next };
      },
    };
  },
}));

const { extractPolicyGemini, askPolicyGemini, GEMINI_MODELS } = await import("./gemini");
const { friendlyError } = await import("./ai");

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

  it("moves to the next model when one doesn't exist or has no free quota", async () => {
    replies.push(
      new Error('{"error":{"code":404,"message":"models/x is not found","status":"NOT_FOUND"}}'),
      new Error('{"error":{"code":429,"message":"Quota exceeded, limit: 0","status":"RESOURCE_EXHAUSTED"}}'),
      JSON.stringify(SAMPLE_POLICY),
    );
    const p = await extractPolicyGemini("cGRm");
    expect(p.sumInsured.value).toBe(500000);
    expect(calls.map((c) => c.model)).toEqual(GEMINI_MODELS.slice(0, 3));
  });

  it("does not try other models for errors another model can't fix", async () => {
    replies.push(new Error('{"error":{"code":400,"message":"API key not valid","status":"INVALID_ARGUMENT"}}'));
    await expect(extractPolicyGemini("cGRm")).rejects.toThrow(/API key not valid/);
    expect(calls).toHaveLength(1);
  });
});

describe("error messages", () => {
  it("only calls it a busy limit for real 429s, not any message containing 'rate'", () => {
    expect(friendlyError(new Error("failed to generate content: bad request"), "Fallback").error).toBe("Fallback");
    expect(friendlyError(new Error('{"code":429,"status":"RESOURCE_EXHAUSTED"}'), "Fallback").error).toMatch(/limit/);
  });

  it("includes the technical detail but hides any API key", () => {
    const r = friendlyError(new Error("request to https://x?key=AIzaSECRET123 failed"), "Fallback");
    expect(r.detail).toContain("key=…");
    expect(r.detail).not.toContain("SECRET");
  });
});
