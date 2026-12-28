import { describe, expect, it } from "vitest";
import { keyDates, tips } from "./tips";
import { SAMPLE_POLICY as P } from "./sample-policy";
import type { PolicyFacts } from "./types";

const fmt = (d: Date) => d.toISOString().slice(0, 10);
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("tips", () => {
  it("writes tips from this policy's own numbers, each with its clause", () => {
    const { dos, donts } = tips(P);
    const all = [...dos, ...donts];
    expect(dos.some((t) => t.title.includes("₹5,000"))).toBe(true);
    expect(donts.some((t) => t.title.includes("upgrade"))).toBe(true);
    expect(dos.some((t) => t.title.includes("48 hours"))).toBe(true);
    expect(dos.some((t) => t.title.includes("10% co-payment"))).toBe(true);
    expect(dos.some((t) => t.title.includes("consumables"))).toBe(true);
    expect(all.filter((t) => t.cite).length).toBeGreaterThan(6);
  });

  it("leaves out tips that don't apply to the policy", () => {
    const p: PolicyFacts = {
      ...P,
      roomRent: { value: { kind: "none" } },
      copay: { value: { percent: 0 } },
      consumablesCovered: { value: true },
      subLimits: { value: [] },
    };
    const { dos, donts } = tips(p);
    const titles = [...dos, ...donts].map((t) => t.title).join(" | ");
    expect(titles).not.toMatch(/room costing|upgrade|co-payment|consumables|capped/i);
  });

  it("doesn't build a tip on a rule the policy doesn't state clearly", () => {
    const p: PolicyFacts = { ...P, roomRent: { value: { kind: "fixed", amount: 3000 }, unclear: true } };
    expect(tips(p).dos.some((t) => t.title.includes("₹3,000"))).toBe(false);
  });
});

describe("keyDates", () => {
  it("dates each waiting period from the policy start", () => {
    const d = keyDates(P, "2025-03-12");
    expect(d.map((x) => local(x.date))).toEqual(["2025-04-11", "2027-03-12", "2028-03-12"]);
  });

  it("counts ported cover and drops the first-30-days wait", () => {
    const d = keyDates(P, "2025-03-12", 24);
    expect(d).toHaveLength(2);
    expect(local(d[0].date)).toBe("2025-03-12");
    expect(local(d[1].date)).toBe("2026-03-12");
  });

  it("handles month ends", () => {
    const p: PolicyFacts = { ...P, specificWaiting: { value: { months: 1, conditions: ["Hernia"] } } };
    const d = keyDates(p, "2027-01-31").find((x) => x.label.startsWith("Listed"))!;
    expect(local(d.date)).toBe("2027-02-28");
    void fmt;
  });
});
