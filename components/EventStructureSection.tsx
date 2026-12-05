"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import SpacedHeading from "@/components/SpacedHeading";

const phase1 = [
  "Introduction to the cybersecurity industry and its career opportunities.",
  "Understanding SOC operations and the responsibilities of a SOC Analyst.",
  "Live demonstrations of industry-relevant cybersecurity and SIEM tools.",
  "Hands-on practical sessions covering security monitoring, alert analysis, and threat investigation.",
];

const phase2 = [
  "A practical, time-bound cybersecurity competition.",
  "Participants investigate simulated security incidents and suspicious activities.",
  "Hands-on challenges involving threat detection, log analysis, alert investigation, and incident response.",
  "Evaluation based on participants' technical skills, investigation approach, and problem-solving abilities.",
];

function TerminalBullets({
  items,
  active,
  bulletClass,
}: {
  items: string[];
  active: boolean;
  bulletClass: string;
}) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!active) {
      setCount(0);
      return;
    }
    setCount(0);
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setCount(i);
      if (i >= items.length) clearInterval(id);
    }, 380);
    return () => clearInterval(id);
  }, [active, items.length]);

  return (
    <ul className="mt-6 space-y-3">
      {items.slice(0, count).map((item) => (
        <li
          key={item}
          className="flex gap-3 text-[15px] leading-relaxed text-white/75 animate-[fade-up_0.35s_ease-out]"
        >
          <span
            className={`mt-2 h-1.5 w-1.5 shrink-0 rounded-full ${bulletClass}`}
          />
          <span className="font-mono text-[13px] sm:text-[14px]">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function PhaseCard({
  side,
  label,
  title,
  duration,
  items,
  bulletClass,
}: {
  side: "left" | "right";
  label: string;
  title: string;
  duration: string;
  items: string[];
  bulletClass: string;
}) {
  const [inView, setInView] = useState(false);

  return (
    <motion.article
      initial={{ opacity: 0, x: side === "left" ? -48 : 48 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      onViewportEnter={() => setInView(true)}
      className="glass-card group relative overflow-hidden"
    >
      <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-white/45">
        {label}
      </p>
      <h3 className="mt-3 text-xl font-bold text-white sm:text-2xl">{title}</h3>
      <p className="mt-2 text-sm font-semibold text-white/50">{duration}</p>
      <TerminalBullets
        items={items}
        active={inView}
        bulletClass={bulletClass}
      />
    </motion.article>
  );
}

export default function EventStructureSection() {
  return (
    <section
      id="event-structure"
      className="relative z-10 mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
    >
      <div className="mt-4">
        <SpacedHeading text="Event Structure" wrap="brackets" />
      </div>

      <div className="relative mt-10 grid gap-6 lg:grid-cols-2">
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 hidden h-px w-[18%] -translate-x-1/2 -translate-y-1/2 bg-gradient-to-r from-[#a855f7] via-[#00f0ff] to-[#a855f7] opacity-60 lg:block"
          aria-hidden
        />
        <PhaseCard
          side="left"
          label="Day 1 · Phase 1"
          title="Cybersecurity Career Guidance & Hands-on Workshop"
          duration="3–4 Hours"
          items={phase1}
          bulletClass="bg-emerald-400/80"
        />
        <PhaseCard
          side="right"
          label="Day 2 · Phase 2"
          title="SOC Arena Hackathon"
          duration="2 Hours"
          items={phase2}
          bulletClass="bg-amber-400/80"
        />
      </div>
    </section>
  );
}
