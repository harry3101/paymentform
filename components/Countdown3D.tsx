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
  return {
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
    expired: false,
  };
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

type Props = {
  closesAt: string;
};

/**
 * HackEPS-style 3D countdown model for remaining time until close.
 */
export default function Countdown3D({ closesAt }: Props) {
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
      <div className="countdown-3d mt-6 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-5 py-4 text-center">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-rose-200/80">
          Hackathon window
        </p>
        <p className="mt-1 font-display text-lg font-bold text-white">
          Registration closed
        </p>
        <p className="mt-1 text-xs text-white/55">Ended {closingLabel}</p>
      </div>
    );
  }

  const units = [
    { key: "days", label: "Days", value: pad(parts.days), hero: true },
    { key: "hours", label: "Hours", value: pad(parts.hours) },
    { key: "mins", label: "Mins", value: pad(parts.minutes) },
    { key: "secs", label: "Secs", value: pad(parts.seconds) },
  ];

  return (
    <div className="countdown-3d mt-6 w-full max-w-xl">
      <p className="mb-3 text-center font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-neon-pink/90">
        Remaining until close
      </p>
      <p className="mb-4 text-center text-xs text-white/45">
        Closes {closingLabel}
      </p>

      <div className="countdown-3d__stage">
        <div className="countdown-3d__floor" aria-hidden />

        <div className="countdown-3d__row">
          {units.map((unit, index) => (
            <div
              key={unit.key}
              className={`countdown-3d__block ${unit.hero ? "countdown-3d__block--hero" : ""}`}
              style={{ animationDelay: `${index * 0.08}s` }}
            >
              <div className="countdown-3d__cube">
                <div className="countdown-3d__face countdown-3d__face--front">
                  <span className="countdown-3d__value">{unit.value}</span>
                  <span className="countdown-3d__label">{unit.label}</span>
                </div>
                <div className="countdown-3d__face countdown-3d__face--top" />
                <div className="countdown-3d__face countdown-3d__face--side" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
