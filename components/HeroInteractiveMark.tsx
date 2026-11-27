"use client";

import { useState, type CSSProperties } from "react";

/**
 * Clickable hero mark — HackEPS dragon-click style interaction.
 * Triggers a short cyber "burst" without changing brand colors/text.
 */
export default function HeroInteractiveMark() {
  const [burst, setBurst] = useState(false);

  function onActivate() {
    setBurst(false);
    // restart animation
    requestAnimationFrame(() => setBurst(true));
    window.setTimeout(() => setBurst(false), 900);
  }

  return (
    <button
      type="button"
      onClick={onActivate}
      className="animate-float relative mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-neon-purple/40 bg-black/40 shadow-glow outline-none transition hover:scale-105 focus-visible:ring-2 focus-visible:ring-neon-purple/60"
      aria-label="SOC Arena — tap for a surprise"
    >
      <span className="font-mono text-3xl font-black text-neon-purple glow-text">
        {"{|}"}
      </span>
      {burst ? (
        <span className="hero-burst" aria-hidden>
          {Array.from({ length: 8 }).map((_, i) => (
            <span
              key={i}
              className="hero-burst__particle"
              style={{ "--i": i } as CSSProperties}
            />
          ))}
        </span>
      ) : null}
    </button>
  );
}
