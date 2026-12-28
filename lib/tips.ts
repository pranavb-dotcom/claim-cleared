import type { Cite, PolicyFacts } from "./types";
import { dailyCap, describeLimit, inr } from "./engine";

// Do's and don'ts written from this policy's own rules. Every tip is plain code, not AI, so it
// only ever says what the extracted rules support, and links to the clause it comes from.

export interface Tip {
  title: string;
  detail: string;
  cite?: Cite;
}

export function tips(p: PolicyFacts): { dos: Tip[]; donts: Tip[] } {
  const dos: Tip[] = [];
  const donts: Tip[] = [];
  const SI = p.sumInsured.value;
  const roomCap = p.roomRent.unclear ? null : dailyCap(p.roomRent.value, SI);
  const it = p.intimation.value;

  // ---- Room rent
  if (p.roomRent.value.kind === "category" && !p.roomRent.unclear) {
    dos.push({
      title: `Ask for a room in your category: ${p.roomRent.value.category}`,
      detail: "At admission, tell the hospital your policy's room category and ask which rooms fit it, and what they cost.",
      cite: p.roomRent.cite,
    });
  } else if (roomCap !== null) {
    dos.push({
      title: `Ask for a room costing ${inr(roomCap)} a day or less`,
      detail: "At admission, tell the hospital your room rent limit and ask which room categories fit within it.",
      cite: p.roomRent.cite,
    });
  }
  if (roomCap !== null && p.proportionateDeduction.value && !p.proportionateDeduction.unclear) {
    donts.push({
      title: "Don't upgrade your room without doing the maths",
      detail: `A room above ${inr(roomCap)} a day doesn't just cost you the difference: doctor, surgery, OT and nursing charges are cut in the same ratio. For example, a room at ${inr(roomCap * 1.6)} a day means those charges are paid at only 62.5%.`,
      cite: p.proportionateDeduction.cite,
    });
  }

  // ---- Telling the insurer
  dos.push({
    title: `Tell the insurer ${it.plannedHours} hours before a planned admission`,
    detail: `In an emergency, inform them within ${it.emergencyHours} hours of admission. Save the insurer's helpline and your policy number in your phone and your family's phones now.`,
    cite: p.intimation.cite,
  });
  donts.push({
    title: `Don't miss the ${it.docsDays}-day deadline for documents`,
    detail: "For reimbursement, send the claim documents within this time after discharge. Late submission is an easy reason for a rejection.",
    cite: p.intimation.cite,
  });

  // ---- Pre-existing diseases
  dos.push({
    title: "Declare every illness and medicine, even minor ones",
    detail: `Conditions like BP, diabetes or thyroid are covered after ${p.pedWaitingMonths.value} months if declared. Not declaring them is the reason insurers give most often for rejecting claims. If you missed something, tell the insurer in writing now.`,
    cite: p.pedWaitingMonths.cite,
  });

  // ---- Waiting periods
  if (p.specificWaiting.value.conditions.length > 0) {
    dos.push({
      title: `Check the waiting period before planning surgery`,
      detail: `${p.specificWaiting.value.conditions.slice(0, 4).join(", ")}${p.specificWaiting.value.conditions.length > 4 ? " and others" : ""} are covered only after ${p.specificWaiting.value.months} months. Use "Your key dates" above to see when.`,
      cite: p.specificWaiting.cite,
    });
  }
  donts.push({
    title: "Don't let the policy lapse at renewal",
    detail: "A break in cover can restart your waiting periods. Renew on time, and if you switch insurers, port the policy instead of buying a new one so your waiting time carries over.",
  });

  // ---- Caps, consumables, co-pay
  if (p.subLimits.value.length > 0 && !p.subLimits.unclear) {
    const s = p.subLimits.value[0];
    dos.push({
      title: "Get a written cost estimate for capped treatments",
      detail: `${p.subLimits.value.map((x) => `${x.treatment}: up to ${inr(x.amount)} ${x.per}`).join("; ")}. Compare the hospital's estimate with the cap before you agree, since anything above ${inr(s.amount)} is yours to pay for ${s.treatment.toLowerCase()}.`,
      cite: p.subLimits.cite,
    });
  }
  if (!p.consumablesCovered.value) {
    dos.push({
      title: "Keep money aside for consumables",
      detail: "Gloves, masks, PPE kits and similar items aren't paid, usually a few thousand rupees per stay. At renewal, ask your insurer whether a consumables add-on is available.",
      cite: p.consumablesCovered.cite,
    });
  }
  if (p.copay.value.percent > 0) {
    const who = p.copay.value.minAge !== undefined ? `patients aged ${p.copay.value.minAge} or above` : "every claim";
    dos.push({
      title: `Plan for the ${p.copay.value.percent}% co-payment`,
      detail: `You pay ${p.copay.value.percent}% of each admissible claim for ${who}. On a ₹2 lakh bill that's ${inr(200000 * (p.copay.value.percent / 100))} from your pocket.`,
      cite: p.copay.cite,
    });
  }

  // ---- Before and after hospital
  if (p.preHospDays.value > 0 || p.postHospDays.value > 0) {
    dos.push({
      title: "Keep every bill from before and after the stay",
      detail: `Tests, consultations and medicines from ${p.preHospDays.value} days before admission to ${p.postHospDays.value} days after discharge can be claimed if they relate to the same illness. Keep prescriptions with the bills.`,
      cite: p.preHospDays.cite,
    });
  }

  // ---- At discharge and after
  donts.push({
    title: "Don't accept a cut you don't understand",
    detail: "If the insurer pays less than the bill, ask for an itemised list of every deduction and the clause behind it. Insurers have to give reasons in writing, and unexplained cuts are often overturned.",
  });
  donts.push({
    title: "Don't throw away any paperwork",
    detail: "Keep the discharge summary, itemised final bill, payment receipts, test reports and prescriptions until the claim is fully settled. Take photos as a backup.",
  });
  if (p.dayCareCovered.value && !p.dayCareCovered.unclear) {
    dos.push({
      title: "Ask whether a procedure can be done as day care",
      detail: "Your policy covers day care treatment (like cataract or chemotherapy) without a 24-hour stay. You don't need to stay overnight just to make the claim valid.",
      cite: p.dayCareCovered.cite,
    });
  }

  return { dos, donts };
}

function addMonths(iso: string, months: number) {
  const d = new Date(iso + "T00:00:00");
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() < day) d.setDate(0); // e.g. 31 Jan + 1 month -> end of Feb
  return d;
}

function addDays(iso: string, days: number) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d;
}

export interface KeyDate {
  label: string;
  date: Date;
  cite?: Cite;
}

/** When each waiting period ends, counting any months ported from an earlier insurer. */
export function keyDates(p: PolicyFacts, policyStart: string, priorCoverMonths = 0): KeyDate[] {
  const out: KeyDate[] = [];
  if (priorCoverMonths === 0) {
    out.push({ label: "Illnesses covered (accidents are covered from day one)", date: addDays(policyStart, p.initialWaitingDays.value), cite: p.initialWaitingDays.cite });
  }
  if (p.specificWaiting.value.months > 0) {
    out.push({
      label: `Listed treatments covered (${p.specificWaiting.value.conditions.slice(0, 3).join(", ").toLowerCase()}${p.specificWaiting.value.conditions.length > 3 ? "…" : ""})`,
      date: addMonths(policyStart, Math.max(0, p.specificWaiting.value.months - priorCoverMonths)),
      cite: p.specificWaiting.cite,
    });
  }
  if (p.pedWaitingMonths.value > 0) {
    out.push({
      label: "Declared pre-existing diseases covered",
      date: addMonths(policyStart, Math.max(0, p.pedWaitingMonths.value - priorCoverMonths)),
      cite: p.pedWaitingMonths.cite,
    });
  }
  if (p.maternity.value.covered && p.maternity.value.waitingMonths) {
    out.push({ label: "Maternity covered", date: addMonths(policyStart, p.maternity.value.waitingMonths), cite: p.maternity.cite });
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}

export { describeLimit };
