"use client";

import { useMousePosition, usePrefersReducedMotion } from "./hooks";

type Props = {
  className?: string;
};

/**
 * Layer C — perspective grid, scanline, CRT flicker, mouse violet glow.
 */
export default function CyberGrid({ className = "" }: Props) {
  const mouse = useMousePosition();
  const reduced = usePrefersReducedMotion();

  return (
    <div
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${className}`}
    >
      <div
        className="absolute inset-0 opacity-[0.08]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(168,85,247,0.45) 1px, transparent 1px), linear-gradient(90deg, rgba(0,240,255,0.3) 1px, transparent 1px)",
          backgroundSize: "52px 52px",
          transform: "perspective(600px) rotateX(52deg) scale(1.35)",
          transformOrigin: "center 120%",
        }}
      />

      {!reduced ? (
        <div className="cyber-scan-sweep absolute inset-x-0 h-20 bg-gradient-to-b from-transparent via-[#00f0ff]/12 to-transparent" />
      ) : null}

      <div className="cyber-crt absolute inset-0 opacity-35" />

      <div
        className="absolute h-[40vmin] w-[40vmin] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{
          left: `${mouse.x * 100}%`,
          top: `${mouse.y * 100}%`,
          background:
            "radial-gradient(circle, rgba(168,85,247,0.18) 0%, transparent 70%)",
          opacity: reduced ? 0.35 : 1,
        }}
      />

      {/* Keep hero copy readable */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_10%,rgba(0,0,0,0.45)_75%,rgba(0,0,0,0.72)_100%)]" />
    </div>
  );
}
