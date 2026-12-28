"use client";
import type { Fact, PolicyFacts } from "@/lib/types";
import { describeLimit, inr } from "@/lib/engine";
import CiteChip from "./CiteChip";

type Row = {
  name: string;
  value: React.ReactNode;
  why: string;
  bad?: boolean;
  good?: boolean;
  fact: Fact<unknown>;
  chips?: string[];
};

export function rows(p: PolicyFacts): Row[] {
  const SI = p.sumInsured.value;
  const roomCapped = p.roomRent.value.kind !== "none";
  const cp = p.copay.value;
  return [
    { name: "Sum insured", value: inr(SI) + " a year", why: "The most the policy pays in a policy year.", fact: p.sumInsured },
    {
      name: "Room rent limit",
      value: describeLimit(p.roomRent.value, SI),
      why: roomCapped ? "Take a room above this and you pay the difference, and often more (see below)." : "Any room category is fine.",
      bad: roomCapped,
      good: !roomCapped,
      fact: p.roomRent,
    },
    {
      name: "Proportionate deduction",
      value: p.proportionateDeduction.value ? "Yes" : "No",
      why: p.proportionateDeduction.value
        ? "With a costlier room, doctor, surgery, OT and nursing charges are cut in the same ratio. Medicines, implants, tests and ICU can't be cut this way."
        : "Only the extra room rent is your cost.",
      bad: p.proportionateDeduction.value,
      good: !p.proportionateDeduction.value,
      fact: p.proportionateDeduction,
    },
    { name: "ICU limit", value: describeLimit(p.icuLimit.value, SI), why: "Daily cap on intensive care charges.", fact: p.icuLimit },
    {
      name: "Co-payment",
      value: cp.percent === 0 ? "None" : `${cp.percent}%${cp.minAge !== undefined ? ` from age ${cp.minAge}` : " on every claim"}`,
      why: cp.percent === 0 ? "The insurer pays its full share." : "You pay this share of every admissible claim.",
      bad: cp.percent > 0,
      good: cp.percent === 0,
      fact: p.copay,
    },
    {
      name: "Deductible",
      value: p.deductible.value === 0 ? "None" : inr(p.deductible.value),
      why: p.deductible.value === 0 ? "No amount you pay first." : "You pay this much of each claim before the policy pays.",
      bad: p.deductible.value > 0,
      fact: p.deductible,
    },
    {
      name: "First-days waiting",
      value: `${p.initialWaitingDays.value} days`,
      why: "Illnesses right after you first buy the policy aren't covered. Accidents are.",
      fact: p.initialWaitingDays,
    },
    {
      name: "Pre-existing diseases",
      value: `Covered after ${p.pedWaitingMonths.value} months`,
      why: "Conditions you had before buying, if declared. Not declaring them is the most common reason insurers give for rejecting claims.",
      bad: p.pedWaitingMonths.value > 24,
      fact: p.pedWaitingMonths,
    },
    {
      name: "Treatments with a waiting period",
      value: `Covered after ${p.specificWaiting.value.months} months`,
      why: "These planned treatments are rejected until the waiting period ends.",
      fact: p.specificWaiting,
      chips: p.specificWaiting.value.conditions,
    },
    {
      name: "Caps on specific treatments",
      value: p.subLimits.value.length === 0 ? "None" : `${p.subLimits.value.length} cap${p.subLimits.value.length > 1 ? "s" : ""}`,
      why: "Whatever the bill, the policy pays at most this for these treatments.",
      bad: p.subLimits.value.length > 0,
      good: p.subLimits.value.length === 0,
      fact: p.subLimits,
      chips: p.subLimits.value.map((s) => `${s.treatment}: ${inr(s.amount)} ${s.per}`),
    },
    {
      name: "Consumables",
      value: p.consumablesCovered.value ? "Covered" : "Not covered",
      why: p.consumablesCovered.value ? "Gloves, PPE kits and similar items are paid." : "Gloves, masks, PPE kits and similar items are on you. Usually a few thousand rupees per stay.",
      bad: !p.consumablesCovered.value,
      good: p.consumablesCovered.value,
      fact: p.consumablesCovered,
    },
    {
      name: "Maternity",
      value: p.maternity.value.covered ? `Covered${p.maternity.value.waitingMonths ? ` after ${p.maternity.value.waitingMonths} months` : ""}` : "Not covered",
      why: "Pregnancy and childbirth.",
      fact: p.maternity,
    },
    {
      name: "Day care (under 24 hours)",
      value: p.dayCareCovered.value ? "Covered" : "Not covered",
      why: "Procedures like cataract or chemotherapy that don't need an overnight stay.",
      good: p.dayCareCovered.value,
      bad: !p.dayCareCovered.value,
      fact: p.dayCareCovered,
    },
    {
      name: "Before and after hospital",
      value: `${p.preHospDays.value} days before, ${p.postHospDays.value} days after`,
      why: "Tests, consultations and medicines around the stay, if related to it.",
      fact: p.preHospDays,
    },
    {
      name: "Tell the insurer",
      value: `${p.intimation.value.plannedHours}h before planned, ${p.intimation.value.emergencyHours}h after emergency`,
      why: `Submit claim documents within ${p.intimation.value.docsDays} days of discharge. Late notice is an easy reason to reject.`,
      fact: p.intimation,
    },
    {
      name: "Never covered",
      value: `${p.exclusions.value.length} exclusions`,
      why: "The policy never pays for these.",
      fact: p.exclusions,
      chips: p.exclusions.value,
    },
  ];
}

export function watchList(p: PolicyFacts) {
  const SI = p.sumInsured.value;
  const items: { title: string; text: string }[] = [];
  if (p.roomRent.value.kind !== "none") {
    items.push({
      title: `Stay within ${describeLimit(p.roomRent.value, SI).replace(/^.*\((.*)\)$/, "$1")} room rent`,
      text: p.proportionateDeduction.value
        ? "A costlier room cuts your doctor and surgery charges too. Ask the hospital for a room within your limit."
        : "You pay the difference on a costlier room.",
    });
  }
  if (p.specificWaiting.value.conditions.length)
    items.push({
      title: `${p.specificWaiting.value.conditions.length} treatments wait ${p.specificWaiting.value.months} months`,
      text: `Including ${p.specificWaiting.value.conditions.slice(0, 3).join(", ").toLowerCase()}. Check the dates before planning surgery.`,
    });
  if (p.copay.value.percent > 0)
    items.push({
      title: `${p.copay.value.percent}% co-pay${p.copay.value.minAge !== undefined ? ` for ${p.copay.value.minAge}+` : ""}`,
      text: "Every claim for this group is paid short by this share. Worth knowing before a parent's surgery.",
    });
  if (!p.consumablesCovered.value) items.push({ title: "Consumables aren't paid", text: "Budget a few thousand rupees per admission for gloves, kits and masks." });
  if (p.subLimits.value.length) items.push({ title: "Some treatments are capped", text: p.subLimits.value.map((s) => `${s.treatment} ${inr(s.amount)}`).join(", ") + "." });
  return items.slice(0, 3);
}

export default function PolicyView({ policy }: { policy: PolicyFacts }) {
  const w = watchList(policy);
  return (
    <div>
      {w.length > 0 && (
        <>
          <div className="legend" style={{ marginBottom: 10 }}>Most likely to cost you money</div>
          <div className="watch">
            {w.map((x) => (
              <div className="w" key={x.title}>
                <b>{x.title}</b>
                <span>{x.text}</span>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="card rules">
        {rows(policy).map((r) => (
          <div className="rule" key={r.name}>
            <div className="name">{r.name}</div>
            <div>
              <div className="val">
                {r.value}
                {r.fact.unclear ? <span className="tag unclear">Not clear in policy</span> : r.bad ? <span className="tag bad">Watch</span> : r.good ? <span className="tag good">Good</span> : null}
              </div>
              <div className="why">{r.why}</div>
              {r.chips && r.chips.length > 0 && (
                <div className="chips">
                  {r.chips.map((c) => (
                    <span className="chip" key={c}>
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <CiteChip cite={r.fact.cite} />
          </div>
        ))}
      </div>
      <p className="fine">Tap a section number to see the exact wording. Always check the clause before relying on it.</p>
    </div>
  );
}
