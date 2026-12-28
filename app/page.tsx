"use client";
import { useEffect, useRef, useState } from "react";
import type { PolicyFacts } from "@/lib/types";
import { SAMPLE_POLICY } from "@/lib/sample-policy";
import PolicyView from "./components/PolicyView";
import Estimator from "./components/Estimator";
import Ask from "./components/Ask";
import Appeal from "./components/Appeal";

type Tab = "policy" | "estimate" | "ask" | "appeal";
const TABS: { key: Tab; label: string }[] = [
  { key: "policy", label: "Your policy" },
  { key: "estimate", label: "Estimate a hospital bill" },
  { key: "ask", label: "Ask a question" },
  { key: "appeal", label: "Claim rejected?" },
];

async function toBase64(url: string) {
  const buf = await (await fetch(url)).arrayBuffer();
  let s = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export default function Home() {
  const [policy, setPolicy] = useState<PolicyFacts | null>(null);
  const [pdf, setPdf] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("policy");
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
  }, []);

  const openSample = (t: Tab = "policy") => {
    setPolicy(SAMPLE_POLICY);
    setPdf(null);
    setTab(t);
    setError(null);
    window.scrollTo({ top: 0 });
  };

  async function upload(file: File) {
    setError(null);
    setErrorDetail(null);
    if (file.type !== "application/pdf") return setError("Please choose a PDF of your policy wording.");
    if (file.size > 4 * 1024 * 1024) return setError("That PDF is over 4 MB. Try the policy wording without scanned pages.");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/extract", { method: "POST", body: fd });
      const d = await r.json();
      if (!r.ok) {
        setErrorDetail(d.detail ?? null);
        throw new Error(d.error || "Couldn't read that policy.");
      }
      setPolicy(d.policy);
      setPdf(d.pdf);
      setTab("policy");
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that policy.");
    } finally {
      setBusy(false);
    }
  }

  const getPdf = async () => pdf ?? (policy?.meta.isDemo ? toBase64("/sample-policy.pdf") : null);

  return (
    <>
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
        accept="application/pdf"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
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
                Upload your policy. Claim Cleared finds the rules that quietly cut claims, works out what a hospital bill will really cost you, and answers questions with the exact clause. If a claim is rejected, it helps you fight back.
              </p>
              <div className="cta">
                <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={!ai || busy}>
                  {busy ? <span className="spinner" /> : null}
                  {busy ? "Reading your policy…" : "Upload your policy (PDF)"}
                </button>
                <button className="btn ghost" onClick={() => openSample()}>
                  Try a sample policy
                </button>
              </div>
              {!ai && <p className="fine">Uploading needs the AI key set up on the server. The sample policy works fully without it.</p>}
              {ai && provider === "gemini" && (
                <p className="fine">
                  Claim Cleared doesn&apos;t store your PDF. It is read by Google Gemini&apos;s free tier, and Google may use free-tier inputs to improve its products, so upload the policy wording rather than pages with your name, address or ID numbers.
                </p>
              )}
              {ai && provider !== "gemini" && <p className="fine">Your PDF is read once to answer you and is not stored.</p>}
              {error && (
                <div className="error">
                  {error}
                  {errorDetail && <div className="error-detail">Technical detail: {errorDetail}</div>}
                </div>
              )}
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
            <div className="step"><b>1. Read the fine print for you</b><span>The 16 rules that decide what gets paid, in plain words, each linked to its clause.</span></div>
            <div className="step"><b>2. Price a hospital stay</b><span>Enter the quote. See what the policy pays, what you pay, and why, line by line.</span></div>
            <div className="step"><b>3. Push back on a bad decision</b><span>Understand the rejection, and get letters for the insurer, IRDAI and the Ombudsman.</span></div>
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
              </div>
            </div>
            <div className="cta">
              {ai && (
                <button className="btn ghost small" onClick={() => fileRef.current?.click()} disabled={busy}>
                  {busy ? <span className="spinner dark" /> : null} Upload a different policy
                </button>
              )}
            </div>
          </div>
          {error && (
                <div className="error">
                  {error}
                  {errorDetail && <div className="error-detail">Technical detail: {errorDetail}</div>}
                </div>
              )}
          <nav className="tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.key} role="tab" className="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}>
                {t.label}
              </button>
            ))}
          </nav>
          {tab === "policy" && <PolicyView policy={policy} />}
          {tab === "estimate" && <Estimator policy={policy} />}
          {tab === "ask" && <Ask policy={policy} getPdf={getPdf} ai={ai} />}
          {tab === "appeal" && <Appeal policy={policy} />}
        </main>
      )}

      <footer>
        <div className="wrap">
          <span>Claim Cleared explains what your policy says. It isn&apos;t legal, medical or financial advice, and it isn&apos;t affiliated with any insurer or IRDAI.</span>
          <span>Built by Sai Pranav Bhagavatula</span>
        </div>
      </footer>
    </>
  );
}
