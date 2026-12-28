"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PolicyFacts } from "@/lib/types";
import { SAMPLE_POLICY } from "@/lib/sample-policy";
import { prepareFiles } from "@/lib/client/files";
import { forgetPolicy, loadPolicy, savePolicy } from "@/lib/client/store";
import PolicyView from "./components/PolicyView";
import Estimator from "./components/Estimator";
import Ask from "./components/Ask";
import Appeal from "./components/Appeal";
import Hospital from "./components/Hospital";
import HospitalCard from "./components/HospitalCard";
import type { Tab } from "./components/shared";
const TABS: { key: Tab; label: string }[] = [
  { key: "policy", label: "Your policy" },
  { key: "hospital", label: "At the hospital" },
  { key: "estimate", label: "Estimate a bill" },
  { key: "ask", label: "Ask a question" },
  { key: "appeal", label: "Claim rejected?" },
];

type Saved = { policyName: string; savedAt: number };

export default function Home() {
  const [policy, setPolicy] = useState<PolicyFacts | null>(null);
  const [docs, setDocs] = useState<File[] | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [tab, setTab] = useState<Tab>("policy");
  // Bumped whenever a different policy opens, so every tab starts fresh for it.
  const [version, setVersion] = useState(0);
  const [ai, setAi] = useState(false);
  const [provider, setProvider] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((d) => {
        setAi(Boolean(d.ai));
        setProvider(d.provider ?? null);
      })
      .catch(() => setAi(false));
    loadPolicy().then((s) => {
      if (s) setSaved({ policyName: s.policy.meta.policyName, savedAt: s.savedAt });
    });
  }, []);

  const show = (t: Tab) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  const openSample = (t: Tab = "policy") => {
    setPolicy(SAMPLE_POLICY);
    setVersion((v) => v + 1);
    setDocs(null);
    setIsSaved(false);
    setError(null);
    show(t);
  };

  async function openSaved() {
    const s = await loadPolicy();
    if (!s) {
      setSaved(null);
      setError("That saved policy couldn't be opened on this device any more. Please upload it again.");
      return;
    }
    setPolicy(s.policy);
    setVersion((v) => v + 1);
    setDocs(s.files);
    setIsSaved(true);
    setError(null);
    show("policy");
  }

  async function forget() {
    await forgetPolicy();
    setSaved(null);
    setIsSaved(false);
    setPolicy(null);
    setDocs(null);
  }

  async function upload(list: FileList) {
    setError(null);
    setErrorDetail(null);
    const prepared = await prepareFiles(list);
    if ("error" in prepared) return setError(prepared.error);
    setBusy(true);
    try {
      const fd = new FormData();
      for (const f of prepared.files) fd.append("file", f, f.name);
      const r = await fetch("/api/extract", { method: "POST", body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.policy) {
        setErrorDetail(d.detail ?? null);
        throw new Error(d.error || "Couldn't read that policy. Please try again.");
      }
      setPolicy(d.policy);
      setVersion((v) => v + 1);
      setDocs(prepared.files);
      const ok = await savePolicy(d.policy, prepared.files);
      setIsSaved(ok);
      if (ok) setSaved({ policyName: d.policy.meta.policyName, savedAt: Date.now() });
      show("policy");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that policy.");
    } finally {
      setBusy(false);
    }
  }

  /** The files the AI answers questions from: the user's upload, or the sample PDF. */
  const getDocs = useCallback(async (): Promise<File[] | null> => {
    if (docs) return docs;
    if (policy?.meta.isDemo) {
      const blob = await (await fetch("/sample-policy.pdf")).blob();
      return [new File([blob], "sample-policy.pdf", { type: "application/pdf" })];
    }
    return null;
  }, [docs, policy]);

  const errorBox = error && (
    <div className="error" role="alert">
      {error}
      {errorDetail && <div className="error-detail">Technical detail: {errorDetail}</div>}
    </div>
  );

  return (
    <>
      <div className="no-print">
        <header className="topbar">
          <div className="wrap">
            <button className="logo" onClick={() => { setPolicy(null); setError(null); }} aria-label="Claim Cleared home">
              <span className="logo-mark">✓</span> Claim Cleared
            </button>
            <span className={`pill ${ai ? "" : "off"}`} title={ai ? "AI policy reading is on" : "Running without an AI key: the sample policy works fully"}>
              {ai ? "AI on" : "Demo mode"}
            </span>
          </div>
        </header>

        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) upload(e.target.files);
            e.target.value = "";
          }}
        />

        {!policy ? (
          <main className="wrap">
            <section className="hero">
              <div>
                <h1>
                  Know what your health policy pays <em>before</em> you&apos;re in hospital.
                </h1>
                <p className="lead">
                  Upload your policy. Claim Cleared finds the rules that quietly cut claims, works out what a hospital bill will really cost you, and tells your family what to do at the hospital. If a claim is rejected, it helps you fight back.
                </p>
                {saved && (
                  <div className="welcome">
                    <div>
                      <b>Welcome back.</b> Your policy is saved on this device: {saved.policyName}.
                    </div>
                    <div className="cta">
                      <button className="btn primary small" onClick={openSaved}>Open my policy</button>
                      <button className="btn ghost small" onClick={forget}>Forget it</button>
                    </div>
                  </div>
                )}
                <div className="cta">
                  <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={!ai || busy}>
                    {busy ? <span className="spinner" /> : null}
                    {busy ? "Reading your policy…" : saved ? "Upload a different policy" : "Upload your policy"}
                  </button>
                  <button className="btn ghost" onClick={() => openSample()}>
                    Try a sample policy
                  </button>
                </div>
                {!ai && <p className="fine">Uploading needs the AI key set up on the server. The sample policy works fully without it.</p>}
                {ai && (
                  <p className="fine">
                    A PDF of the policy works best. You can also upload up to 10 photos of its pages, schedule or policy card. It&apos;s saved only on this device, so next time you can skip this step.
                    {provider === "gemini" &&
                      " Files are read by Google Gemini's free tier, and Google may use free-tier inputs to improve its products, so avoid pages with ID numbers or bank details."}
                  </p>
                )}
                {busy && <p className="fine">This can take up to a minute for a long policy.</p>}
                {errorBox}
              </div>
              <div className="hero-card num" aria-label="Example">
                <div className="label">Example · appendix surgery, room above limit</div>
                <div className="row"><span>Hospital bill, 3 days</span><b>₹1,32,000</b></div>
                <div className="row"><span>₹8,000 room, limit ₹5,000/day</span><span style={{ color: "var(--red)" }}>−₹9,000</span></div>
                <div className="row"><span>Doctor, OT &amp; nursing paid at 62.5%</span><span style={{ color: "var(--red)" }}>−₹28,125</span></div>
                <div className="row"><span>Consumables not covered</span><span style={{ color: "var(--red)" }}>−₹6,000</span></div>
                <div className="row" style={{ marginTop: 6 }}>
                  <span><div className="label">You pay</div><div className="big" style={{ color: "var(--red)" }}>₹43,125</div></span>
                  <span style={{ textAlign: "right" }}><div className="label">Policy pays</div><div className="big" style={{ color: "var(--green)" }}>₹88,875</div></span>
                </div>
                <button className="btn ghost small" style={{ marginTop: 12 }} onClick={() => openSample("estimate")}>Try your own numbers →</button>
              </div>
            </section>

            <section className="stats">
              <div className="stat">
                <div className="v">1 in 12</div>
                <div className="d">health claims rejected outright in 2024-25, out of 3.26 crore.</div>
                <div className="s">IRDAI Annual Report 2024-25</div>
              </div>
              <div className="stat">
                <div className="v">₹18,521 cr</div>
                <div className="d">cut from claims that year under policy terms like room limits, caps and exclusions.</div>
                <div className="s">IRDAI Annual Report 2024-25</div>
              </div>
              <div className="stat">
                <div className="v">4 in 10</div>
                <div className="d">policyholders who claimed say it was rejected or only partly paid.</div>
                <div className="s">LocalCircles survey, 2026</div>
              </div>
            </section>

            <h2 className="section-title">Most people find out what&apos;s not covered at the billing counter</h2>
            <p className="section-sub">
              We read 21 publicly reported Ombudsman and consumer commission decisions. In every case the policyholder lost, the rule was written in their policy all along: a waiting period or a room rent limit. Claim Cleared puts those rules in front of you while you can still act on them.
            </p>
            <div className="steps">
              <div className="step"><b>1. Know your policy in 30 seconds</b><span>A plain verdict, your key dates, and do&apos;s and don&apos;ts written from your own policy.</span></div>
              <div className="step"><b>2. Be ready at the hospital</b><span>What to do on admission, a card to print, and a message to send your family on WhatsApp.</span></div>
              <div className="step"><b>3. Price a stay, push back on a cut</b><span>See what you&apos;ll pay from a hospital estimate, and get complaint letters if a claim is rejected.</span></div>
            </div>
          </main>
        ) : (
          <main className="wrap">
            <div className="policy-head">
              <div>
                <h2>{policy.meta.policyName}</h2>
                <div className="meta">
                  {policy.meta.insurer}
                  {policy.meta.isDemo && " · a made-up policy for trying the app"}
                  {isSaved && (
                    <>
                      {" · Saved on this device · "}
                      <button className="linkish" onClick={forget}>Forget</button>
                    </>
                  )}
                </div>
              </div>
              <div className="cta">
                {ai && (
                  <button className="btn ghost small" onClick={() => fileRef.current?.click()} disabled={busy}>
                    {busy ? <span className="spinner dark" /> : null} {busy ? "Reading…" : "Upload a different policy"}
                  </button>
                )}
              </div>
            </div>
            {errorBox}
            <nav className="tabs" role="tablist">
              {TABS.map((t) => (
                <button key={t.key} role="tab" className={`tab ${t.key === "hospital" ? "tab-hospital" : ""}`} aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
                  {t.label}
                </button>
              ))}
            </nav>
            <div key={version}>
              {tab === "policy" && <PolicyView policy={policy} onOpen={show} />}
              {tab === "hospital" && <Hospital policy={policy} />}
              {tab === "estimate" && <Estimator policy={policy} ai={ai} />}
              {tab === "ask" && <Ask policy={policy} getDocs={getDocs} ai={ai} />}
              {tab === "appeal" && <Appeal policy={policy} />}
            </div>
          </main>
        )}

        <footer>
          <div className="wrap">
            <span>Claim Cleared explains what your policy says. It isn&apos;t legal, medical or financial advice, and it isn&apos;t affiliated with any insurer or IRDAI.</span>
            <span>Built by Sai Pranav Bhagavatula</span>
          </div>
        </footer>
      </div>
      {policy && <HospitalCard policy={policy} />}
    </>
  );
}
