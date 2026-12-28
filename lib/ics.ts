// Builds a calendar file (.ics) of all-day reminders that any phone or calendar app can import.

export interface Reminder {
  title: string;
  date: Date; // the day of the event (local date)
  description: string;
  alarmDaysBefore: number;
}

const ascii = (s: string) => s.replace(/₹/g, "Rs ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E\n]/g, "");
const escape = (s: string) => ascii(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;

/** Lines longer than 75 characters are folded, as the calendar standard requires. */
function fold(line: string) {
  if (line.length <= 75) return line;
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) parts.push(" " + line.slice(i, i + 74));
  return parts.join("\r\n");
}

export function buildIcs(reminders: Reminder[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Claim Cleared//Reminders//EN", "CALSCALE:GREGORIAN"];
  reminders.forEach((r, i) => {
    const end = new Date(r.date.getFullYear(), r.date.getMonth(), r.date.getDate() + 1);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${stamp}-${i}-${Math.random().toString(36).slice(2, 10)}@claim-cleared`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(r.date)}`,
      `DTEND;VALUE=DATE:${ymd(end)}`,
      `SUMMARY:${escape(r.title)}`,
      `DESCRIPTION:${escape(r.description)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escape(r.title)}`,
      `TRIGGER:-P${Math.max(0, Math.floor(r.alarmDaysBefore))}D`,
      "END:VALARM",
      "END:VEVENT",
    );
  });
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function addDaysLocal(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d + days);
}

export function addYearsLocal(iso: string, years: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const out = new Date(y + years, m - 1, d);
  if (out.getMonth() !== m - 1) out.setDate(0); // 29 Feb -> 28 Feb
  return out;
}

export function downloadIcs(reminders: Reminder[], filename: string) {
  const blob = new Blob([buildIcs(reminders)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
