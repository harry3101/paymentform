"use client";

import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "./hooks";

/**
 * Neon dot + ring cursor. Disabled on touch / reduced motion.
 */
export default function CustomCursor() {
  const [pos, setPos] = useState({ x: -100, y: -100 });
  const [hover, setHover] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const fine = window.matchMedia("(pointer: fine)").matches;
    const touch = "ontouchstart" in window;
    setEnabled(fine && !touch && !reduced);
  }, [reduced]);

  useEffect(() => {
    if (!enabled) return;
    document.documentElement.classList.add("cyber-cursor-on");
    const move = (e: MouseEvent) => setPos({ x: e.clientX, y: e.clientY });
    const over = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      setHover(
        Boolean(
          t?.closest(
            "a, button, [data-cursor='interactive'], input, textarea, select"
          )
        )
      );
    };
    window.addEventListener("mousemove", move, { passive: true });
    window.addEventListener("mouseover", over, { passive: true });
    return () => {
      document.documentElement.classList.remove("cyber-cursor-on");
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseover", over);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <>
      <div
        className="cyber-cursor-dot pointer-events-none fixed z-[200] h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#00f0ff]"
        style={{ left: pos.x, top: pos.y }}
      />
      <div
        className={`cyber-cursor-ring pointer-events-none fixed z-[200] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#a855f7]/70 transition-[width,height,opacity] duration-200 ${
          hover ? "h-12 w-12 opacity-90" : "h-7 w-7 opacity-60"
        }`}
        style={{ left: pos.x, top: pos.y }}
      />
    </>
  );
}
