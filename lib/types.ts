// Shared types for Claim Cleared

/** Where a rule comes from in the policy document, so every answer can be checked. */
export interface Cite {
  section: string; // e.g. "4.2"
  page?: number;
  quote: string; // short verbatim extract from the policy
}

export interface Fact<T> {
  value: T;
  cite?: Cite;
  /** Set when the policy does not say clearly; the UI flags these. */
  unclear?: boolean;
}

export type Limit =
  | { kind: "none" }
  | { kind: "percentOfSI"; percent: number }
  | { kind: "fixed"; amount: number }
  | { kind: "category"; category: string };

export interface SubLimit {
  treatment: string;
  amount: number;
  per: string; // "per eye", "per knee", "per policy year"
}

/** A person covered by the policy, as listed in its schedule. */
export interface Member {
  name: string;
  relation?: string;
  age?: number;
}

/** Details from the policy schedule or card. Policy wordings often have none of these. */
export interface Schedule {
  policyNumber?: string;
  policyStart?: string; // yyyy-mm-dd, start of continuous cover with this insurer
  members?: Member[];
  helpline?: string;
  claimsEmail?: string;
}

/** A file sent to the AI: a PDF or a photo, base64-encoded. */
export interface DocPart {
  mimeType: string;
  data: string;
}

export interface PolicyFacts {
  meta: {
    policyName: string;
    insurer: string;
    isDemo: boolean;
  };
  schedule?: Schedule;
  sumInsured: Fact<number>;
  roomRent: Fact<Limit>;
  icuLimit: Fact<Limit>;
  /** Whether the policy cuts other charges when you take a room above your limit. */
  proportionateDeduction: Fact<boolean>;
  copay: Fact<{ percent: number; minAge?: number }>; // minAge undefined = applies to everyone
  deductible: Fact<number>;
  initialWaitingDays: Fact<number>;
  pedWaitingMonths: Fact<number>;
  specificWaiting: Fact<{ months: number; conditions: string[] }>;
  maternity: Fact<{ covered: boolean; waitingMonths?: number }>;
  subLimits: Fact<SubLimit[]>;
  consumablesCovered: Fact<boolean>;
  preHospDays: Fact<number>;
  postHospDays: Fact<number>;
  dayCareCovered: Fact<boolean>;
  intimation: Fact<{ plannedHours: number; emergencyHours: number; docsDays: number }>;
  exclusions: Fact<string[]>;
}

export type Treatment =
  | { kind: "illness" }
  | { kind: "accident" }
  | { kind: "maternity" }
  | { kind: "listed"; condition: string } // a condition on the specific-waiting list
  | { kind: "other-planned" };

export interface Bill {
  doctorAndSurgery: number; // surgeon, doctor visits, anaesthetist
  otAndNursing: number; // operation theatre, nursing, other hospital services
  medicines: number;
  consumables: number; // gloves, PPE kits, masks and other non-medical items
  implants: number;
  diagnostics: number;
}

export interface Scenario {
  treatment: Treatment;
  preExisting: "no" | "yes" | "unsure";
  policyStart: string; // yyyy-mm-dd, first day of cover with this insurer
  admission: string; // yyyy-mm-dd
  priorCoverMonths: number; // continuous cover ported from an earlier insurer
  insuredAge: number;
  days: number;
  dayCare: boolean;
  roomRentPerDay: number;
  /** Only used when the policy's limit is a room category: the hospital's rent for that category. */
  categoryRentPerDay?: number;
  icuDays: number;
  icuRentPerDay: number;
  bill: Bill;
  hospitalDifferentialBilling: boolean;
}

export interface Line {
  label: string;
  billed: number;
  paid: number;
  note?: string;
  cite?: Cite;
}

export interface Issue {
  title: string;
  detail: string;
  cite?: Cite;
  amount?: number; // money lost to this rule
}

export interface Estimate {
  status: "covered" | "partly" | "not-covered";
  totalBill: number;
  payable: number;
  outOfPocket: number;
  lines: Line[];
  blockers: Issue[]; // rules that stop the claim entirely
  cuts: Issue[]; // rules that reduce the payout
  warnings: Issue[]; // things to check before admission
}

/** What the AI reads from a photo or PDF of a hospital estimate. */
export interface BillReading {
  days: number;
  dayCare: boolean;
  roomRentPerDay: number;
  icuDays: number;
  icuRentPerDay: number;
  doctorAndSurgery: number;
  otAndNursing: number;
  medicines: number;
  consumables: number;
  implants: number;
  diagnostics: number;
  hospitalName: string;
  treatment: string;
}
