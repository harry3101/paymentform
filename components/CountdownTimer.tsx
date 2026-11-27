"use client";

import { useEffect, useMemo, useState } from "react";

type Parts = {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
};

function splitRemaining(closesAt: string, now: number): Parts {
  const end = new Date(closesAt).getTime();
  const diff = end - now;
  if (!Number.isFinite(end) || diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { days, hours, minutes, seconds, expired: false };
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

type Props = {
  closesAt: string;
  label?: string;
  compact?: boolean;
  textColor?: string;
};

export default function CountdownTimer({
  closesAt,
  label = "Closes in",
  compact = false,
  textColor,
}: Props) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parts = useMemo(() => splitRemaining(closesAt, now), [closesAt, now]);
  const closingLabel = useMemo(() => {
    try {
      return new Date(closesAt).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return closesAt;
    }
  }, [closesAt]);

  if (parts.expired) {
    return (
      <div
        className={
          compact
            ? "mt-3 rounded-xl border border-white/15 bg-black/25 px-3 py-2 text-sm"
            : "mt-5 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3"
        }
        style={textColor ? { color: textColor } : undefined}
      >
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">
          Registration window
        </p>
        <p className="mt-1 font-display text-base font-bold">
          Early bird registration closed
        </p>
        <p className="mt-1 text-xs opacity-75">Ended {closingLabel}</p>
      </div>
    );
  }

  const cells = [
    { label: "Days", value: pad(parts.days) },
    { label: "Hours", value: pad(parts.hours) },
    { label: "Mins", value: pad(parts.minutes) },
    { label: "Secs", value: pad(parts.seconds) },
  ];

  return (
    <div
      className={
        compact
          ? "mt-3"
          : "mt-5 rounded-2xl border border-white/10 bg-black/35 p-4 shadow-glow-sm backdrop-blur"
      }
      style={textColor ? { color: textColor } : undefined}
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] opacity-80">
            {label}
          </p>
          <p className="mt-1 text-xs opacity-70">Closes {closingLabel}</p>
        </div>
      </div>
      <div
        className={
          compact
            ? "mt-2 grid grid-cols-4 gap-1.5"
            : "mt-3 grid grid-cols-4 gap-2 sm:gap-3"
        }
      >
        {cells.map((cell) => (
          <div
            key={cell.label}
            className={
              compact
                ? "rounded-lg border border-white/15 bg-black/30 px-1.5 py-2 text-center"
                : "rounded-xl border border-neon-purple/35 bg-[#12061f]/80 px-2 py-3 text-center shadow-glow-sm"
            }
          >
            <p
              className={
                compact
                  ? "font-display text-lg font-black tabular-nums"
                  : "font-display text-2xl font-black tabular-nums text-white sm:text-3xl"
              }
            >
              {cell.value}
            </p>
            <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider opacity-60">
              {cell.label}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
