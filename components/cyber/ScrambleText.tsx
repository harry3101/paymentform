"use client";

import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "./hooks";

type Props = {
  text: string;
  className?: string;
  speed?: number;
  scrambleOnView?: boolean;
  as?: "h1" | "h2" | "h3" | "p" | "span";
  glitchOnHover?: boolean;
};

const GLYPHS = "01アイウエオ#$%<>/\\ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Decrypt / scramble-to-reveal text. Optional hover glitch.
 */
export default function ScrambleText({
  text,
  className = "",
  speed = 26,
  scrambleOnView = true,
  as: Tag = "span",
  glitchOnHover = false,
}: Props) {
  const [display, setDisplay] = useState(text);
  const [hoverGlitch, setHoverGlitch] = useState(false);
  const ref = useRef<HTMLElement | null>(null);
  const started = useRef(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (reduced) {
      setDisplay(text);
      return;
    }

    const run = () => {
      if (started.current) return;
      started.current = true;
      let frame = 0;
      const total = text.length;
      const id = window.setInterval(() => {
        frame += 1;
        const revealed = Math.min(total, Math.floor(frame / 1.1));
        setDisplay(
          text
            .split("")
            .map((ch, i) => {
              if (ch === " " || ch === "\n") return ch;
              if (i < revealed) return text[i];
              return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
            })
            .join("")
        );
        if (revealed >= total) {
          clearInterval(id);
          setDisplay(text);
        }
      }, speed);
      return () => clearInterval(id);
    };

    if (!scrambleOnView) return run();

    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run();
          io.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [text, speed, scrambleOnView, reduced]);

  return (
    <Tag
      ref={ref as never}
      className={`${className} ${hoverGlitch ? "cyber-hover-glitch" : ""}`}
      onMouseEnter={() => glitchOnHover && !reduced && setHoverGlitch(true)}
      onMouseLeave={() => setHoverGlitch(false)}
    >
      {display}
    </Tag>
  );
}
