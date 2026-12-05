"use client";

import Link from "next/link";
import {
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";

type Common = {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
};

type Props = Common &
  (
    | { href: string; onClick?: never }
    | { href?: never; onClick?: () => void; type?: "button" | "submit" }
  );

/**
 * Neon CTA — scan line on hover, binary burst on click.
 */
export default function NeonButton({
  children,
  className = "",
  style,
  ...rest
}: Props) {
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number }[]>(
    []
  );

  function burst(e: MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const id = Date.now();
    setRipples((r) => [
      ...r,
      { id, x: e.clientX - rect.left, y: e.clientY - rect.top },
    ]);
    window.setTimeout(
      () => setRipples((r) => r.filter((p) => p.id !== id)),
      650
    );
  }

  const cls = `cyber-neon-btn relative inline-flex items-center justify-center overflow-hidden rounded-full px-8 py-3.5 text-base font-bold transition ${className}`;

  const inner = (
    <>
      <span className="cyber-neon-btn__scan" aria-hidden />
      <span className="relative z-10">{children}</span>
      {ripples.map((r) => (
        <span
          key={r.id}
          className="cyber-neon-btn__ripple pointer-events-none absolute font-mono text-[9px] text-[#39ff14]/80"
          style={{ left: r.x, top: r.y }}
          aria-hidden
        >
          01001
        </span>
      ))}
    </>
  );

  if ("href" in rest && rest.href) {
    return (
      <Link
        href={rest.href}
        className={cls}
        style={style}
        onClick={burst}
        data-cursor="interactive"
      >
        {inner}
      </Link>
    );
  }

  return (
    <button
      type={("type" in rest && rest.type) || "button"}
      className={cls}
      style={style}
      data-cursor="interactive"
      onClick={(e) => {
        burst(e);
        if ("onClick" in rest) rest.onClick?.();
      }}
    >
      {inner}
    </button>
  );
}
