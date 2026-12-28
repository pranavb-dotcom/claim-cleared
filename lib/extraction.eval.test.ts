// Accuracy check for the AI policy reader. Sends public/sample-policy.pdf to the model and
// compares each extracted rule with the hand-checked answers in lib/sample-policy.ts.
// Needs GEMINI_API_KEY (free) or ANTHROPIC_API_KEY. Run: npm run eval
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractPolicy } from "./ai";
import { SAMPLE_POLICY } from "./sample-policy";
import type { PolicyFacts } from "./types";

const FIELDS = [
  "sumInsured", "roomRent", "icuLimit", "proportionateDeduction", "copay", "deductible",
  "initialWaitingDays", "pedWaitingMonths", "specificWaiting", "maternity", "subLimits",
  "consumablesCovered", "preHospDays", "postHospDays", "dayCareCovered", "intimation",
] as const;

const norm = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(norm).map((x) => JSON.stringify(x)).sort();
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).sort().map(([k, x]) => [k, typeof x === "string" ? x.toLowerCase().trim() : norm(x)]));
  return v;
};

describe.skipIf(!process.env.GEMINI_API_KEY && !process.env.ANTHROPIC_API_KEY)("policy extraction", () => {
  it("reads the sample policy correctly", async () => {
    const pdf = readFileSync("public/sample-policy.pdf").toString("base64");
    const got: PolicyFacts = await extractPolicy([{ mimeType: "application/pdf", data: pdf }]);
    let right = 0, cited = 0;
    for (const f of FIELDS) {
      const ok = JSON.stringify(norm(got[f].value)) === JSON.stringify(norm(SAMPLE_POLICY[f].value));
      if (ok) right++;
      if (got[f].cite?.section) cited++;
      console.log(`${ok ? "✓" : "✗"} ${f}`, ok ? "" : `\n   expected ${JSON.stringify(SAMPLE_POLICY[f].value)}\n   got      ${JSON.stringify(got[f].value)}`);
    }
    console.log(`\nAccuracy: ${right}/${FIELDS.length} rules correct; ${cited}/${FIELDS.length} with a citation`);
    expect(right / FIELDS.length).toBeGreaterThanOrEqual(0.85);
  }, 120_000);
});
