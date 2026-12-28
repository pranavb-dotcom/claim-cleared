import { describe, expect, it } from "vitest";
import { cleanSchedule, normalizeDate, parseBill, parsePolicy } from "./schema";
import { verdict } from "./verdict";
import { goodToKnow, roomAdvice, shareText, whatsappUrl } from "./share";
import { addDaysLocal, addYearsLocal, buildIcs } from "./ics";
import { readDocs } from "./uploads";
import { telHref } from "../app/components/Hospital";
import { SAMPLE_POLICY as P } from "./sample-policy";
import type { PolicyFacts } from "./types";

describe("dates from policies", () => {
  it("reads the formats Indian policies use, day first", () => {
    expect(normalizeDate("2024-04-01")).toBe("2024-04-01");
    expect(normalizeDate("01/04/2024")).toBe("2024-04-01");
    expect(normalizeDate("1-4-2024")).toBe("2024-04-01");
    expect(normalizeDate("01.04.2024")).toBe("2024-04-01");
    expect(normalizeDate("1 Apr 2024")).toBe("2024-04-01");
    expect(normalizeDate("01-April-2024")).toBe("2024-04-01");
  });
  it("refuses impossible or unclear dates", () => {
    expect(normalizeDate("31/02/2024")).toBeUndefined();
    expect(normalizeDate("2024")).toBeUndefined();
    expect(normalizeDate("next year")).toBeUndefined();
    expect(normalizeDate(20240401)).toBeUndefined();
  });
});

describe("schedule clean-up", () => {
  it("keeps valid details and drops the rest", () => {
    const s = cleanSchedule({ policyNumber: " P-1 ", policyStart: "01/04/2024", members: [{ name: "Papa", age: "63" }, { name: "", age: 4 }, "x", { name: "Baby", age: 200 }], helpline: "", junk: 1 });
    expect(s).toEqual({ policyNumber: "P-1", policyStart: "2024-04-01", members: [{ name: "Papa", relation: undefined, age: 63 }, { name: "Baby", relation: undefined, age: undefined }], helpline: undefined, claimsEmail: undefined });
  });
  it("returns nothing for an empty schedule", () => {
    expect(cleanSchedule({})).toBeUndefined();
    expect(cleanSchedule(null)).toBeUndefined();
  });
  it("a policy parses with or without a schedule", () => {
    const { schedule: _s, ...noSchedule } = P;
    void _s;
    expect(parsePolicy(noSchedule).schedule).toBeUndefined();
    expect(parsePolicy(P).schedule?.members).toHaveLength(3);
    expect(parsePolicy(P).meta.isDemo).toBe(false);
  });
});

describe("bill reading", () => {
  it("turns printed amounts into whole rupees", () => {
    const b = parseBill({ days: "3", roomRentPerDay: "₹8,000.40", medicines: -5, consumables: null, dayCare: "true" });
    expect(b.days).toBe(3);
    expect(b.roomRentPerDay).toBe(8000);
    expect(b.medicines).toBe(0);
    expect(b.consumables).toBe(0);
    expect(b.dayCare).toBe(true);
  });
  it("refuses a reading with no amounts at all", () => {
    expect(() => parseBill({ days: 2 })).toThrow(/No amounts found/);
  });
});

describe("verdict", () => {
  it("rates the sample policy as basic and lists its catches", () => {
    const v = verdict(P);
    expect(v.level).toBe("basic");
    expect(v.catches[0]).toContain("₹5,000");
    expect(v.catches.join(" ")).toMatch(/co-payment.*caps on cataract.*consumables/);
    expect(v.unclearCount).toBe(0);
  });
  it("rates a policy with no catches as strong", () => {
    const p: PolicyFacts = { ...P, roomRent: { value: { kind: "none" } }, copay: { value: { percent: 0 } }, subLimits: { value: [] }, consumablesCovered: { value: true } };
    expect(verdict(p).level).toBe("strong");
  });
  it("doesn't count unclear rules as catches, but reports them", () => {
    const p: PolicyFacts = { ...P, copay: { value: { percent: 20 }, unclear: true } };
    const v = verdict(p);
    expect(v.catches.join(" ")).not.toContain("20%");
    expect(v.unclearCount).toBe(1);
  });
});

describe("message for family", () => {
  it("includes the schedule and the policy's own rules", () => {
    const t = shareText(P, "https://claim-cleared.vercel.app");
    expect(t).toContain("Policy no: ASB-2024-000123");
    expect(t).toContain("Claims helpline: 1800 000 0000 (sample number, not a real line)");
    expect(t).toContain("Covered: Self, Spouse, Father");
    expect(t).toContain("within 24 hours");
    expect(t).toContain("₹5,000 a day or less");
    expect(t).toContain("10% co-payment for patients aged 60+");
    expect(t).toContain("https://claim-cleared.vercel.app");
  });
  it("leaves out what the policy doesn't state clearly, and works with no schedule", () => {
    const p: PolicyFacts = { ...P, schedule: undefined, roomRent: { value: { kind: "fixed", amount: 3000 }, unclear: true } };
    const t = shareText(p, "x");
    expect(t).not.toContain("Policy no");
    expect(t).not.toContain("₹3,000");
    expect(roomAdvice(p)).toBeNull();
    expect(t).toMatch(/1\. Inform.*\n2\. At the hospital/);
  });
  it("lists caps, ICU limit and consumables", () => {
    expect(goodToKnow(P)).toEqual([
      "10% co-payment for patients aged 60+",
      "Gloves, masks and PPE kits are not paid",
      "Cataract: up to ₹40,000 per eye",
      "Knee or hip replacement: up to ₹1,50,000 per joint",
      "ICU: up to ₹10,000 a day",
    ]);
  });
  it("encodes the WhatsApp link", () => {
    expect(whatsappUrl("a b\n*c*")).toBe("https://wa.me/?text=a%20b%0A*c*");
  });
});

describe("calendar reminders", () => {
  it("builds a valid all-day event with an alarm", () => {
    const ics = buildIcs([{ title: "Send docs, now", date: new Date(2027, 0, 27), description: "Pay ₹5,000; keep bills\nthanks", alarmDaysBefore: 5 }], new Date(Date.UTC(2026, 11, 28, 10, 0, 0)));
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270127\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270128\r\n");
    expect(ics).toContain("SUMMARY:Send docs\\, now\r\n");
    expect(ics).toContain("TRIGGER:-P5D");
    expect(ics).toContain("Rs 5\\,000\\; keep bills\\nthanks");
    expect(ics).not.toMatch(/[^\x00-\x7F]/);
    for (const line of ics.split("\r\n")) expect(line.length).toBeLessThanOrEqual(75);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("folds long lines so they unfold back to the original", () => {
    const long = "x".repeat(300);
    const ics = buildIcs([{ title: "t", date: new Date(2027, 0, 1), description: long, alarmDaysBefore: 1 }]);
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("DESCRIPTION:" + long);
  });
  it("adds days and years on the calendar, handling month ends and leap days", () => {
    const d = addDaysLocal("2027-01-31", 30);
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate()]).toEqual([2027, 3, 2]);
    const y = addYearsLocal("2028-02-29", 1);
    expect([y.getFullYear(), y.getMonth() + 1, y.getDate()]).toEqual([2029, 2, 28]);
  });
});

describe("upload checks", () => {
  const file = (name: string, type: string, size = 10) => new File([new Uint8Array(size)], name, { type });
  const form = (...files: File[]) => {
    const f = new FormData();
    for (const x of files) f.append("file", x);
    return f;
  };
  it("accepts one PDF or several photos", async () => {
    const a = await readDocs(form(file("p.pdf", "application/pdf")));
    expect("docs" in a && a.docs[0].mimeType).toBe("application/pdf");
    const b = await readDocs(form(file("1.jpg", "image/jpeg"), file("2.png", "image/png")));
    expect("docs" in b && b.docs.length).toBe(2);
  });
  it("refuses mixes, other types, too many photos and too much data", async () => {
    expect(await readDocs(form())).toEqual({ error: "No file received." });
    expect("error" in (await readDocs(form(file("p.pdf", "application/pdf"), file("1.jpg", "image/jpeg"))))).toBe(true);
    expect("error" in (await readDocs(form(file("a.docx", "application/msword"))))).toBe(true);
    expect("error" in (await readDocs(form(...Array.from({ length: 11 }, (_, i) => file(`${i}.jpg`, "image/jpeg")))))).toBe(true);
    expect("error" in (await readDocs(form(file("big.pdf", "application/pdf", 4 * 1024 * 1024 + 1))))).toBe(true);
  });
});

describe("helpline links", () => {
  it("makes a dialable link only from a real-looking number", () => {
    expect(telHref("1800-425-2255")).toBe("tel:18004252255");
    expect(telHref("+91 80 4000 1234")).toBe("tel:+918040001234");
    expect(telHref("call us")).toBeNull();
    expect(telHref(undefined)).toBeNull();
  });
});
