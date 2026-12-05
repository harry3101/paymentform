"use client";

import { motion } from "framer-motion";
import CountUp from "@/components/cyber/CountUp";
import ScrambleText from "@/components/cyber/ScrambleText";

const prizes = [
  { place: "2nd", amount: 774, order: 1, glow: false },
  { place: "1st", amount: 1290, order: 2, glow: true },
  { place: "3rd", amount: 464, order: 0, glow: false },
];

/** Desktop podium order 2nd · 1st · 3rd; mobile stacks 1st first via CSS order */
export default function PrizePoolSection() {
  return (
    <section
      id="prizes"
      className="relative z-10 mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8"
    >
      <ScrambleText
        as="h2"
        text="Prize Pool"
        className="mt-3 font-display text-3xl font-black tracking-tight text-white sm:text-4xl"
      />

      <div className="mt-10 grid gap-4 sm:grid-cols-3">
        {prizes.map((prize) => (
          <motion.div
            key={prize.place}
            initial={{ opacity: 0, y: 36 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{
              delay: prize.order * 0.14,
              duration: 0.55,
              ease: [0.22, 1, 0.36, 1],
            }}
            className={`glass-card relative overflow-hidden text-center ${
              prize.glow ? "prize-card--champion" : ""
            }`}
            style={{ order: prize.place === "1st" ? -1 : undefined }}
            data-cursor="interactive"
          >
            <div className="prize-shine pointer-events-none absolute inset-0" />
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-mist-400">
              {prize.place} Prize
            </p>
            <p className="mt-3 font-display text-4xl font-black text-white">
              ₹
              <CountUp value={String(prize.amount)} />
            </p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
