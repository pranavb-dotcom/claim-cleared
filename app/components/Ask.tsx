"use client";
import { useEffect, useRef, useState } from "react";
import type { PolicyFacts } from "@/lib/types";
import { DEMO_ANSWERS, SAMPLE_POLICY } from "@/lib/sample-policy";
import CiteChip from "./CiteChip";

type Msg = { role: "user" | "assistant"; content: string; cites?: string[] };

const GENERIC = [
  "Is cataract surgery covered, and how much?",
  "What happens if I take a costlier room?",
  "When will my pre-existing diabetes be covered?",
  "Are consumables like gloves and PPE kits paid?",
];

export default function Ask({ policy, getDocs, ai }: { policy: PolicyFacts; getDocs: () => Promise<File[] | null>; ai: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const demoOnly = !ai;
  const suggestions = policy.meta.isDemo ? DEMO_ANSWERS.map((d) => d.q) : GENERIC;

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [msgs, busy]);

  const citeFor = (section: string) => {
    const all = Object.values(SAMPLE_POLICY).filter((v) => v && typeof v === "object" && "cite" in v) as { cite?: { section: string; page?: number; quote: string } }[];
    return all.find((f) => f.cite?.section === section)?.cite;
  };

  async function send(q: string) {
    if (!q.trim() || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: q }];
    setMsgs(next);
    setText("");

    const canned = policy.meta.isDemo ? DEMO_ANSWERS.find((d) => d.q === q) : undefined;
    if (canned && demoOnly) {
      setMsgs([...next, { role: "assistant", content: canned.a, cites: canned.cites }]);
      return;
    }
    if (demoOnly) {
      setMsgs([...next, { role: "assistant", content: "This demo is running without an AI key, so it can only answer the suggested questions. With a key set up, you can ask anything about your own policy." }]);
      return;
    }
    setBusy(true);
    try {
      const docs = await getDocs();
      if (!docs) throw new Error("no-docs");
      const fd = new FormData();
      for (const f of docs) fd.append("file", f, f.name);
      fd.append("question", q);
      fd.append("facts", JSON.stringify(policy));
      fd.append("history", JSON.stringify(msgs.map(({ role, content }) => ({ role, content }))));
      const r = await fetch("/api/ask", { method: "POST", body: fd });
      const data = await r.json().catch(() => ({}));
      setMsgs([...next, { role: "assistant", content: data.answer ?? (data.error ? data.error + (data.detail ? `\n\nTechnical detail: ${data.detail}` : "") : "Something went wrong.") }]);
    } catch (e) {
      const noDocs = e instanceof Error && e.message === "no-docs";
      setMsgs([...next, { role: "assistant", content: noDocs ? "The policy file isn't available on this device any more. Please upload it again to ask questions." : "Couldn't reach the server. Please try again." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card chat">
      <div className="msgs">
        {msgs.length === 0 && (
          <div className="msg bot">
            Ask anything about this policy in plain English or Hindi. Every answer points to the clause it comes from, so you can check it.
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role === "user" ? "user" : "bot"}`}>
            {m.content}
            {m.cites && (
              <div className="refs">
                {m.cites.map((c) => (
                  <CiteChip key={c} cite={citeFor(c)} />
                ))}
              </div>
            )}
          </div>
        ))}
        {busy && <div className="typing">Reading your policy…</div>}
        <div ref={end} />
      </div>
      <div className="suggest">
        {suggestions
          .filter((q) => !msgs.some((m) => m.content === q))
          .map((q) => (
            <button key={q} onClick={() => send(q)}>
              {q}
            </button>
          ))}
      </div>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={demoOnly ? "Pick a question above (demo mode)" : "e.g. Is my father's hernia surgery covered?"} aria-label="Your question" />
        <button className="btn primary" disabled={busy || !text.trim()}>
          Ask
        </button>
      </form>
    </div>
  );
}
