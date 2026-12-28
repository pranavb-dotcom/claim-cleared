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

const { extractPolicyGemini, askPolicyGemini, readBillGemini, GEMINI_MODELS } = await import("./gemini");
const PDF = [{ mimeType: "application/pdf", data: "cGRm" }];
const { friendlyError } = await import("./ai");

beforeEach(() => {
  replies.length = 0;
  calls.length = 0;
});

describe("Gemini provider", () => {
  it("parses a JSON reply wrapped in a code fence", async () => {
    replies.push("```json\n" + JSON.stringify(SAMPLE_POLICY) + "\n```");
    const p = await extractPolicyGemini(PDF);
    expect(p.sumInsured.value).toBe(500000);
    expect(p.meta.isDemo).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("retries once when the first reply doesn't match the schema", async () => {
    replies.push(JSON.stringify({ meta: { policyName: "x" } }), JSON.stringify(SAMPLE_POLICY));
    const p = await extractPolicyGemini(PDF);
    expect(p.roomRent.value).toEqual({ kind: "percentOfSI", percent: 1 });
    expect(calls).toHaveLength(2);
    expect(JSON.stringify(calls[1])).toContain("previous answer was invalid");
  });

  it("lists every model's reason when all of them fail", async () => {
    for (const m of GEMINI_MODELS) replies.push(new Error(`{"error":{"code":404,"message":"${m} gone","status":"NOT_FOUND"}}`));
    await expect(extractPolicyGemini(PDF)).rejects.toThrow(new RegExp(GEMINI_MODELS.map((m) => m.replace(/\./g, "\\.")).join(".*")));
  });

  it("fails clearly after two bad replies", async () => {
    replies.push("not json", "still not json");
    await expect(extractPolicyGemini(PDF)).rejects.toThrow(/did not match/);
  });

  it("sends the PDF and maps chat history to Gemini roles", async () => {
    replies.push("Covered after 24 months (Section 4.3).");
    const a = await askPolicyGemini(PDF, "Is cataract covered?", [
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello" },
    ]);
    expect(a).toContain("4.3");
    const req = JSON.stringify(calls[0]);
    expect(req).toContain("application/pdf");
    expect(req).toContain('"role":"model"');
  });

  it("gives the Ask tab the same rules the estimator uses", async () => {
    replies.push("ok");
    await askPolicyGemini(PDF, "Is cataract covered?", [], SAMPLE_POLICY);
    const req = JSON.stringify(calls[0]);
    expect(req).toContain("Rules already extracted");
    expect(req).toContain("specificWaiting");
  });

  it("sends photos as images, in order", async () => {
    replies.push(JSON.stringify(SAMPLE_POLICY));
    await extractPolicyGemini([
      { mimeType: "image/jpeg", data: "AAA" },
      { mimeType: "image/jpeg", data: "BBB" },
    ]);
    const req = JSON.stringify(calls[0]);
    expect(req.indexOf("AAA")).toBeLessThan(req.indexOf("BBB"));
    expect(req).toContain("image/jpeg");
  });

  it("keeps the rules even when the schedule in the reply is messy", async () => {
    replies.push(JSON.stringify({ ...SAMPLE_POLICY, schedule: { policyStart: "31/02/2024", members: [{ name: "Papa", age: "63 yrs" }, { age: 5 }], helpline: 1800 } }));
    const p = await extractPolicyGemini(PDF);
    expect(p.sumInsured.value).toBe(500000);
    expect(p.schedule?.policyStart).toBeUndefined(); // 31 Feb isn't a date
    expect(p.schedule?.members).toEqual([{ name: "Papa", relation: undefined, age: 63 }]);
    expect(calls).toHaveLength(1); // no retry needed
  });

  it("reads a hospital estimate into bill amounts", async () => {
    replies.push(JSON.stringify({ hospitalName: "City Hospital", treatment: "Appendectomy", days: "3", dayCare: false, roomRentPerDay: "8,000", icuDays: 0, icuRentPerDay: 0, doctorAndSurgery: 45000, otAndNursing: 30000, medicines: 18000, consumables: 6000, implants: 0, diagnostics: 9000 }));
    const b = await readBillGemini(PDF);
    expect(b.roomRentPerDay).toBe(8000);
    expect(b.days).toBe(3);
    expect(b.hospitalName).toBe("City Hospital");
  });

  it("asks again when an estimate reply has no amounts", async () => {
    replies.push(JSON.stringify({ days: 2 }), JSON.stringify({ days: 2, roomRentPerDay: 5000 }));
    const b = await readBillGemini(PDF);
    expect(b.roomRentPerDay).toBe(5000);
    expect(calls).toHaveLength(2);
  });

  it("moves to the next model when one doesn't exist or has no free quota", async () => {
    replies.push(
      new Error('{"error":{"code":404,"message":"models/x is not found","status":"NOT_FOUND"}}'),
      new Error('{"error":{"code":429,"message":"Quota exceeded, limit: 0","status":"RESOURCE_EXHAUSTED"}}'),
      JSON.stringify(SAMPLE_POLICY),
    );
    const p = await extractPolicyGemini(PDF);
    expect(p.sumInsured.value).toBe(500000);
    expect(calls.map((c) => c.model)).toEqual(GEMINI_MODELS.slice(0, 3));
  });

  it("retries an overloaded model once, then moves on", async () => {
    const busy = () => new Error('{"error":{"code":503,"message":"high demand","status":"UNAVAILABLE"}}');
    replies.push(busy(), busy(), JSON.stringify(SAMPLE_POLICY));
    const p = await extractPolicyGemini(PDF);
    expect(p.sumInsured.value).toBe(500000);
    const used = calls.map((c) => c.model);
    expect(used[0]).toBe(used[1]); // same model retried
    expect(used[2]).not.toBe(used[0]); // then the next one
  });

  it("succeeds on the retry when the overload clears", async () => {
    replies.push(new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}'), JSON.stringify(SAMPLE_POLICY));
    await extractPolicyGemini(PDF);
    expect(calls).toHaveLength(2);
    expect(calls[0].model).toBe(calls[1].model);
  });

  it("does not try other models for errors another model can't fix", async () => {
    replies.push(new Error('{"error":{"code":400,"message":"API key not valid","status":"INVALID_ARGUMENT"}}'));
    await expect(extractPolicyGemini(PDF)).rejects.toThrow(/API key not valid/);
    expect(calls).toHaveLength(1);
  });
});

describe("error messages", () => {
  it("only calls it a busy limit for real 429s, not any message containing 'rate'", () => {
    expect(friendlyError(new Error("failed to generate content: bad request"), "Fallback").error).toBe("Fallback");
    expect(friendlyError(new Error('{"code":429,"status":"RESOURCE_EXHAUSTED"}'), "Fallback").error).toMatch(/busy/);
    expect(friendlyError(new Error('{"code":503,"status":"UNAVAILABLE"}'), "Fallback").error).toMatch(/Nothing is wrong with your file/);
  });

  it("includes the technical detail but hides any API key", () => {
    const r = friendlyError(new Error("request to https://x?key=AIzaSECRET123 failed"), "Fallback");
    expect(r.detail).toContain("key=…");
    expect(r.detail).not.toContain("SECRET");
  });
});
