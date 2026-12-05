"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { usePrefersReducedMotion } from "./hooks";

/**
 * Route change overlay — RGB split + binary sweep decode.
 * Wrap app content; does not remount children (preserves form state).
 */
export default function GlitchTransition({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [flash, setFlash] = useState(false);
  const [ready, setReady] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready || reduced) return;
    setFlash(true);
    const t = window.setTimeout(() => setFlash(false), 520);
    return () => clearTimeout(t);
  }, [pathname, ready, reduced]);

  return (
    <>
      {children}
      {flash ? (
        <div
          className="cyber-route-glitch pointer-events-none fixed inset-0 z-[90]"
          aria-hidden
        >
          <div className="cyber-route-glitch__slice" />
          <div className="cyber-route-glitch__binary font-mono text-[10px] text-[#39ff14]/50">
            {Array.from({ length: 60 }).map((_, i) => (
              <span key={i}>{Math.random() > 0.5 ? "10110" : "01001"} </span>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}
