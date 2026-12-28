// What the AI must return, the instructions it gets, and lenient clean-up of its answers.
// Shared by both providers (lib/gemini.ts and lib/claude.ts).
import { z } from "zod";
import type { BillReading, Member, PolicyFacts, Schedule } from "./types";

// ---------- Policy ----------

const cite = z.object({ section: z.string(), page: z.number().int().optional(), quote: z.string() }).optional();
const fact = <T extends z.ZodTypeAny>(v: T) => z.object({ value: v, cite, unclear: z.boolean().optional() });

const limit = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("percentOfSI"), percent: z.number() }),
  z.object({ kind: z.literal("fixed"), amount: z.number() }),
  z.object({ kind: z.literal("category"), category: z.string() }),
]);

const schedule = z
  .object({
    policyNumber: z.string().optional(),
    policyStart: z.string().optional().describe("YYYY-MM-DD"),
    members: z
      .array(z.object({ name: z.string(), relation: z.string().optional(), age: z.number().optional() }))
      .optional(),
    helpline: z.string().optional(),
    claimsEmail: z.string().optional(),
  })
  .optional();

export const PolicyFactsSchema = z.object({
  meta: z.object({ policyName: z.string(), insurer: z.string(), isDemo: z.boolean().default(false) }),
  schedule,
  sumInsured: fact(z.number()),
  roomRent: fact(limit),
  icuLimit: fact(limit),
  proportionateDeduction: fact(z.boolean()),
  copay: fact(z.object({ percent: z.number(), minAge: z.number().optional() })),
  deductible: fact(z.number()),
  initialWaitingDays: fact(z.number()),
  pedWaitingMonths: fact(z.number()),
  specificWaiting: fact(z.object({ months: z.number(), conditions: z.array(z.string()) })),
  maternity: fact(z.object({ covered: z.boolean(), waitingMonths: z.number().optional() })),
  subLimits: fact(z.array(z.object({ treatment: z.string(), amount: z.number(), per: z.string() }))),
  consumablesCovered: fact(z.boolean()),
  preHospDays: fact(z.number()),
  postHospDays: fact(z.number()),
  dayCareCovered: fact(z.boolean()),
  intimation: fact(z.object({ plannedHours: z.number(), emergencyHours: z.number(), docsDays: z.number() })),
  exclusions: fact(z.array(z.string())),
});

export const policyJsonSchema = z.toJSONSchema(PolicyFactsSchema, { target: "draft-7" }) as Record<string, unknown>;

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/** Turns the date formats found on Indian policies into yyyy-mm-dd, or undefined if unsure. */
export function normalizeDate(v: unknown): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  let y: number, m: number, d: number;
  let r = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (r) [y, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [d, m, y] = [Number(r[1]), Number(r[2]), Number(r[3])]; // Indian order: day first
  else if ((r = t.match(/^(\d{1,2})[\s-]+([A-Za-z]{3})[A-Za-z]*[\s,-]+(\d{4})$/))) [d, m, y] = [Number(r[1]), MONTHS[r[2].toLowerCase()] ?? 0, Number(r[3])];
  else return undefined;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 1990 || y > 2100 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const text = (v: unknown, max = 120) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

/** Keeps only the schedule details that are clearly valid, so a messy schedule never sinks the whole reading. */
export function cleanSchedule(raw: unknown): Schedule | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const members: Member[] = Array.isArray(r.members)
    ? r.members
        .map((m) => {
          if (!m || typeof m !== "object") return null;
          const o = m as Record<string, unknown>;
          const name = text(o.name, 60);
          if (!name) return null;
          const ageNum = typeof o.age === "string" ? Number(o.age.replace(/[^0-9.]/g, "")) : o.age;
          const age = typeof ageNum === "number" && Number.isFinite(ageNum) && ageNum >= 0 && ageNum < 120 ? Math.floor(ageNum) : undefined;
          return { name, relation: text(o.relation, 40), age };
        })
        .filter((m): m is NonNullable<typeof m> => m !== null)
        .slice(0, 12)
    : [];
  const out: Schedule = {
    policyNumber: text(r.policyNumber, 60),
    policyStart: normalizeDate(r.policyStart),
    members: members.length ? members : undefined,
    helpline: text(r.helpline, 40),
    claimsEmail: text(r.claimsEmail, 80),
  };
  const any = Object.values(out).some((v) => v !== undefined);
  return any ? out : undefined;
}

/** Validates the model's answer. The schedule is cleaned separately and never causes a failure. */
export function parsePolicy(raw: unknown): PolicyFacts {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const { schedule: rawSchedule, ...rest } = obj;
  const parsed = PolicyFactsSchema.omit({ schedule: true }).parse(rest);
  const sched = cleanSchedule(rawSchedule);
  return { ...parsed, ...(sched ? { schedule: sched } : {}), meta: { ...parsed.meta, isDemo: false } } as PolicyFacts;
}

export const EXTRACT_SYSTEM = `You read Indian health insurance policy documents and record the rules that decide how much a claim pays.
The input is a PDF of the policy, or photos of its pages, schedule or policy card.

Rules:
- Use only what the documents say. Never fill a value from general knowledge of other policies.
- For every rule field, add a cite with the section number, the page number, and a short verbatim quote (under 30 words) that supports the value. For photos, use the page number printed on the page if there is one.
- If the documents do not state a rule, use the safest neutral value (no limit = {"kind":"none"}, 0 for percentages, false for "covered") and set "unclear": true. Mark "unclear" only when you have looked for the rule and the documents really do not state it.
- Sum insured and amounts are in rupees as plain numbers (5,00,000 -> 500000).
- roomRent: "percentOfSI" when stated as % of sum insured per day; "fixed" for a rupee amount per day; "category" for a room type such as "single private AC room"; "none" if there is no cap.
- copay.minAge: set only if the co-pay applies from a certain age; omit it if it applies to everyone.
- specificWaiting.conditions: short plain names, e.g. "Cataract", "Hernia".
- exclusions: plain-English summaries, at most 12.
- dayCareCovered: true if the policy covers day care treatment or procedures (often with a list in an annexure), even if it is described in the coverage section rather than under its own heading.
- schedule: fill only from a policy schedule, certificate or card, exactly as printed. policyStart is the date continuous cover began (inception of the first policy), as YYYY-MM-DD; if only this year's period is shown, use its start. members: each insured person's name or relation and age. helpline: the insurer's or TPA's claims or toll-free number. Leave out anything not printed; a policy wording alone usually has no schedule, so leave schedule out entirely.
- meta.isDemo: false.`;

export const ASK_SYSTEM = `You help a policyholder in India understand their own health insurance policy, which is attached (a PDF or photos of it).

- Answer from the attached policy. Quote the section number for every rule you rely on, like (Section 4.2).
- You are also given the rules already extracted from this policy, which the app's bill estimator uses. Use them so your answer agrees with the estimator. If the policy text clearly says something different from an extracted rule, say so and quote the clause.
- If a treatment or situation is not mentioned by name, do not stop at "the policy doesn't mention it". Explain what that means: in Indian indemnity health policies, treatment that is not excluded and not given its own waiting period or cap is covered as normal hospitalisation, subject to the general rules (sum insured, room rent limit, co-payment, waiting periods, exclusions). Check the exclusions, waiting-period lists, sub-limits and day care list, then say which general rules would apply. For same-day procedures like cataract, check whether day care treatment is covered.
- When a rule is marked "unclear", say the policy doesn't state it clearly and suggest confirming with the insurer.
- Write in plain, short sentences a non-expert understands. Use rupees.
- If the answer depends on facts you don't have (dates, age, whether a condition existed before), say what it depends on.
- Do not give medical or legal advice, and do not tell the user what to buy. You explain what this policy says.
- Reply in the language the user writes in (English, Hindi or Hinglish).`;

export function factsText(facts?: PolicyFacts) {
  if (!facts) return "";
  const { meta: _meta, schedule: _schedule, ...rules } = facts;
  void _meta;
  void _schedule;
  return "Rules already extracted from this policy (JSON):\n" + JSON.stringify(rules);
}

// ---------- Hospital estimate or bill ----------

export const BillSchema = z.object({
  hospitalName: z.string().describe("As printed, or empty"),
  treatment: z.string().describe("The procedure or reason for admission, as printed, or empty"),
  days: z.number().describe("Days in a normal room, not counting ICU days"),
  dayCare: z.boolean().describe("True if the patient goes home the same day"),
  roomRentPerDay: z.number().describe("Room charge per day for a normal room"),
  icuDays: z.number(),
  icuRentPerDay: z.number(),
  doctorAndSurgery: z.number().describe("Surgeon, anaesthetist, consultant and doctor visit fees"),
  otAndNursing: z.number().describe("Operation theatre, nursing, procedure and other hospital service charges"),
  medicines: z.number().describe("Pharmacy and drugs"),
  consumables: z.number().describe("Gloves, masks, PPE kits and other non-medical items"),
  implants: z.number().describe("Implants, stents, lenses and medical devices"),
  diagnostics: z.number().describe("Lab tests, scans and X-rays"),
});

export const billJsonSchema = z.toJSONSchema(BillSchema, { target: "draft-7" }) as Record<string, unknown>;

const num = (v: unknown) => {
  const n = typeof v === "string" ? Number(v.replace(/[^0-9.]/g, "")) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.round(n) : 0;
};

/** Cleans the model's reading of a bill: amounts become whole non-negative rupees, missing ones 0. */
export function parseBill(raw: unknown): BillReading {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const out: BillReading = {
    hospitalName: text(r.hospitalName, 80) ?? "",
    treatment: text(r.treatment, 120) ?? "",
    days: num(r.days),
    dayCare: r.dayCare === true || r.dayCare === "true",
    roomRentPerDay: num(r.roomRentPerDay),
    icuDays: num(r.icuDays),
    icuRentPerDay: num(r.icuRentPerDay),
    doctorAndSurgery: num(r.doctorAndSurgery),
    otAndNursing: num(r.otAndNursing),
    medicines: num(r.medicines),
    consumables: num(r.consumables),
    implants: num(r.implants),
    diagnostics: num(r.diagnostics),
  };
  const total =
    out.roomRentPerDay + out.icuRentPerDay + out.doctorAndSurgery + out.otAndNursing + out.medicines + out.consumables + out.implants + out.diagnostics;
  if (total === 0) throw new Error("No amounts found. Make sure the photo shows the hospital's cost estimate or bill.");
  return out;
}

export const BILL_SYSTEM = `You read an Indian hospital's cost estimate or bill (a photo or PDF) and sort its amounts into fixed categories.

- Use only amounts printed on the document. Never guess an amount.
- Put each line into the closest category. If a line covers several things (a package price), put it under otAndNursing and say nothing else about it.
- roomRentPerDay and icuRentPerDay are per day: if only a total is printed, divide by the number of days.
- days counts days in a normal room only; ICU days go in icuDays. If not printed, use 1 (or 0 if the whole stay is in ICU).
- Amounts are rupees as plain numbers (45,000 -> 45000). Leave a category at 0 if nothing belongs in it.
- Return one JSON object with exactly the fields of the schema.`;
