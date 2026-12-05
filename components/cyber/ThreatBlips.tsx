"use client";

import { useEffect, useState } from "react";
import { useLowPower, usePageVisibility, usePrefersReducedMotion } from "./hooks";

type Blip = {
  id: number;
  x: number;
  y: number;
  phase: "threat" | "contained";
};

/**
 * Occasional red "threat" pings that flip to green "contained".
 */
export default function ThreatBlips() {
  const [blips, setBlips] = useState<Blip[]>([]);
  const visible = usePageVisibility();
  const reduced = usePrefersReducedMotion();
  const lowPower = useLowPower();

  useEffect(() => {
    if (!visible || reduced) return;
    let timer: ReturnType<typeof setTimeout>;
    let id = 1;

    const schedule = () => {
      const delay = (lowPower ? 9000 : 5500) * (0.7 + Math.random());
      timer = setTimeout(() => {
        const blipId = id++;
        const x = 12 + Math.random() * 76;
        const y = 18 + Math.random() * 64;
        setBlips((b) => [...b, { id: blipId, x, y, phase: "threat" }]);
        window.setTimeout(() => {
          setBlips((b) =>
            b.map((p) =>
              p.id === blipId ? { ...p, phase: "contained" } : p
            )
          );
        }, 900);
        window.setTimeout(() => {
          setBlips((b) => b.filter((p) => p.id !== blipId));
        }, 2200);
        schedule();
      }, delay);
    };

    schedule();
    return () => clearTimeout(timer);
  }, [visible, reduced, lowPower]);

  if (reduced) return null;

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[2]">
      {blips.map((b) => (
        <span
          key={b.id}
          className={`threat-blip absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${
            b.phase === "threat" ? "threat-blip--alert" : "threat-blip--ok"
          }`}
          style={{ left: `${b.x}%`, top: `${b.y}%` }}
        />
      ))}
    </div>
  );
}
