// A one-line summary of a policy, from its rules. Plain code, so it says the same thing every time.
import type { PolicyFacts } from "./types";
import { dailyCap, inr } from "./engine";

export interface Verdict {
  level: "strong" | "good" | "basic";
  headline: string;
  catches: string[]; // short phrases, most costly first
  unclearCount: number;
}

const RULE_KEYS = [
  "sumInsured", "roomRent", "icuLimit", "proportionateDeduction", "copay", "deductible", "initialWaitingDays",
  "pedWaitingMonths", "specificWaiting", "maternity", "subLimits", "consumablesCovered", "preHospDays",
  "postHospDays", "dayCareCovered", "intimation", "exclusions",
] as const;

export function verdict(p: PolicyFacts): Verdict {
  const catches: string[] = [];
  const SI = p.sumInsured.value;
  const clear = <K extends (typeof RULE_KEYS)[number]>(k: K) => !p[k].unclear;

  if (clear("roomRent") && p.roomRent.value.kind !== "none") {
    const cap = dailyCap(p.roomRent.value, SI);
    catches.push(p.roomRent.value.kind === "category" ? `room limited to ${p.roomRent.value.category}` : `room rent capped at ${inr(cap ?? 0)} a day`);
    if (clear("proportionateDeduction") && p.proportionateDeduction.value) catches.push("a costlier room cuts doctor and surgery payments too");
  }
  if (clear("copay") && p.copay.value.percent > 0)
    catches.push(`${p.copay.value.percent}% co-payment${p.copay.value.minAge !== undefined ? ` from age ${p.copay.value.minAge}` : " on every claim"}`);
  if (clear("deductible") && p.deductible.value > 0) catches.push(`you pay the first ${inr(p.deductible.value)} of each claim`);
  if (clear("subLimits") && p.subLimits.value.length > 0)
    catches.push(`caps on ${p.subLimits.value.map((s) => s.treatment.toLowerCase()).join(", ")}`);
  if (clear("consumablesCovered") && !p.consumablesCovered.value) catches.push("consumables like gloves and PPE kits aren't paid");
  if (clear("pedWaitingMonths") && p.pedWaitingMonths.value > 36) catches.push(`${p.pedWaitingMonths.value}-month wait for pre-existing diseases`);
  if (clear("dayCareCovered") && !p.dayCareCovered.value) catches.push("same-day procedures aren't covered");

  const unclearCount = RULE_KEYS.filter((k) => p[k].unclear).length;
  // Proportionate deduction is part of the room rent catch, so it doesn't count twice.
  const n = catches.filter((c) => !c.startsWith("a costlier room")).length;
  const level: Verdict["level"] = n <= 1 ? "strong" : n <= 3 ? "good" : "basic";
  const headline = {
    strong: "Strong cover: few rules here that cut claims",
    good: "Good cover, with a few catches to know",
    basic: "Basic cover: several rules can cut what you're paid",
  }[level];
  return { level, headline, catches, unclearCount };
}
