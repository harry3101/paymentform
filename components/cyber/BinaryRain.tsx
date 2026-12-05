"use client";

import { useEffect, useRef } from "react";
import {
  useLowPower,
  usePageVisibility,
  usePrefersReducedMotion,
} from "./hooks";

type Props = {
  density?: number;
  speed?: number;
  opacity?: number;
  /** Head neon + trail cyan/violet */
  colors?: { head: string; trail: string };
  className?: string;
};

/**
 * Layer A — violet→cyan binary/hex rain on canvas.
 * Caps FPS on mobile; pauses when tab hidden / reduced motion.
 */
export default function BinaryRain({
  density = 0.75,
  speed = 1,
  opacity = 0.18,
  colors = { head: "#a855f7", trail: "#00f0ff" },
  className = "",
}: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const visible = usePageVisibility();
  const reduced = usePrefersReducedMotion();
  const lowPower = useLowPower();

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || reduced) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let raf = 0;
    let last = 0;
    const targetFps = lowPower ? 30 : 60;
    const frameMs = 1000 / targetFps;
    const glyphs = "01ABCDEF";
    const fontSize = lowPower ? 16 : 14;

    let w = 0;
    let h = 0;
    let cols = 0;
    let drops: number[] = [];
    let speeds: number[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1 : 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const dens = lowPower ? density * 0.55 : density;
      cols = Math.max(6, Math.floor((w / fontSize) * dens));
      drops = Array.from({ length: cols }, () => Math.random() * -50);
      speeds = Array.from(
        { length: cols },
        () => (0.3 + Math.random() * 0.95) * speed
      );
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      if (t - last < frameMs) return;
      last = t;

      ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
      ctx.fillRect(0, 0, w, h);
      ctx.font = `${fontSize}px var(--font-jetbrains), monospace`;
      ctx.textBaseline = "top";

      for (let i = 0; i < cols; i++) {
        const x = i * fontSize;
        const y = drops[i] * fontSize;
        const ch = glyphs[Math.floor(Math.random() * glyphs.length)];

        ctx.globalAlpha = opacity + 0.12;
        ctx.fillStyle = colors.head;
        ctx.fillText(ch, x, y);

        ctx.globalAlpha = opacity * 0.5;
        ctx.fillStyle = colors.trail;
        ctx.fillText(
          glyphs[Math.floor(Math.random() * glyphs.length)],
          x,
          y - fontSize
        );

        if (y > h && Math.random() > 0.975) drops[i] = Math.random() * -24;
        else drops[i] += speeds[i];
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [
    visible,
    reduced,
    lowPower,
    density,
    speed,
    opacity,
    colors.head,
    colors.trail,
  ]);

  if (reduced) return null;

  return (
    <canvas
      ref={ref}
      aria-hidden
      className={`pointer-events-none fixed inset-0 z-0 ${className}`}
      style={{ opacity }}
    />
  );
}
