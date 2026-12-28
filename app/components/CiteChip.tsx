"use client";
import { useEffect, useRef, useState } from "react";
import type { Cite } from "@/lib/types";

export default function CiteChip({ cite }: { cite?: Cite }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  if (!cite) return null;
  return (
    <span className="cite" ref={ref}>
      <button className="cite-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        §{cite.section}
        {cite.page ? ` · p.${cite.page}` : ""}
      </button>
      {open && (
        <span className="cite-pop" role="tooltip">
          <b>
            Section {cite.section}
            {cite.page ? `, page ${cite.page}` : ""}
          </b>
          <q>{cite.quote}</q>
        </span>
      )}
    </span>
  );
}
