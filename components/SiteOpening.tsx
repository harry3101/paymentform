"use client";

import { useEffect, useState } from "react";

type Phase = "idle" | "opening" | "done";

/**
 * Robot mouth open → landing page reveal.
 * Shows on every page refresh (no localStorage skip).
 */
export default function SiteOpening() {
  const [phase, setPhase] = useState<Phase>("idle");

  useEffect(() => {
    if (phase === "idle" || phase === "opening") {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [phase]);

  useEffect(() => {
    if (phase !== "idle") return;
    const t = window.setTimeout(() => openMouth(), 1600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function openMouth() {
    setPhase((current) => {
      if (current !== "idle") return current;
      window.setTimeout(() => setPhase("done"), 2100);
      return "opening";
    });
  }

  if (phase === "done") return null;

  const opening = phase === "opening";

  return (
    <div
      className={`robot-gate fixed inset-0 z-[100] ${opening ? "robot-gate--open" : ""}`}
      role="dialog"
      aria-label="SOC Arena opening"
      aria-modal="true"
    >
      <div className="robot-gate__world pointer-events-none absolute inset-0 bg-[radial-gradient(800px_480px_at_50%_45%,rgba(124,58,237,0.4),transparent_60%)]" />

      <div className="robot-gate__jaw robot-gate__jaw--top">
        <div className="robot-gate__panel">
          <div className="robot-gate__eyes">
            <span className="robot-gate__eye" />
            <span className="robot-gate__eye" />
          </div>
          <p className="robot-gate__brand font-display text-xl font-black tracking-tight text-white sm:text-2xl">
            SOC Arena
          </p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.2em] text-white/45">
            Cybersecurity event
          </p>
        </div>
        <div className="robot-gate__teeth robot-gate__teeth--top" aria-hidden>
          {Array.from({ length: 9 }).map((_, i) => (
            <span key={i} />
          ))}
        </div>
      </div>

      <div className="robot-gate__jaw robot-gate__jaw--bottom">
        <div className="robot-gate__teeth robot-gate__teeth--bottom" aria-hidden>
          {Array.from({ length: 9 }).map((_, i) => (
            <span key={i} />
          ))}
        </div>
        <div className="robot-gate__panel robot-gate__panel--bottom">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-neon-pink">
            Mouth opening…
          </p>
          <button
            type="button"
            onClick={openMouth}
            className="mt-4 rounded-full border border-neon-purple/50 bg-neon-deep px-7 py-3 text-sm font-bold text-white shadow-glow-sm transition hover:bg-neon-violet"
            disabled={opening}
          >
            {opening ? "Entering…" : "Open & enter"}
          </button>
        </div>
      </div>

      <div className="robot-gate__slit" aria-hidden>
        <span className="robot-gate__glow" />
      </div>
    </div>
  );
}
