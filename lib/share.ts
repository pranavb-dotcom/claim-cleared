// The message a user sends to family, and the facts on the printable hospital card.
// Only rules the policy states clearly are included.
import type { PolicyFacts } from "./types";
import { dailyCap, inr } from "./engine";

export function roomAdvice(p: PolicyFacts): string | null {
  if (p.roomRent.unclear) return null;
  const v = p.roomRent.value;
  if (v.kind === "none") return "Any room category is covered (no room rent limit).";
  if (v.kind === "category") return `Ask for a room in this category: ${v.category}.`;
  const cap = dailyCap(v, p.sumInsured.value);
  return `Ask for a room costing ${inr(cap ?? 0)} a day or less${p.proportionateDeduction.value ? ". A costlier room cuts doctor and surgery payments too" : ""}.`;
}

export function goodToKnow(p: PolicyFacts): string[] {
  const out: string[] = [];
  if (!p.copay.unclear && p.copay.value.percent > 0)
    out.push(`${p.copay.value.percent}% co-payment ${p.copay.value.minAge !== undefined ? `for patients aged ${p.copay.value.minAge}+` : "on every claim"}`);
  if (!p.consumablesCovered.unclear && !p.consumablesCovered.value) out.push("Gloves, masks and PPE kits are not paid");
  if (!p.subLimits.unclear) for (const s of p.subLimits.value.slice(0, 3)) out.push(`${s.treatment}: up to ${inr(s.amount)} ${s.per}`);
  if (!p.icuLimit.unclear && p.icuLimit.value.kind !== "none" && p.icuLimit.value.kind !== "category")
    out.push(`ICU: up to ${inr(dailyCap(p.icuLimit.value, p.sumInsured.value) ?? 0)} a day`);
  return out;
}

export function shareText(p: PolicyFacts, siteUrl: string): string {
  const s = p.schedule ?? {};
  const it = p.intimation.value;
  const lines: string[] = [];
  lines.push(`*Our health insurance: ${p.meta.policyName}*`);
  lines.push(`Insurer: ${p.meta.insurer}`);
  if (s.policyNumber) lines.push(`Policy no: ${s.policyNumber}`);
  if (s.helpline) lines.push(`Claims helpline: ${s.helpline}${p.meta.isDemo ? " (sample number, not a real line)" : ""}`);
  if (s.members?.length) lines.push(`Covered: ${s.members.map((m) => m.name).join(", ")}`);
  lines.push(`Cover: up to ${inr(p.sumInsured.value)} a year`);
  lines.push("");
  lines.push("*If someone is admitted to hospital:*");
  lines.push(`1. Inform the insurer within ${it.emergencyHours} hours (for a planned admission, ${it.plannedHours} hours before).`);
  const room = roomAdvice(p);
  let n = 2;
  if (room) lines.push(`${n++}. ${room}`);
  lines.push(`${n++}. At the hospital's insurance desk, ask for cashless treatment. Carry the policy number and the patient's ID.`);
  lines.push(`${n++}. Keep every bill, report and the discharge summary. Send documents within ${it.docsDays} days of discharge.`);
  const extra = goodToKnow(p);
  if (extra.length) {
    lines.push("");
    lines.push("*Good to know:*");
    for (const e of extra) lines.push(`- ${e}`);
  }
  lines.push("");
  lines.push(`Check the full policy: ${siteUrl}`);
  return lines.join("\n");
}

export function whatsappUrl(text: string) {
  return "https://wa.me/?text=" + encodeURIComponent(text);
}
