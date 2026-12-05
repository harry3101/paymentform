"use client";

import { useEffect, useState } from "react";
import { LEVEL_COLOR, nextSocLog, stamp, type SocLevel } from "./socLogs";
import { usePageVisibility, usePrefersReducedMotion } from "./hooks";

type Line = {
  id: number;
  ts: string;
  level: SocLevel;
  message: string;
  typed: string;
};

type Props = {
  side?: "left" | "right";
  maxLines?: number;
  intervalMs?: number;
  typeSpeedMs?: number;
  className?: string;
};

let seq = 1;

/**
 * Layer B — live SOC log stream on screen edges (hidden <768px).
 */
export default function LogStream({
  side = "left",
  maxLines = 12,
  intervalMs = 1700,
  typeSpeedMs = 16,
  className = "",
}: Props) {
  const [lines, setLines] = useState<Line[]>([]);
  const visible = usePageVisibility();
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (!visible) return;

    if (reduced) {
      setLines(
        Array.from({ length: 5 }, () => {
          const f = nextSocLog();
          return {
            id: seq++,
            ts: stamp(),
            level: f.level,
            message: f.message,
            typed: f.message,
          };
        })
      );
      return;
    }

    let spawnTimer: ReturnType<typeof setTimeout> | undefined;
    let typeTimer: ReturnType<typeof setInterval> | undefined;

    const spawn = () => {
      const fake = nextSocLog();
      const id = seq++;
      const full = fake.message;
      setLines((prev) =>
        [
          ...prev,
          { id, ts: stamp(), level: fake.level, message: full, typed: "" },
        ].slice(-maxLines)
      );

      let i = 0;
      clearInterval(typeTimer);
      typeTimer = setInterval(() => {
        i += 1;
        setLines((prev) =>
          prev.map((l) =>
            l.id === id ? { ...l, typed: full.slice(0, i) } : l
          )
        );
        if (i >= full.length) clearInterval(typeTimer);
      }, typeSpeedMs);

      spawnTimer = setTimeout(
        spawn,
        intervalMs * (0.65 + Math.random() * 0.75)
      );
    };

    spawnTimer = setTimeout(spawn, 500);
    return () => {
      clearTimeout(spawnTimer);
      clearInterval(typeTimer);
    };
  }, [visible, reduced, maxLines, intervalMs, typeSpeedMs]);

  return (
    <div
      aria-hidden
      className={`cyber-log-stream pointer-events-none fixed top-0 z-[1] hidden h-full w-[min(26vw,260px)] overflow-hidden font-mono text-[10px] leading-[1.55] md:block lg:text-[11px] ${
        side === "left" ? "left-0 pl-2" : "right-0 pr-2 text-right"
      } ${className}`}
    >
      <div className="cyber-log-mask flex h-full flex-col justify-end gap-1 py-10">
        {lines.map((line) => (
          <div
            key={line.id}
            className={`whitespace-nowrap opacity-65 ${
              side === "right" ? "flex flex-row-reverse gap-2" : "flex gap-2"
            }`}
          >
            <span className="shrink-0 text-white/25">[{line.ts}]</span>
            <span
              className="w-11 shrink-0 font-semibold"
              style={{ color: LEVEL_COLOR[line.level] }}
            >
              {line.level}
            </span>
            <span className="min-w-0 truncate text-white/40">{line.typed}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
