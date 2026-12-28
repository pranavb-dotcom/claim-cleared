import type { Estimate, Issue, Limit, Line, PolicyFacts, Scenario } from "./types";

// The claim engine is deliberately plain code, not AI. The AI's job is to read the policy into
// PolicyFacts; the arithmetic of what gets paid is done here so it is exact, testable and the
// same every time.
//
// Proportionate deduction follows IRDAI's rules: it applies only to "associated medical
// expenses" (doctor, surgery, OT, nursing), never to pharmacy and consumables, implants,
// diagnostics or ICU charges, and not at all in hospitals that don't bill by room category.

const round = (n: number) => Math.round(n);

export function monthsBetween(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + "T00:00:00");
  const b = new Date(toISO + "T00:00:00");
  let m = (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth());
  if (b.getDate() < a.getDate()) m -= 1;
  return m;
}

export function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + "T00:00:00").getTime();
  const b = new Date(toISO + "T00:00:00").getTime();
  return Math.round((b - a) / 86400000);
}

const UNCLEAR_NOTE =
  "The policy doesn't state this clearly, so this estimate doesn't count it against you. Confirm with the insurer before admission.";

/** Daily amount a limit allows, or null if there is no cap. */
export function dailyCap(limit: Limit, sumInsured: number, categoryRent?: number): number | null {
  switch (limit.kind) {
    case "none":
      return null;
    case "percentOfSI":
      return round((sumInsured * limit.percent) / 100);
    case "fixed":
      return limit.amount;
    case "category":
      return categoryRent && categoryRent > 0 ? categoryRent : null;
  }
}

export function describeLimit(limit: Limit, sumInsured: number): string {
  const cap = dailyCap(limit, sumInsured);
  switch (limit.kind) {
    case "none":
      return "No limit";
    case "percentOfSI":
      return `${limit.percent}% of sum insured (${inr(cap!)} a day)`;
    case "fixed":
      return `${inr(limit.amount)} a day`;
    case "category":
      return limit.category;
  }
}

export function inr(n: number): string {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

function sameCondition(a: string, b: string) {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
  return norm(a) === norm(b) || norm(a).includes(norm(b)) || norm(b).includes(norm(a));
}

export function estimateClaim(p: PolicyFacts, s: Scenario): Estimate {
  const blockers: Issue[] = [];
  const cuts: Issue[] = [];
  const warnings: Issue[] = [];
  const SI = p.sumInsured.value;

  const daysCovered = daysBetween(s.policyStart, s.admission);
  const monthsCovered = Math.max(0, monthsBetween(s.policyStart, s.admission)) + (s.priorCoverMonths || 0);

  // ---------- 1. Rules that stop the claim entirely ----------
  if (daysCovered < 0) {
    blockers.push({
      title: "Admission is before the policy started",
      detail: "The policy only pays for treatment after its start date.",
    });
  }

  if (s.treatment.kind !== "accident" && daysCovered >= 0 && daysCovered < p.initialWaitingDays.value && (s.priorCoverMonths || 0) === 0) {
    blockers.push({
      title: `Inside the first ${p.initialWaitingDays.value} days`,
      detail: `Illnesses in the first ${p.initialWaitingDays.value} days of a new policy are not covered (accidents are). You are on day ${daysCovered}.`,
      cite: p.initialWaitingDays.cite,
    });
  }

  if (s.treatment.kind === "listed") {
    const cond = s.treatment.condition;
    const listed = p.specificWaiting.value.conditions.some((c) => sameCondition(c, cond));
    if (listed && monthsCovered < p.specificWaiting.value.months) {
      blockers.push({
        title: `${cond} has a ${p.specificWaiting.value.months}-month waiting period`,
        detail: `You have ${monthsCovered} months of continuous cover. ${cond} is covered after ${p.specificWaiting.value.months} months, so this claim would be rejected. Cover starts in about ${p.specificWaiting.value.months - monthsCovered} months.`,
        cite: p.specificWaiting.cite,
      });
    }
  }

  if (s.treatment.kind === "maternity") {
    const m = p.maternity.value;
    if (p.maternity.unclear) {
      warnings.push({ title: "Maternity cover isn't clear in this policy", detail: UNCLEAR_NOTE, cite: p.maternity.cite });
    } else if (!m.covered) {
      blockers.push({ title: "Maternity is not covered", detail: "This policy excludes pregnancy and childbirth.", cite: p.maternity.cite });
    } else if (m.waitingMonths && monthsCovered < m.waitingMonths) {
      blockers.push({
        title: `Maternity has a ${m.waitingMonths}-month waiting period`,
        detail: `You have ${monthsCovered} months of cover.`,
        cite: p.maternity.cite,
      });
    }
  }

  if (s.preExisting === "yes" && monthsCovered < p.pedWaitingMonths.value) {
    blockers.push({
      title: "Pre-existing disease is still in its waiting period",
      detail: `Conditions you had before buying the policy are covered after ${p.pedWaitingMonths.value} months of continuous cover. You have ${monthsCovered}.`,
      cite: p.pedWaitingMonths.cite,
    });
  } else if (s.preExisting === "unsure" && monthsCovered < p.pedWaitingMonths.value) {
    warnings.push({
      title: "Check whether this is a pre-existing condition",
      detail: `If the insurer decides this condition existed before you bought the policy, it can reject the claim until ${p.pedWaitingMonths.value} months of cover. Note that in reported consumer cases, insurers have had to prove non-disclosure, and claims for unrelated emergencies have been upheld.`,
      cite: p.pedWaitingMonths.cite,
    });
  }

  if (s.dayCare && !p.dayCareCovered.value) {
    if (p.dayCareCovered.unclear) {
      warnings.push({
        title: "Day care cover isn't clear in this policy",
        detail: "Most Indian policies cover day care procedures such as cataract surgery. " + UNCLEAR_NOTE,
        cite: p.dayCareCovered.cite,
      });
    } else {
      blockers.push({
        title: "Day care treatment is not covered",
        detail: "This policy needs at least 24 hours in hospital.",
        cite: p.dayCareCovered.cite,
      });
    }
  }

  // ---------- 2. Line by line, what the policy pays ----------
  const b = s.bill;
  const days = Math.max(s.dayCare ? 1 : s.days, 1);
  const roomBilled = s.roomRentPerDay * days;
  const icuBilled = s.icuRentPerDay * s.icuDays;
  const totalBill =
    roomBilled + icuBilled + b.doctorAndSurgery + b.otAndNursing + b.medicines + b.consumables + b.implants + b.diagnostics;

  const lines: Line[] = [];
  const roomCap = dailyCap(p.roomRent.value, SI, s.categoryRentPerDay);

  let ratio = 1;
  let roomPaid = roomBilled;
  if (roomCap !== null && s.roomRentPerDay > roomCap) {
    roomPaid = roomCap * days;
    const extra = roomBilled - roomPaid;
    cuts.push({
      title: "Room costs more than your limit",
      detail: `Your limit is ${inr(roomCap)} a day; the room costs ${inr(s.roomRentPerDay)}. You pay the difference.`,
      cite: p.roomRent.cite,
      amount: extra,
    });
    if (p.proportionateDeduction.value && s.hospitalDifferentialBilling) {
      ratio = roomCap / s.roomRentPerDay;
    }
  }
  lines.push({
    label: `Room (${days} day${days > 1 ? "s" : ""})`,
    billed: roomBilled,
    paid: roomPaid,
    note: roomPaid < roomBilled ? `Capped at ${inr(roomCap!)} a day` : undefined,
    cite: roomPaid < roomBilled ? p.roomRent.cite : undefined,
  });

  if (s.icuDays > 0) {
    const icuCap = dailyCap(p.icuLimit.value, SI);
    const icuPaid = icuCap !== null ? Math.min(s.icuRentPerDay, icuCap) * s.icuDays : icuBilled;
    if (icuPaid < icuBilled) {
      cuts.push({
        title: "ICU costs more than your ICU limit",
        detail: `ICU limit is ${inr(icuCap!)} a day.`,
        cite: p.icuLimit.cite,
        amount: icuBilled - icuPaid,
      });
    }
    lines.push({ label: `ICU (${s.icuDays} day${s.icuDays > 1 ? "s" : ""})`, billed: icuBilled, paid: icuPaid, note: icuPaid < icuBilled ? "Capped at ICU limit" : "Never cut proportionately", cite: icuPaid < icuBilled ? p.icuLimit.cite : undefined });
  }

  const ame = [
    { label: "Doctor and surgery fees", billed: b.doctorAndSurgery },
    { label: "OT, nursing and hospital services", billed: b.otAndNursing },
  ];
  let ameLost = 0;
  for (const item of ame) {
    const paid = round(item.billed * ratio);
    ameLost += item.billed - paid;
    lines.push({
      label: item.label,
      billed: item.billed,
      paid,
      note: ratio < 1 ? `Paid at ${(ratio * 100).toFixed(1)}% because of the room` : undefined,
      cite: ratio < 1 ? p.proportionateDeduction.cite : undefined,
    });
  }
  if (ameLost > 0) {
    cuts.push({
      title: "Proportionate deduction on other charges",
      detail: `Because the room is above your limit, doctor, surgery, OT and nursing charges are paid only at ${(ratio * 100).toFixed(1)}%. This is usually the biggest surprise on the final bill.`,
      cite: p.proportionateDeduction.cite,
      amount: ameLost,
    });
  } else if (roomCap !== null && s.roomRentPerDay > roomCap && p.proportionateDeduction.value && !s.hospitalDifferentialBilling) {
    warnings.push({
      title: "No proportionate deduction at this hospital",
      detail: "IRDAI rules say proportionate deduction cannot be applied if the hospital charges the same for treatment in every room category. Keep proof of this in case the insurer deducts anyway.",
    });
  }

  lines.push({ label: "Medicines", billed: b.medicines, paid: b.medicines, note: ratio < 1 ? "Never cut proportionately" : undefined });
  lines.push({ label: "Implants and devices", billed: b.implants, paid: b.implants });
  lines.push({ label: "Tests and diagnostics", billed: b.diagnostics, paid: b.diagnostics });

  const consPaid = p.consumablesCovered.value ? b.consumables : 0;
  lines.push({
    label: "Consumables (gloves, PPE, masks)",
    billed: b.consumables,
    paid: consPaid,
    note: consPaid < b.consumables ? "Not payable under this policy" : undefined,
    cite: consPaid < b.consumables ? p.consumablesCovered.cite : undefined,
  });
  if (consPaid < b.consumables) {
    cuts.push({
      title: "Consumables are not covered",
      detail: p.consumablesCovered.unclear
        ? "The policy doesn't say clearly whether gloves, masks and PPE kits are paid, so this estimate assumes they aren't. Check with the insurer."
        : "Gloves, masks, PPE kits and similar items are treated as non-medical and not paid.",
      cite: p.consumablesCovered.cite,
      amount: b.consumables - consPaid,
    });
  }

  const listed = lines.filter((l) => l.billed > 0 || l.label.startsWith("Room"));
  let payable = listed.reduce((sum, l) => sum + l.paid, 0);

  // ---------- 3. Caps, deductible and co-pay on the total ----------
  if (s.treatment.kind === "listed") {
    const cond = s.treatment.condition;
    const sub = p.subLimits.value.find((x) => sameCondition(x.treatment, cond));
    if (sub && payable > sub.amount) {
      cuts.push({
        title: `${sub.treatment} has a cap of ${inr(sub.amount)} ${sub.per}`,
        detail: `Whatever the bill, the policy pays at most ${inr(sub.amount)} ${sub.per} for this treatment.`,
        cite: p.subLimits.cite,
        amount: payable - sub.amount,
      });
      payable = sub.amount;
    }
  }

  if (p.deductible.value > 0) {
    const d = Math.min(p.deductible.value, payable);
    cuts.push({ title: "Deductible", detail: `You pay the first ${inr(p.deductible.value)} of each claim.`, cite: p.deductible.cite, amount: d });
    payable -= d;
  }

  const cp = p.copay.value;
  if (cp.percent > 0 && (cp.minAge === undefined || s.insuredAge >= cp.minAge)) {
    const c = round((payable * cp.percent) / 100);
    cuts.push({
      title: `${cp.percent}% co-payment`,
      detail: cp.minAge !== undefined ? `Applies because the patient is ${cp.minAge} or older.` : "You pay this share of every claim.",
      cite: p.copay.cite,
      amount: c,
    });
    payable -= c;
  }

  if (payable > SI) {
    cuts.push({ title: "Bill is above the sum insured", detail: `The policy pays at most ${inr(SI)} a year.`, cite: p.sumInsured.cite, amount: payable - SI });
    payable = SI;
  }

  // ---------- 4. Things to do before admission ----------
  const it = p.intimation.value;
  warnings.push({
    title: "Tell the insurer in time",
    detail: `For a planned admission, inform the insurer at least ${it.plannedHours} hours before. In an emergency, within ${it.emergencyHours} hours. Submit documents within ${it.docsDays} days of discharge.`,
    cite: p.intimation.cite,
  });

  if (blockers.length > 0) payable = 0;
  payable = Math.max(0, round(payable));

  const status: Estimate["status"] = blockers.length > 0 ? "not-covered" : payable >= totalBill - 1 ? "covered" : "partly";

  return {
    status,
    totalBill,
    payable,
    outOfPocket: totalBill - payable,
    lines: listed,
    blockers,
    cuts: cuts.sort((x, y) => (y.amount ?? 0) - (x.amount ?? 0)),
    warnings,
  };
}
