"use client";
import { useState } from "react";
import type { PolicyFacts } from "@/lib/types";
import { shareText, whatsappUrl } from "@/lib/share";

/** Send the key facts to family on WhatsApp, copy them, or print the hospital card. */
export default function ShareActions({ policy, compact = false }: { policy: PolicyFacts; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const text = () => shareText(policy, typeof window !== "undefined" ? window.location.origin : "https://claim-cleared.vercel.app");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.prompt("Copy this message:", text());
    }
  };

  return (
    <div className={`share ${compact ? "compact" : ""}`}>
      <a className="btn whatsapp small" href={whatsappUrl(text())} target="_blank" rel="noopener noreferrer">
        Send to family on WhatsApp
      </a>
      <button className="btn ghost small" onClick={copy}>{copied ? "Copied" : "Copy message"}</button>
      <button className="btn ghost small" onClick={() => window.print()}>Print hospital card</button>
    </div>
  );
}
