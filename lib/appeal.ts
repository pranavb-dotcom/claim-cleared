// Rejection helper: explains a rejection reason in plain words and drafts the escalation letters.
// Letters are filled from templates (no AI) so they never invent facts. The escalation rules
// (30 days at the insurer, 1 year and ₹50 lakh for the Ombudsman) are from the Insurance
// Ombudsman Rules, 2017 as amended, and the Council for Insurance Ombudsmen's procedure page.

export type ReasonKey =
  | "ped"
  | "waiting"
  | "roomrent"
  | "sublimit"
  | "deductions"
  | "under24"
  | "exclusion"
  | "documents";

export interface ReasonGuide {
  key: ReasonKey;
  label: string;
  meaning: string;
  check: string[];
  askFor: string[];
  /** From research/claim_disputes_coded.csv */
  record?: string;
}

export const REASONS: ReasonGuide[] = [
  {
    key: "ped",
    label: "Pre-existing disease not disclosed",
    meaning:
      "The insurer says you had this condition (or a related one) before buying the policy and did not declare it.",
    check: [
      "Did you actually have, or get treated for, this condition before the policy started?",
      "Is the condition the insurer names connected to the treatment you claimed for? An unrelated condition is a weak ground.",
      "Did the insurer do a medical check-up before issuing the policy?",
      "Has the policy been running for more than 5 years? Insurers generally cannot contest a policy for non-disclosure after that (except for proven fraud).",
    ],
    askFor: [
      "The specific evidence the insurer relied on (records, dates, doctor's notes)",
      "A copy of your proposal form as filed",
    ],
    record:
      "All 9 reported cases of this kind in our sample went to the policyholder, usually because the insurer could not prove the condition existed or that it was linked to the claim.",
  },
  {
    key: "waiting",
    label: "Waiting period not over",
    meaning: "The treatment is covered only after you have held the policy for a set time (often 24–48 months).",
    check: [
      "Count months from your first policy with any insurer, if you ported without a break. Ported cover counts.",
      "Is this treatment actually on the policy's waiting-period list, or is it a new, acute illness?",
      "Did you pay for a reduced waiting period add-on?",
    ],
    askFor: ["The clause and the start date the insurer used to count the waiting period"],
    record:
      "Split 2–2 in our sample. Policyholders won where the waiting period had already ended or the illness was sudden and new; insurers won where the treatment was clearly on the list and the time had not passed.",
  },
  {
    key: "roomrent",
    label: "Room rent above limit / proportionate deduction",
    meaning:
      "You stayed in a room costing more than your limit, so the insurer cut the room charge and reduced other charges in the same ratio.",
    check: [
      "Were medicines, consumables, implants, diagnostics or ICU charges cut? IRDAI rules do not allow proportionate cuts on these.",
      "Does the hospital charge the same for treatment regardless of room? If so, no proportionate deduction is allowed.",
      "Was a room in your eligible category actually available when you were admitted?",
    ],
    askFor: ["An itemised deduction sheet showing the ratio used and which items it was applied to"],
    record:
      "2 of 3 reported cases went to the insurer, because the limit was in the policy. Disputes win when the insurer applies the cut to items the rules exclude.",
  },
  {
    key: "sublimit",
    label: "Sub-limit / cap on treatment",
    meaning: "The policy caps what it pays for specific treatments (for example cataract or joint replacement).",
    check: [
      "Was the cap in your policy wording when you bought or last renewed it?",
      "Were you told about a cap that was added at renewal?",
    ],
    askFor: ["The clause showing the cap, and when it was introduced"],
    record: "In the reported case, the policyholder won because the cap was introduced without informing them.",
  },
  {
    key: "deductions",
    label: "Unexplained deductions",
    meaning: "The claim was approved but paid short, without a clear item-by-item reason.",
    check: ["Which items were cut, and under which clause?", "Are any of the cut items actually covered?"],
    askFor: ["A reasoned, itemised deduction sheet for every rupee held back, with the clause for each"],
    record: "Both reported cases went to the policyholder: the insurer could not explain the cuts.",
  },
  {
    key: "under24",
    label: "Less than 24 hours in hospital",
    meaning: "The insurer says the policy needs 24 hours of admission and you were discharged sooner.",
    check: [
      "Is the procedure on the policy's day care list?",
      "Was the shorter stay because of modern treatment methods? Consumer commissions have read the 24-hour clause with this in mind.",
    ],
    askFor: ["The day care list attached to your policy"],
    record: "The reported case went to the policyholder.",
  },
  {
    key: "exclusion",
    label: "Treatment excluded",
    meaning: "The insurer says the treatment is on the policy's list of things it never pays for.",
    check: [
      "Is the exclusion worded exactly as the insurer claims?",
      "Does an exception apply (for example, cosmetic or dental treatment after an accident)?",
    ],
    askFor: ["The exact exclusion clause"],
  },
  {
    key: "documents",
    label: "Missing documents",
    meaning: "The insurer says it did not get all the documents it needed.",
    check: ["Which documents exactly? Did you receive a written request for them?", "Can you send them now, with proof of delivery?"],
    askFor: ["A written list of the missing documents"],
  },
];

export interface AppealInput {
  name: string;
  policyNumber: string;
  claimNumber: string;
  insurer: string;
  patient: string;
  admission: string;
  amountClaimed: number;
  amountPaid: number;
  reason: ReasonKey;
  facts: string; // the policyholder's own account
}

const today = () =>
  new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

const rs = (n: number) => (n > 0 ? "Rs " + Math.round(n).toLocaleString("en-IN") : "Rs [amount]");

export function draftLetters(a: AppealInput) {
  const r = REASONS.find((x) => x.key === a.reason)!;
  const disputed = Math.max(0, a.amountClaimed - a.amountPaid);
  const outcome = a.amountPaid > 0 ? `paid ${rs(a.amountPaid)} against ${rs(a.amountClaimed)} claimed` : `rejected in full (${rs(a.amountClaimed)} claimed)`;
  const disputedText = a.amountClaimed > 0 ? rs(disputed) : "Rs [amount]";
  const asks = r.askFor.map((x, i) => `${i + 1}. ${x}`).join("\n");

  const insurer = `To: The Grievance Redressal Officer
${a.insurer || "[Insurer name]"}

Date: ${today()}

Subject: Grievance against claim decision, Claim No. ${a.claimNumber || "[claim number]"}, Policy No. ${a.policyNumber || "[policy number]"}

Dear Sir/Madam,

I am writing about the claim for ${a.patient || "[patient name]"}, admitted on ${a.admission || "[date]"}. The claim was ${outcome}. The reason given was: "${r.label}".

${a.facts || "[Explain in your own words why the decision is wrong: what happened, what the policy says, and any documents that support you.]"}

I request that you review the decision and settle the disputed amount of ${disputedText}. If the decision stands, please provide in writing:
${asks}

Please acknowledge this grievance and send your reply within the time limits set by IRDAI.

Yours sincerely,
${a.name || "[Your name]"}
[Phone] | [Email]

Attached: policy schedule, claim form, discharge summary, final bill, the insurer's decision letter.`;

  const bimaBharosa = `IRDAI Bima Bharosa complaint (paste into the form at bimabharosa.irdai.gov.in)

Complaint type: Health insurance, claim related
Insurer: ${a.insurer || "[Insurer name]"}
Policy No.: ${a.policyNumber || "[policy number]"}   Claim No.: ${a.claimNumber || "[claim number]"}

Summary:
My claim for ${a.patient || "[patient]"} (admitted ${a.admission || "[date]"}) was ${outcome} on the ground of "${r.label}". I filed a grievance with the insurer on [date] and [have not received a reply / am not satisfied with the reply dated (date)].

${a.facts || "[Your account of why the decision is wrong.]"}

Relief sought: settlement of ${disputedText} with interest as per IRDAI regulations.`;

  const ombudsman = `To: The Insurance Ombudsman
[Office for your area, see cioins.co.in]

Date: ${today()}

Subject: Complaint under Rule 13(1)(b) of the Insurance Ombudsman Rules, 2017: ${a.amountPaid > 0 ? "partial" : "total"} repudiation of health claim

1. Complainant: ${a.name || "[Your name]"}, [address, phone, email]
2. Insurer: ${a.insurer || "[Insurer name]"}
3. Policy No.: ${a.policyNumber || "[policy number]"}; Claim No.: ${a.claimNumber || "[claim number]"}
4. Patient and admission date: ${a.patient || "[patient]"}, ${a.admission || "[date]"}
5. Insurer's decision: ${outcome}; reason given: "${r.label}"
6. Grievance filed with insurer on: [date]; insurer's reply: [date, or "no reply within 30 days"]

Facts of the case:
${a.facts || "[Your account.]"}

Relief sought: ${disputedText} with interest.

Declarations: the subject matter is not pending before any court, consumer commission or arbitrator, and this complaint is filed within one year of the insurer's final reply.

Signature: ________________

Attached: copies of the policy, claim documents, the insurer's decision, your grievance to the insurer and its reply.`;

  return { insurer, bimaBharosa, ombudsman };
}

export const ESCALATION = [
  {
    step: "1. Insurer's grievance officer",
    when: "Start here. Send the letter by email and keep proof.",
    detail: "IRDAI expects insurers to resolve grievances within 14 days.",
  },
  {
    step: "2. IRDAI Bima Bharosa portal",
    when: "If there is no reply or you disagree with it.",
    detail: "Register at bimabharosa.irdai.gov.in to track the complaint with the regulator.",
  },
  {
    step: "3. Insurance Ombudsman (free)",
    when: "After the insurer rejects your grievance or 30 days pass without a reply. File within 1 year. Claims up to ₹50 lakh.",
    detail: "The award is binding on the insurer. No lawyer is needed. File at cioins.co.in.",
  },
];
