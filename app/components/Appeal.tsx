"use client";
import { useMemo, useState } from "react";
import type { PolicyFacts } from "@/lib/types";
import { AppealInput, draftLetters, ESCALATION, REASONS, ReasonKey } from "@/lib/appeal";

const LETTERS = [
  { key: "insurer", label: "1. To the insurer" },
  { key: "bimaBharosa", label: "2. Bima Bharosa" },
  { key: "ombudsman", label: "3. Ombudsman" },
] as const;

export default function Appeal({ policy }: { policy: PolicyFacts }) {
  const [reason, setReason] = useState<ReasonKey>("ped");
  const [letter, setLetter] = useState<(typeof LETTERS)[number]["key"]>("insurer");
  const [copied, setCopied] = useState(false);
  const [a, setA] = useState<Omit<AppealInput, "reason">>({
    name: "",
    policyNumber: "",
    claimNumber: "",
    insurer: policy.meta.isDemo ? "" : policy.meta.insurer,
    patient: "",
    admission: "",
    amountClaimed: 0,
    amountPaid: 0,
    facts: "",
  });
  const guide = REASONS.find((r) => r.key === reason)!;
  const letters = useMemo(() => draftLetters({ ...a, reason }), [a, reason]);
  const set = (k: keyof typeof a, v: string | number) => setA((x) => ({ ...x, [k]: v }));
  const num = (v: string) => Math.max(0, Number(v.replace(/[^0-9]/g, "")) || 0);

  const copy = async () => {
    await navigator.clipboard.writeText(letters[letter]);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div>
      <div className="legend" style={{ marginBottom: 10 }}>What reason did the insurer give?</div>
      <div className="reasons">
        {REASONS.map((r) => (
          <button key={r.key} className="reason" aria-pressed={reason === r.key} onClick={() => setReason(r.key)}>
            {r.label}
          </button>
        ))}
      </div>

      <div className="grid2">
        <div className="card pad guide">
          <h3>{guide.label}</h3>
          <p style={{ margin: "0 0 12px", color: "var(--ink-2)" }}>{guide.meaning}</p>
          <b>Check</b>
          <ul>
            {guide.check.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <b>Ask the insurer for</b>
          <ul>
            {guide.askFor.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          {guide.record && (
            <div className="record">
              <b>What happened in similar disputes: </b>
              {guide.record}
              <div className="fine" style={{ marginTop: 6 }}>From 21 publicly reported Ombudsman and consumer commission decisions. Reported cases lean towards wins, so treat this as a guide, not odds.</div>
            </div>
          )}
        </div>

        <div className="card pad">
          <h3 style={{ fontSize: 20, marginBottom: 6 }}>Where to complain, in order</h3>
          <div className="ladder">
            {ESCALATION.map((e) => (
              <div className="lstep" key={e.step}>
                <b>{e.step}</b>
                <span>{e.when} {e.detail}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card pad" style={{ marginTop: 20 }}>
        <h3 style={{ fontSize: 20, marginBottom: 4 }}>Draft your complaint</h3>
        <p style={{ margin: "0 0 16px", color: "var(--ink-2)", fontSize: 15 }}>Fill in what you know. The letters update as you type. Nothing you enter leaves your browser.</p>
        <div className="grid2">
          <div className="form">
            <div className="row2">
              <div className="field"><label htmlFor="nm">Your name</label><input id="nm" value={a.name} onChange={(e) => set("name", e.target.value)} /></div>
              <div className="field"><label htmlFor="pt">Patient</label><input id="pt" value={a.patient} onChange={(e) => set("patient", e.target.value)} /></div>
            </div>
            <div className="field"><label htmlFor="ins">Insurer</label><input id="ins" value={a.insurer} onChange={(e) => set("insurer", e.target.value)} /></div>
            <div className="row2">
              <div className="field"><label htmlFor="pn">Policy number</label><input id="pn" value={a.policyNumber} onChange={(e) => set("policyNumber", e.target.value)} /></div>
              <div className="field"><label htmlFor="cn">Claim number</label><input id="cn" value={a.claimNumber} onChange={(e) => set("claimNumber", e.target.value)} /></div>
            </div>
            <div className="row3">
              <div className="field"><label htmlFor="ad">Admitted on</label><input id="ad" type="date" value={a.admission} onChange={(e) => set("admission", e.target.value)} /></div>
              <div className="field"><label htmlFor="ac">Claimed (₹)</label><input id="ac" inputMode="numeric" value={a.amountClaimed || ""} onChange={(e) => set("amountClaimed", num(e.target.value))} /></div>
              <div className="field"><label htmlFor="ap">Paid (₹)</label><input id="ap" inputMode="numeric" value={a.amountPaid || ""} onChange={(e) => set("amountPaid", num(e.target.value))} /></div>
            </div>
            <div className="field">
              <label htmlFor="fx">Why the decision is wrong, in your words</label>
              <textarea id="fx" rows={5} value={a.facts} onChange={(e) => set("facts", e.target.value)} placeholder="e.g. My father was admitted after a fall. The insurer says he had diabetes before the policy, but the fall has nothing to do with diabetes and no records show he was treated for it before." />
            </div>
          </div>
          <div>
            <div className="seg" role="tablist" style={{ marginBottom: 10 }}>
              {LETTERS.map((l) => (
                <button key={l.key} aria-pressed={letter === l.key} onClick={() => setLetter(l.key)}>
                  {l.label}
                </button>
              ))}
            </div>
            <pre className="letter">{letters[letter]}</pre>
            <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
              <button className="btn primary small" onClick={copy}>{copied ? "Copied" : "Copy letter"}</button>
            </div>
          </div>
        </div>
      </div>
      <p className="fine">This is help with paperwork, not legal advice. For large or complex claims, consider speaking to a lawyer or a grievance platform.</p>
    </div>
  );
}
