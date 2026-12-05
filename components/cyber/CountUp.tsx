"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "./hooks";

type Props = {
  /** Numeric target; non-numeric strings render as-is after reveal */
  value: string;
  className?: string;
  durationMs?: number;
};

/**
 * Counts numeric values when scrolled into view (e.g. "2", "1290").
 * Mixed strings like "3–4h" fade in without counting.
 */
export default function CountUp({
  value,
  className = "",
  durationMs = 900,
}: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(value);
  const reduced = usePrefersReducedMotion();
  const numeric = /^\d+$/.test(value.replace(/,/g, ""));

  useEffect(() => {
    if (reduced || !numeric) {
      setDisplay(value);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const target = Number(value.replace(/,/g, ""));
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / durationMs);
          const eased = 1 - Math.pow(1 - t, 3);
          setDisplay(String(Math.round(target * eased)));
          if (t < 1) raf = requestAnimationFrame(tick);
          else setDisplay(value);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value, durationMs, reduced, numeric]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
}
