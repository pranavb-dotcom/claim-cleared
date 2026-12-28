import type { PolicyFacts } from "@/lib/types";
import { goodToKnow, roomAdvice } from "@/lib/share";
import { inr } from "@/lib/engine";

/** One printable page to keep in a wallet or hand to the hospital's insurance desk. Hidden on screen. */
export default function HospitalCard({ policy: p }: { policy: PolicyFacts }) {
  const s = p.schedule ?? {};
  const it = p.intimation.value;
  const room = roomAdvice(p);
  const extra = goodToKnow(p);
  return (
    <section className="print-only hospital-card" aria-hidden>
      <div className="hc-head">
        <div>
          <div className="hc-kicker">Health insurance card</div>
          <h1>{p.meta.policyName}</h1>
          <div>{p.meta.insurer}</div>
        </div>
        <div className="hc-brand">Claim Cleared</div>
      </div>
      <table className="hc-table">
        <tbody>
          <tr><th>Policy number</th><td>{s.policyNumber ?? "____________________"}</td></tr>
          <tr><th>Claims helpline</th><td>{s.helpline ? `${s.helpline}${p.meta.isDemo ? " (sample number, not a real line)" : ""}` : "____________________"}</td></tr>
          <tr><th>Covered</th><td>{s.members?.length ? s.members.map((m) => (m.age !== undefined ? `${m.name} (${m.age})` : m.name)).join(", ") : "____________________"}</td></tr>
          <tr><th>Cover</th><td>Up to {inr(p.sumInsured.value)} a year</td></tr>
          {room && <tr><th>Room</th><td>{room}</td></tr>}
        </tbody>
      </table>
      <h2>On admission</h2>
      <ol>
        <li>Inform the insurer within {it.emergencyHours} hours of an emergency admission, or {it.plannedHours} hours before a planned one.</li>
        <li>At the hospital&apos;s insurance (TPA) desk, ask for cashless treatment. Show this card and the patient&apos;s photo ID.</li>
        <li>Before discharge, collect the itemised final bill, discharge summary, all reports and prescriptions.</li>
        <li>For reimbursement, send the claim documents within {it.docsDays} days of discharge.</li>
      </ol>
      {extra.length > 0 && (
        <>
          <h2>Good to know</h2>
          <ul>{extra.map((e) => <li key={e}>{e}</li>)}</ul>
        </>
      )}
      <p className="hc-foot">Made with Claim Cleared from the policy&apos;s own terms. Check the policy document for full conditions.</p>
    </section>
  );
}
