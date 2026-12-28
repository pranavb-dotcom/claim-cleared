"use client";
import { useState } from "react";
import type { PolicyFacts } from "@/lib/types";
import { roomAdvice } from "@/lib/share";
import { addDaysLocal, downloadIcs } from "@/lib/ics";
import CiteChip from "./CiteChip";
import ShareActions from "./ShareActions";
import { formatDate, todayISO } from "./shared";

/** Turns a printed helpline into a number a phone can dial, or null if it doesn't look like one. */
export function telHref(helpline?: string) {
  if (!helpline) return null;
  const digits = helpline.replace(/[^0-9+]/g, "");
  return digits.replace(/\D/g, "").length >= 8 ? `tel:${digits}` : null;
}

export default function Hospital({ policy: p }: { policy: PolicyFacts }) {
  const s = p.schedule ?? {};
  const it = p.intimation.value;
  const room = roomAdvice(p);
  const tel = p.meta.isDemo ? null : telHref(s.helpline);
  const [discharge, setDischarge] = useState(todayISO());
  const deadline = discharge ? addDaysLocal(discharge, it.docsDays) : null;
  const copayFor =
    p.copay.value.percent > 0 && !p.copay.unclear && s.members?.length
      ? s.members.filter((m) => p.copay.value.minAge === undefined || (m.age !== undefined && m.age >= p.copay.value.minAge))
      : [];

  const addReminder = () => {
    if (!deadline || !discharge) return;
    downloadIcs(
      [
        {
          title: `Last day to send claim documents (${p.meta.policyName})`,
          date: deadline,
          description: `Your policy asks for claim documents within ${it.docsDays} days of discharge (${formatDate(addDaysLocal(discharge, 0))}). Send the claim form, discharge summary, itemised final bill, payment receipts, reports and prescriptions to ${p.meta.insurer}. Keep copies.`,
          alarmDaysBefore: Math.min(7, Math.max(1, it.docsDays - 1)),
        },
      ],
      "claim-documents-reminder.ics",
    );
  };

  return (
    <div className="hospital">
      <div className="hosp-intro">
        <h3>At the hospital? Do these four things.</h3>
        <p>Written from your policy&apos;s own rules. Send it to whoever is with the patient.</p>
        <ShareActions policy={p} />
      </div>

      <ol className="hosp-steps">
        <li className="card pad">
          <span className="num-badge">1</span>
          <div>
            <b>Tell the insurer</b>
            <p>
              Within {it.emergencyHours} hours of an emergency admission, or at least {it.plannedHours} hours before a planned one.
              {s.policyNumber && <> Quote policy number <strong>{s.policyNumber}</strong>.</>}
            </p>
            {s.helpline ? (
              tel ? (
                <a className="btn primary small" href={tel}>Call {s.helpline}</a>
              ) : (
                <p className="callout">Helpline: <strong>{s.helpline}</strong>{p.meta.isDemo ? " (sample number, not a real line)" : ""}</p>
              )
            ) : (
              <p className="callout">Find the claims helpline on your policy card or the insurer&apos;s website, and save it in your phone now.</p>
            )}
            <CiteChip cite={p.intimation.cite} />
          </div>
        </li>
        <li className="card pad">
          <span className="num-badge">2</span>
          <div>
            <b>Choose the right room</b>
            <p>{room ?? "Your policy doesn't state a room rent limit clearly. Ask the hospital's insurance desk which rooms your policy fully covers before you agree to one."}</p>
            <CiteChip cite={p.roomRent.cite} />
          </div>
        </li>
        <li className="card pad">
          <span className="num-badge">3</span>
          <div>
            <b>Ask for cashless treatment</b>
            <p>
              Go to the hospital&apos;s insurance (TPA) desk with the policy number and the patient&apos;s photo ID, and ask for cashless approval. If the hospital isn&apos;t in your insurer&apos;s network, you pay first and claim the money back, so keep every original bill.
            </p>
            {copayFor.length > 0 && (
              <p className="callout">
                {p.copay.value.percent}% co-payment applies for {copayFor.map((m) => m.name).join(", ")}: the insurer pays {100 - p.copay.value.percent}% of what it approves.
              </p>
            )}
          </div>
        </li>
        <li className="card pad">
          <span className="num-badge">4</span>
          <div>
            <b>Before you leave, collect the paperwork</b>
            <p>
              Itemised final bill, discharge summary, all test reports, prescriptions and payment receipts. If the insurer pays less than the bill, ask for a written list of every deduction.
            </p>
            <div className="reminder">
              <div className="field">
                <label htmlFor="disch">Discharge date</label>
                <input id="disch" type="date" value={discharge} onChange={(e) => setDischarge(e.target.value)} />
              </div>
              <div className="reminder-text">
                {deadline && (
                  <span>
                    Send claim documents by <strong>{formatDate(deadline)}</strong> ({it.docsDays} days after discharge).
                  </span>
                )}
                <button className="btn ghost small" onClick={addReminder} disabled={!deadline}>Add reminder to my calendar</button>
              </div>
            </div>
            <CiteChip cite={p.intimation.cite} />
          </div>
        </li>
      </ol>
    </div>
  );
}
