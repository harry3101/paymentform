"use client";

import Link from "next/link";
import CountUp from "@/components/cyber/CountUp";
import NeonButton from "@/components/cyber/NeonButton";
import ScrambleText from "@/components/cyber/ScrambleText";
import TiltCard from "@/components/cyber/TiltCard";

const stats = [
  { value: "2", label: "Event Days" },
  { value: "2", label: "Phases" },
  { value: "3–4h", label: "Workshop" },
  { value: "2h", label: "Hackathon" },
];

export default function HomeHero() {
  return (
    <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-24 pt-4 text-center sm:px-6 sm:pt-6">
      <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#39ff14]/35 bg-[#39ff14]/10 px-3 py-1.5 font-mono text-[11px] font-semibold text-[#39ff14]">
        <span className="relative flex h-2 w-2">
          <span className="absolute inset-0 animate-ping rounded-full bg-[#39ff14]/70" />
          <span className="relative h-2 w-2 rounded-full bg-[#39ff14]" />
        </span>
        REGISTRATION OPEN
      </div>

      <ScrambleText
        as="h1"
        text="The ultimate platform for students to learn SOC skills, investigate threats, and compete in a live arena."
        className="max-w-3xl font-display text-3xl font-black leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-[3.25rem]"
        scrambleOnView={false}
        glitchOnHover
        speed={20}
      />

      <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
        <NeonButton
          href="/register"
          className="bg-[#6a1b9a] text-white"
          style={{ backgroundColor: "#6a1b9a" }}
        >
          Registration
        </NeonButton>
        <Link
          href="#prizes"
          data-cursor="interactive"
          className="inline-flex flex-1 items-center justify-center rounded-full border border-[#39ff14]/40 bg-[#0d2a1c]/80 px-8 py-3.5 text-base font-bold text-white transition hover:bg-[#123525] sm:flex-none"
        >
          Prize Pool
        </Link>
      </div>

      <div className="mt-12 grid w-full max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {stats.map((s) => (
          <TiltCard
            key={s.label}
            className="rounded-2xl border border-white/10 bg-black/40 px-3 py-4 backdrop-blur-md"
          >
            <p className="font-display text-2xl font-black text-white sm:text-3xl">
              <CountUp value={s.value} />
            </p>
            <p className="mt-1 text-xs text-white/45 sm:text-sm">{s.label}</p>
          </TiltCard>
        ))}
      </div>
    </div>
  );
}
