"use client";
import { useMemo, useRef, useState } from "react";
import type { Bill, BillReading, PolicyFacts, Scenario, Treatment } from "@/lib/types";
import { dailyCap, estimateClaim, inr } from "@/lib/engine";
import { prepareFiles } from "@/lib/client/files";
import CiteChip from "./CiteChip";
import { isoYearsAgo, todayISO } from "./shared";

type Preset = { name: string; treatment: (p: PolicyFacts) => Treatment; days: number; dayCare: boolean; room: number; icuDays: number; icuRate: number; bill: Bill };

// Illustrative bills for a mid-range private hospital in a metro. They are starting points
// for the user to edit, not price quotes.
const PRESETS: Preset[] = [
  {
    name: "Appendix surgery",
    treatment: () => ({ kind: "illness" }),
    days: 3, dayCare: false, room: 8000, icuDays: 0, icuRate: 0,
    bill: { doctorAndSurgery: 45000, otAndNursing: 30000, medicines: 18000, consumables: 6000, implants: 0, diagnostics: 9000 },
  },
  {
    name: "Cataract (one eye)",
    treatment: (p) => listedOr(p, "Cataract"),
    days: 1, dayCare: true, room: 3000, icuDays: 0, icuRate: 0,
    bill: { doctorAndSurgery: 20000, otAndNursing: 12000, medicines: 4000, consumables: 2500, implants: 18000, diagnostics: 2000 },
  },
  {
    name: "Knee replacement",
    treatment: (p) => listedOr(p, "Knee"),
    days: 5, dayCare: false, room: 7000, icuDays: 0, icuRate: 0,
    bill: { doctorAndSurgery: 90000, otAndNursing: 60000, medicines: 30000, consumables: 12000, implants: 120000, diagnostics: 15000 },
  },
  {
    name: "Dengue",
    treatment: () => ({ kind: "illness" }),
    days: 4, dayCare: false, room: 5000, icuDays: 1, icuRate: 12000,
    bill: { doctorAndSurgery: 15000, otAndNursing: 12000, medicines: 20000, consumables: 4000, implants: 0, diagnostics: 18000 },
  },
];

function listedOr(p: PolicyFacts, word: string): Treatment {
  const c = p.specificWaiting.value.conditions.find((x) => x.toLowerCase().includes(word.toLowerCase()));
  return c ? { kind: "listed", condition: c } : { kind: "other-planned" };
}


const BILL_FIELDS: { key: keyof Bill; label: string; hint?: string }[] = [
  { key: "doctorAndSurgery", label: "Doctor and surgery fees" },
  { key: "otAndNursing", label: "OT, nursing, other services" },
  { key: "medicines", label: "Medicines" },
  { key: "consumables", label: "Consumables", hint: "Gloves, PPE, masks" },
  { key: "implants", label: "Implants and devices" },
  { key: "diagnostics", label: "Tests and scans" },
];

function treatmentKey(t: Treatment) {
  return t.kind === "listed" ? "listed:" + t.condition : t.kind;
}

export default function Estimator({ policy, ai }: { policy: PolicyFacts; ai: boolean }) {
  const members = policy.schedule?.members ?? [];
  const [patient, setPatient] = useState(members.length ? "0" : "other");
  const [s, setS] = useState<Scenario>(() => ({
    treatment: { kind: "illness" },
    preExisting: "no",
    policyStart: policy.schedule?.policyStart ?? isoYearsAgo(2),
    admission: todayISO(),
    priorCoverMonths: 0,
    insuredAge: members[0]?.age ?? 45,
    days: PRESETS[0].days,
    dayCare: false,
    roomRentPerDay: PRESETS[0].room,
    icuDays: 0,
    icuRentPerDay: 0,
    bill: { ...PRESETS[0].bill },
    hospitalDifferentialBilling: true,
  }));
  const [preset, setPreset] = useState(PRESETS[0].name);
  const set = <K extends keyof Scenario>(k: K, v: Scenario[K]) => setS((x) => ({ ...x, [k]: v }));
  const num = (v: string) => Math.max(0, Number(v.replace(/[^0-9.]/g, "")) || 0);

  const billRef = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState<string | null>(null);
  const [readError, setReadError] = useState<string | null>(null);

  async function readEstimate(list: FileList) {
    setReadError(null);
    setReadNote(null);
    const prepared = await prepareFiles(list);
    if ("error" in prepared) return setReadError(prepared.error);
    setReading(true);
    try {
      const fd = new FormData();
      for (const f of prepared.files) fd.append("file", f, f.name);
      const r = await fetch("/api/read-bill", { method: "POST", body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.bill) throw new Error((d.error || "Couldn't read that estimate.") + (d.detail ? ` (${d.detail})` : ""));
      const b = d.bill as BillReading;
      setPreset("");
      setS((x) => ({
        ...x,
        dayCare: b.dayCare,
        days: b.dayCare ? 1 : Math.max(1, b.days),
        roomRentPerDay: b.roomRentPerDay,
        icuDays: b.icuDays,
        icuRentPerDay: b.icuRentPerDay,
        bill: {
          doctorAndSurgery: b.doctorAndSurgery,
          otAndNursing: b.otAndNursing,
          medicines: b.medicines,
          consumables: b.consumables,
          implants: b.implants,
          diagnostics: b.diagnostics,
        },
      }));
      const what = [b.treatment, b.hospitalName].filter(Boolean).join(", ");
      setReadNote(`Filled in from your estimate${what ? ` (${what})` : ""}. Check each amount against it, and set the treatment below.`);
    } catch (e) {
      setReadError(e instanceof Error ? e.message : "Couldn't read that estimate.");
    } finally {
      setReading(false);
    }
  }

  const choosePatient = (v: string) => {
    setPatient(v);
    const m = members[Number(v)];
    if (v !== "other" && m?.age !== undefined) set("insuredAge", m.age);
  };

  const applyPreset = (pr: Preset) => {
    setPreset(pr.name);
    setS((x) => ({ ...x, treatment: pr.treatment(policy), days: pr.days, dayCare: pr.dayCare, roomRentPerDay: pr.room, icuDays: pr.icuDays, icuRentPerDay: pr.icuRate, bill: { ...pr.bill } }));
  };

  const e = useMemo(() => estimateClaim(policy, s), [policy, s]);
  const isCategory = policy.roomRent.value.kind === "category";
  const cap = dailyCap(policy.roomRent.value, policy.sumInsured.value, s.categoryRentPerDay);
  const pct = e.totalBill > 0 ? (e.payable / e.totalBill) * 100 : 0;

  const treatments: { key: string; label: string; t: Treatment }[] = [
    { key: "illness", label: "Illness or emergency", t: { kind: "illness" } },
    { key: "accident", label: "Accident or injury", t: { kind: "accident" } },
    ...policy.specificWaiting.value.conditions.map((c) => ({ key: "listed:" + c, label: c, t: { kind: "listed", condition: c } as Treatment })),
    { key: "other-planned", label: "Other planned surgery", t: { kind: "other-planned" } },
    { key: "maternity", label: "Pregnancy or childbirth", t: { kind: "maternity" } },
  ];

  const statusText = {
    "not-covered": "This claim would most likely be rejected.",
    partly: `The policy pays about ${Math.round(pct)}% of this bill.`,
    covered: "The policy should pay this bill in full.",
  }[e.status];

  return (
    <div className="est-layout">
      <div className="card pad form" aria-label="Scenario">
        <div className="from-estimate">
          <div>
            <b>Have the hospital&apos;s estimate?</b>
            <span>{ai ? "Upload a photo or PDF of it and we'll fill in the amounts." : "Reading an estimate needs the AI key on the server. Use a typical bill below instead."}</span>
          </div>
          <input
            ref={billRef}
            type="file"
            accept="application/pdf,image/*"
            multiple
            hidden
            onChange={(ev) => {
              if (ev.target.files?.length) readEstimate(ev.target.files);
              ev.target.value = "";
            }}
          />
          <button className="btn primary small" onClick={() => billRef.current?.click()} disabled={!ai || reading}>
            {reading ? <span className="spinner" /> : null} {reading ? "Reading…" : "Upload estimate"}
          </button>
        </div>
        {readNote && <div className="note-ok">{readNote}</div>}
        {readError && <div className="error">{readError}</div>}
        <div>
          <div className="legend" style={{ marginTop: 0, marginBottom: 8 }}>Or start from a typical bill</div>
          <div className="presets">
            {PRESETS.map((pr) => (
              <button key={pr.name} className="btn ghost small" aria-pressed={preset === pr.name} style={preset === pr.name ? { borderColor: "var(--accent)", color: "var(--accent)" } : undefined} onClick={() => applyPreset(pr)}>
                {pr.name}
              </button>
            ))}
          </div>
          <div className="hint fine" style={{ marginTop: 8 }}>Illustrative amounts for a private hospital in a big city. Edit them to match your quote.</div>
        </div>

        <div className="field">
          <label htmlFor="treat">Treatment</label>
          <select id="treat" value={treatmentKey(s.treatment)} onChange={(ev) => set("treatment", treatments.find((t) => t.key === ev.target.value)!.t)}>
            {treatments.map((t) => (
              <option key={t.key} value={t.key}>{t.label}</option>
            ))}
          </select>
        </div>

        <div className="field">
          <span className="label">Did the patient have this condition before buying the policy?</span>
          <div className="seg" role="group">
            {(["no", "yes", "unsure"] as const).map((v) => (
              <button key={v} aria-pressed={s.preExisting === v} onClick={() => set("preExisting", v)}>
                {v === "no" ? "No" : v === "yes" ? "Yes, declared" : "Not sure"}
              </button>
            ))}
          </div>
        </div>

        <div className="row2">
          <div className="field">
            <label htmlFor="start">Policy started</label>
            <input id="start" type="date" value={s.policyStart} onChange={(ev) => set("policyStart", ev.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="adm">Admission date</label>
            <input id="adm" type="date" value={s.admission} onChange={(ev) => set("admission", ev.target.value)} />
          </div>
        </div>
        <div className="row2">
          <div className="field">
            <label htmlFor="prior">Months ported from earlier insurer</label>
            <input id="prior" inputMode="numeric" value={s.priorCoverMonths} onChange={(ev) => set("priorCoverMonths", num(ev.target.value))} />
            <div className="hint">0 if this is your first policy</div>
          </div>
          <div className="field">
            <label htmlFor="age">Patient&apos;s age</label>
            <input id="age" inputMode="numeric" value={s.insuredAge} onChange={(ev) => { setPatient("other"); set("insuredAge", num(ev.target.value)); }} />
          </div>
        </div>
        {members.length > 0 && (
          <div className="field">
            <label htmlFor="patient">Who is the patient?</label>
            <select id="patient" value={patient} onChange={(ev) => choosePatient(ev.target.value)}>
              {members.map((m, i) => (
                <option key={i} value={String(i)}>{m.name}{m.age !== undefined ? ` (${m.age})` : ""}</option>
              ))}
              <option value="other">Someone else / type the age</option>
            </select>
          </div>
        )}

        <div className="legend">Hospital stay</div>
        <label className="check">
          <input type="checkbox" checked={s.dayCare} onChange={(ev) => set("dayCare", ev.target.checked)} /> Day care (home the same day)
        </label>
        <div className="row2">
          <div className="field">
            <label htmlFor="days">Days in a room (not ICU)</label>
            <input id="days" inputMode="numeric" disabled={s.dayCare} value={s.dayCare ? 1 : s.days} onChange={(ev) => set("days", Math.max(1, num(ev.target.value)))} />
          </div>
          <div className="field">
            <label htmlFor="room">Room rent a day (₹)</label>
            <input id="room" inputMode="numeric" value={s.roomRentPerDay} onChange={(ev) => set("roomRentPerDay", num(ev.target.value))} />
            {cap !== null && <div className="hint" style={{ color: s.roomRentPerDay > cap ? "var(--amber)" : undefined }}>Your limit: {inr(cap)} a day</div>}
          </div>
        </div>
        {isCategory && (
          <div className="field">
            <label htmlFor="cat">This hospital&apos;s rent for a {policy.roomRent.value.kind === "category" ? policy.roomRent.value.category : ""} (₹)</label>
            <input id="cat" inputMode="numeric" value={s.categoryRentPerDay ?? ""} onChange={(ev) => set("categoryRentPerDay", num(ev.target.value))} />
          </div>
        )}
        <div className="row2">
          <div className="field">
            <label htmlFor="icud">ICU days</label>
            <input id="icud" inputMode="numeric" value={s.icuDays} onChange={(ev) => set("icuDays", num(ev.target.value))} />
          </div>
          <div className="field">
            <label htmlFor="icur">ICU rate a day (₹)</label>
            <input id="icur" inputMode="numeric" value={s.icuRentPerDay} onChange={(ev) => set("icuRentPerDay", num(ev.target.value))} />
          </div>
        </div>
        <div className="field">
          <span className="label">Does the hospital charge more for treatment in costlier rooms?</span>
          <div className="seg" role="group">
            <button aria-pressed={s.hospitalDifferentialBilling} onClick={() => set("hospitalDifferentialBilling", true)}>Yes or not sure</button>
            <button aria-pressed={!s.hospitalDifferentialBilling} onClick={() => set("hospitalDifferentialBilling", false)}>No, same price</button>
          </div>
        </div>

        <div className="legend">Expected bill (₹)</div>
        <div className="row2">
          {BILL_FIELDS.map((f) => (
            <div className="field" key={f.key}>
              <label htmlFor={f.key}>{f.label}</label>
              <input id={f.key} inputMode="numeric" value={s.bill[f.key]} onChange={(ev) => set("bill", { ...s.bill, [f.key]: num(ev.target.value) })} />
              {f.hint && <div className="hint">{f.hint}</div>}
            </div>
          ))}
        </div>
      </div>

      <div className="card sticky" aria-live="polite">
        <div className="totals num">
          <div>
            <div className="label">Hospital bill</div>
            <div className="v">{inr(e.totalBill)}</div>
          </div>
          <div>
            <div className="label">Policy pays</div>
            <div className="v pay">{inr(e.payable)}</div>
          </div>
          <div>
            <div className="label">You pay</div>
            <div className="v you">{inr(e.outOfPocket)}</div>
          </div>
        </div>
        <div className={`banner ${e.status}`}>{statusText}</div>
        <div className="bar" aria-hidden><i style={{ width: `${pct}%` }} /></div>

        <div className="issues">
          {e.blockers.length > 0 && <h4>Why it would be rejected</h4>}
          {e.blockers.map((b) => (
            <div className="issue" key={b.title}>
              <div>
                <b>{b.title}</b>
                <p>{b.detail}</p>
                <CiteChip cite={b.cite} />
              </div>
            </div>
          ))}
          {e.blockers.length === 0 && e.cuts.length > 0 && <h4>Where your money goes</h4>}
          {e.blockers.length === 0 &&
            e.cuts.map((c) => (
              <div className="issue" key={c.title}>
                <div>
                  <b>{c.title}</b>
                  <p>{c.detail}</p>
                  <CiteChip cite={c.cite} />
                </div>
                {c.amount !== undefined && <div className="amt num">−{inr(c.amount)}</div>}
              </div>
            ))}
          {e.warnings.length > 0 && <h4>Before admission</h4>}
          {e.warnings.map((w) => (
            <div className="issue" key={w.title}>
              <div>
                <b>{w.title}</b>
                <p>{w.detail}</p>
                <CiteChip cite={w.cite} />
              </div>
            </div>
          ))}
        </div>

        <details className="more">
          <summary>Line-by-line breakdown</summary>
          <table className="lines num">
            <thead>
              <tr>
                <th>Item</th>
                <th className="r">Billed</th>
                <th className="r">Paid</th>
              </tr>
            </thead>
            <tbody>
              {e.lines.map((l) => (
                <tr key={l.label} className={l.paid < l.billed ? "cut" : ""}>
                  <td>
                    {l.label}
                    {l.note && <span className="note">{l.note}</span>}
                  </td>
                  <td className="r">{inr(l.billed)}</td>
                  <td className="r paid">{e.status === "not-covered" ? inr(0) : inr(l.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
        <details className="more">
          <summary>Documents to keep for the claim</summary>
          <ul style={{ margin: "0 20px 16px", paddingLeft: 18, fontSize: 14, color: "var(--ink-2)" }}>
            <li>Claim form signed by you and the hospital</li>
            <li>Discharge summary and doctor&apos;s prescription advising admission</li>
            <li>Final itemised bill, payment receipts and pharmacy bills</li>
            <li>All test reports and scans</li>
            <li>Policy copy, ID proof and a cancelled cheque (for reimbursement)</li>
            {s.treatment.kind === "accident" && <li>FIR or medico-legal certificate, if one was made</li>}
            {s.treatment.kind === "listed" && <li>Proof of earlier continuous cover, if you ported</li>}
          </ul>
        </details>
        <p className="fine" style={{ padding: "0 20px 18px", margin: 0 }}>
          An estimate from your policy&apos;s rules, not a guarantee. The insurer&apos;s decision also depends on medical records and the final bill.
        </p>
      </div>
    </div>
  );
}
