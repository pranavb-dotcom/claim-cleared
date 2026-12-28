import { describe, expect, it } from "vitest";
import { estimateClaim, monthsBetween, dailyCap } from "./engine";
import { SAMPLE_POLICY } from "./sample-policy";
import type { PolicyFacts, Scenario } from "./types";

const base: Scenario = {
  treatment: { kind: "illness" },
  preExisting: "no",
  policyStart: "2023-01-01",
  admission: "2026-06-01",
  priorCoverMonths: 0,
  insuredAge: 45,
  days: 4,
  dayCare: false,
  roomRentPerDay: 5000,
  icuDays: 0,
  icuRentPerDay: 0,
  bill: { doctorAndSurgery: 60000, otAndNursing: 40000, medicines: 30000, consumables: 0, implants: 0, diagnostics: 15000 },
  hospitalDifferentialBilling: true,
};

const P = SAMPLE_POLICY;
const withPolicy = (patch: Partial<PolicyFacts>): PolicyFacts => ({ ...P, ...patch });

describe("dates", () => {
  it("counts whole months", () => {
    expect(monthsBetween("2024-01-15", "2026-01-14")).toBe(23);
    expect(monthsBetween("2024-01-15", "2026-01-15")).toBe(24);
  });
});

describe("limits", () => {
  it("turns % of sum insured into a daily cap", () => {
    expect(dailyCap({ kind: "percentOfSI", percent: 1 }, 500000)).toBe(5000);
    expect(dailyCap({ kind: "none" }, 500000)).toBeNull();
    expect(dailyCap({ kind: "category", category: "Single AC room" }, 500000, 7000)).toBe(7000);
  });
});

describe("estimateClaim", () => {
  it("pays everything when the room is within the limit and nothing is excluded", () => {
    const e = estimateClaim(P, base);
    expect(e.totalBill).toBe(165000);
    expect(e.payable).toBe(165000);
    expect(e.status).toBe("covered");
  });

  it("applies proportionate deduction only to doctor, surgery, OT and nursing", () => {
    const e = estimateClaim(P, { ...base, roomRentPerDay: 8000, bill: { ...base.bill, consumables: 8000 } });
    // room 32,000 -> 20,000; AME 1,00,000 x 0.625 = 62,500; medicines 30,000; diagnostics 15,000; consumables 0
    expect(e.totalBill).toBe(185000);
    expect(e.payable).toBe(127500);
    expect(e.outOfPocket).toBe(57500);
    const pd = e.cuts.find((c) => c.title.startsWith("Proportionate"));
    expect(pd?.amount).toBe(37500);
    expect(e.lines.find((l) => l.label === "Medicines")?.paid).toBe(30000);
  });

  it("does not apply proportionate deduction where the hospital has flat pricing", () => {
    const e = estimateClaim(P, { ...base, roomRentPerDay: 8000, hospitalDifferentialBilling: false });
    expect(e.payable).toBe(165000 + 12000 - 12000); // only the extra room rent is lost
    expect(e.cuts.some((c) => c.title.startsWith("Proportionate"))).toBe(false);
  });

  it("never cuts ICU proportionately, but caps it at the ICU limit", () => {
    const e = estimateClaim(P, { ...base, roomRentPerDay: 8000, icuDays: 2, icuRentPerDay: 12000 });
    const icu = e.lines.find((l) => l.label.startsWith("ICU"));
    expect(icu?.billed).toBe(24000);
    expect(icu?.paid).toBe(20000); // 2% of 5L = 10,000 a day
  });

  it("rejects a listed treatment inside its waiting period", () => {
    const e = estimateClaim(P, { ...base, treatment: { kind: "listed", condition: "Cataract" }, policyStart: "2025-09-01" });
    expect(e.status).toBe("not-covered");
    expect(e.payable).toBe(0);
    expect(e.blockers[0].cite?.section).toBe("4.3");
  });

  it("counts ported cover towards waiting periods", () => {
    const e = estimateClaim(P, {
      ...base,
      treatment: { kind: "listed", condition: "Cataract" },
      policyStart: "2025-09-01",
      priorCoverMonths: 24,
      bill: { doctorAndSurgery: 25000, otAndNursing: 10000, medicines: 5000, consumables: 0, implants: 15000, diagnostics: 3000 },
      days: 1,
    });
    expect(e.blockers).toHaveLength(0);
    expect(e.payable).toBe(40000); // cataract sub-limit
  });

  it("rejects illness in the first 30 days but not an accident", () => {
    const ill = estimateClaim(P, { ...base, policyStart: "2026-05-20" });
    const acc = estimateClaim(P, { ...base, policyStart: "2026-05-20", treatment: { kind: "accident" } });
    expect(ill.status).toBe("not-covered");
    expect(acc.status).toBe("covered");
  });

  it("blocks a declared pre-existing disease before 36 months, warns when unsure", () => {
    const yes = estimateClaim(P, { ...base, preExisting: "yes", policyStart: "2024-06-01" });
    const unsure = estimateClaim(P, { ...base, preExisting: "unsure", policyStart: "2024-06-01" });
    expect(yes.status).toBe("not-covered");
    expect(unsure.status).toBe("covered");
    expect(unsure.warnings.some((w) => w.title.includes("pre-existing"))).toBe(true);
  });

  it("applies the 10% co-payment from age 60", () => {
    const e = estimateClaim(P, { ...base, insuredAge: 62 });
    expect(e.payable).toBe(148500);
  });

  it("applies deductible before co-pay and caps at sum insured", () => {
    const p = withPolicy({ deductible: { value: 10000 }, copay: { value: { percent: 20 } }, sumInsured: { value: 100000 }, roomRent: { value: { kind: "none" } } });
    const e = estimateClaim(p, base);
    // 1,65,000 - 10,000 = 1,55,000; less 20% = 1,24,000; capped at 1,00,000
    expect(e.payable).toBe(100000);
  });

  it("rejects maternity when excluded", () => {
    const e = estimateClaim(P, { ...base, treatment: { kind: "maternity" } });
    expect(e.status).toBe("not-covered");
  });

  it("matches the worked example on the landing page (appendix surgery preset)", () => {
    const e = estimateClaim(P, {
      ...base,
      days: 3,
      roomRentPerDay: 8000,
      bill: { doctorAndSurgery: 45000, otAndNursing: 30000, medicines: 18000, consumables: 6000, implants: 0, diagnostics: 9000 },
    });
    expect([e.totalBill, e.payable, e.outOfPocket]).toEqual([132000, 88875, 43125]);
  });

  it("never rejects a claim because of a rule the policy doesn't state clearly", () => {
    const p = withPolicy({ dayCareCovered: { value: false, unclear: true }, maternity: { value: { covered: false }, unclear: true } });
    const cataract = estimateClaim(p, { ...base, dayCare: true, treatment: { kind: "listed", condition: "Cataract" } });
    expect(cataract.blockers).toHaveLength(0);
    expect(cataract.payable).toBeGreaterThan(0);
    expect(cataract.warnings.some((w) => w.title.includes("Day care"))).toBe(true);
    const baby = estimateClaim(p, { ...base, treatment: { kind: "maternity" } });
    expect(baby.status).not.toBe("not-covered");
  });

  it("still rejects when the policy clearly says day care isn't covered", () => {
    const p = withPolicy({ dayCareCovered: { value: false } });
    expect(estimateClaim(p, { ...base, dayCare: true }).status).toBe("not-covered");
  });
});
