"use client";

import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import type { ReactNode, MouseEvent } from "react";
import { usePrefersReducedMotion } from "./hooks";

type Props = {
  children: ReactNode;
  className?: string;
};

/**
 * Glass card with animated gradient border + light 3D tilt on hover.
 */
export default function TiltCard({ children, className = "" }: Props) {
  const reduced = usePrefersReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 180, damping: 18 });
  const sy = useSpring(my, { stiffness: 180, damping: 18 });
  const rotateX = useTransform(sy, [-50, 50], [7, -7]);
  const rotateY = useTransform(sx, [-50, 50], [-8, 8]);

  function onMove(e: MouseEvent<HTMLDivElement>) {
    if (reduced) return;
    const r = e.currentTarget.getBoundingClientRect();
    mx.set(e.clientX - (r.left + r.width / 2));
    my.set(e.clientY - (r.top + r.height / 2));
  }

  return (
    <motion.div
      className={`cyber-tilt gradient-border-cyber relative ${className}`}
      style={reduced ? undefined : { rotateX, rotateY, transformPerspective: 800 }}
      onMouseMove={onMove}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      data-cursor="interactive"
    >
      {children}
    </motion.div>
  );
}
