import type { PolicyFacts } from "./types";

// A FICTIONAL policy used for the demo. Its wording follows the structure common to Indian
// retail health policies, but the insurer and product do not exist. The same text is printed
// into public/sample-policy.pdf by scripts/make_sample_pdf.py, and the page numbers below
// match that PDF.

export const SAMPLE_POLICY: PolicyFacts = {
  meta: {
    policyName: "Arogya Shield Basic (sample)",
    insurer: "Sample General Insurance Co. (fictional)",
    isDemo: true,
  },
  schedule: {
    policyNumber: "ASB-2024-000123",
    policyStart: "2024-04-01",
    members: [
      { name: "Self", relation: "Self", age: 34 },
      { name: "Spouse", relation: "Spouse", age: 32 },
      { name: "Father", relation: "Father", age: 63 },
    ],
    helpline: "1800 000 0000",
  },
  sumInsured: {
    value: 500000,
    cite: { section: "Schedule", page: 1, quote: "Sum Insured (per policy year, floater): Rs 5,00,000" },
  },
  roomRent: {
    value: { kind: "percentOfSI", percent: 1 },
    cite: {
      section: "3.1(a)",
      page: 2,
      quote: "Room, boarding and nursing expenses up to 1% of the Sum Insured per day",
    },
  },
  icuLimit: {
    value: { kind: "percentOfSI", percent: 2 },
    cite: { section: "3.1(b)", page: 2, quote: "Intensive Care Unit expenses up to 2% of the Sum Insured per day" },
  },
  proportionateDeduction: {
    value: true,
    cite: {
      section: "3.2",
      page: 2,
      quote:
        "If the Insured Person occupies a room with a rent higher than the eligible limit, Associated Medical Expenses shall be paid in the same proportion as the eligible room rent bears to the actual room rent",
    },
  },
  copay: {
    value: { percent: 10, minAge: 60 },
    cite: {
      section: "3.6",
      page: 3,
      quote: "A co-payment of 10% applies to every admissible claim for an Insured Person aged 60 years or above",
    },
  },
  deductible: { value: 0, cite: { section: "Schedule", page: 1, quote: "Deductible: Nil" } },
  initialWaitingDays: {
    value: 30,
    cite: {
      section: "4.1",
      page: 3,
      quote: "Expenses for any illness contracted within 30 days from the first policy commencement date are excluded, except claims arising from an Accident",
    },
  },
  pedWaitingMonths: {
    value: 36,
    cite: {
      section: "4.2",
      page: 3,
      quote: "Expenses related to Pre-Existing Diseases are excluded until the expiry of 36 months of continuous coverage",
    },
  },
  specificWaiting: {
    value: {
      months: 24,
      conditions: [
        "Cataract",
        "Knee or hip replacement",
        "Hernia",
        "Kidney or gall bladder stones",
        "Piles or fistula",
        "Sinus surgery",
        "Hysterectomy (non-cancer)",
        "Varicose veins",
      ],
    },
    cite: {
      section: "4.3",
      page: 3,
      quote: "The following treatments are covered only after 24 months of continuous coverage",
    },
  },
  maternity: {
    value: { covered: false },
    cite: { section: "5.8", page: 4, quote: "Expenses for childbirth, including caesarean section, and pregnancy are excluded" },
  },
  subLimits: {
    value: [
      { treatment: "Cataract", amount: 40000, per: "per eye" },
      { treatment: "Knee or hip replacement", amount: 150000, per: "per joint" },
    ],
    cite: { section: "3.5", page: 2, quote: "Cataract: up to Rs 40,000 per eye. Knee or hip replacement: up to Rs 1,50,000 per joint" },
  },
  consumablesCovered: {
    value: false,
    cite: {
      section: "5.12",
      page: 4,
      quote: "Items listed in Annexure II (non-medical items such as gloves, masks, PPE kits) are not payable",
    },
  },
  preHospDays: {
    value: 30,
    cite: { section: "3.3", page: 2, quote: "Medical expenses incurred up to 30 days before the date of admission" },
  },
  postHospDays: {
    value: 60,
    cite: { section: "3.4", page: 2, quote: "Medical expenses incurred up to 60 days after the date of discharge" },
  },
  dayCareCovered: {
    value: true,
    cite: { section: "3.7", page: 3, quote: "Day Care Treatment listed in Annexure I is covered even if hospitalisation is less than 24 hours" },
  },
  intimation: {
    value: { plannedHours: 48, emergencyHours: 24, docsDays: 30 },
    cite: {
      section: "6.1",
      page: 5,
      quote:
        "Planned hospitalisation must be notified at least 48 hours before admission and emergency hospitalisation within 24 hours of admission. Claim documents must be submitted within 30 days of discharge",
    },
  },
  exclusions: {
    value: [
      "Outpatient (OPD) treatment",
      "Cosmetic or plastic surgery, unless after an accident",
      "Dental treatment, unless after an accident",
      "Obesity treatment, except as allowed in clause 5.4",
      "Spectacles, contact lenses and hearing aids",
      "Self-inflicted injury and treatment for alcohol or drug abuse",
      "Pregnancy and childbirth",
      "Non-medical items in Annexure II",
    ],
    cite: { section: "5", page: 4, quote: "The Company shall not be liable to make any payment under this Policy for the following" },
  },
};

/** Canned answers so the demo's Ask tab works without an API key. */
export const DEMO_ANSWERS: { q: string; a: string; cites: string[] }[] = [
  {
    q: "Is my mother's cataract surgery covered? She was added to the policy last year.",
    a: "Not yet. Cataract is on the list of treatments covered only after 24 months of continuous cover. If she joined about a year ago, the claim would be rejected. Once the 24 months are complete, it is covered up to Rs 40,000 per eye, and because she is likely 60 or older a 10% co-payment applies.",
    cites: ["4.3", "3.5", "3.6"],
  },
  {
    q: "What happens if I take a private room that costs Rs 8,000 a day?",
    a: "Your room limit is 1% of the sum insured, which is Rs 5,000 a day. You would pay the extra Rs 3,000 a day yourself. It goes further: because of the proportionate deduction clause, doctor, surgery, OT and nursing charges are also paid only at 5,000/8,000 (62.5%). Medicines, implants, diagnostics and ICU charges are not cut this way.",
    cites: ["3.1(a)", "3.2"],
  },
  {
    q: "I have had diabetes for five years. When will it be covered?",
    a: "If you declared diabetes when buying the policy, treatment related to it is covered after 36 months of continuous cover. If you did not declare it, the insurer may reject related claims or cancel the policy, so it is worth correcting the declaration with the insurer now.",
    cites: ["4.2"],
  },
  {
    q: "Are gloves, masks and PPE kits paid?",
    a: "No. The policy treats them as non-medical items (Annexure II) and does not pay for them. On a typical surgery bill these can add up to a few thousand rupees that you will pay yourself.",
    cites: ["5.12"],
  },
];
