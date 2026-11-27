"use client";

import Link from "next/link";

/**
 * Corner hanging badge (HackEPS / MLH-style trust ribbon).
 * Uses existing SOC Arena palette — does not replace page branding.
 */
export default function HangingEventBadge() {
  return (
    <Link
      href="/register"
      className="hanging-badge group fixed left-3 top-0 z-[70] w-[42px] outline-none sm:left-4 sm:w-[52px] lg:left-5 lg:w-[64px]"
      aria-label="SOC Arena — open registration"
    >
      <span className="hanging-badge__ribbon relative block overflow-hidden rounded-b-md border border-neon-purple/50 bg-gradient-to-b from-neon-deep to-[#3b0764] px-1 pb-4 pt-2 shadow-glow-sm transition group-hover:brightness-110">
        <span className="block text-center font-mono text-[8px] font-bold uppercase leading-tight tracking-wide text-white sm:text-[9px] lg:text-[10px]">
          SOC
          <br />
          Arena
          <br />
          <span className="mt-1 inline-block text-neon-pink">Open</span>
        </span>
        <span
          className="hanging-badge__notch absolute bottom-0 left-1/2 h-3 w-3 -translate-x-1/2 translate-y-1/2 rotate-45 border-b border-r border-neon-purple/50 bg-[#3b0764]"
          aria-hidden
        />
      </span>
    </Link>
  );
}
