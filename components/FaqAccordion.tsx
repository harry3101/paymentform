"use client";

import { useState } from "react";
import SpacedHeading from "./SpacedHeading";

const faqs = [
  {
    q: "What is SOC Arena?",
    a: "SOC Arena is a two-day cybersecurity program with a career guidance workshop on Day 1 and a hands-on SOC Arena Hackathon on Day 2.",
  },
  {
    q: "What happens on Day 1?",
    a: "Phase 1 is a 3–4 hour Cybersecurity Career Guidance & Hands-on Workshop covering industry careers, SOC operations, SIEM tools, and practical security monitoring.",
  },
  {
    q: "What happens on Day 2?",
    a: "Phase 2 is a 2-hour SOC Arena Hackathon where participants investigate simulated incidents through threat detection, log analysis, and incident response challenges.",
  },
  {
    q: "Who can register?",
    a: "Students interested in cybersecurity careers and hands-on SOC skills can register through the Registration page and complete the participation fee payment.",
  },
  {
    q: "What are the prizes?",
    a: "1st Prize: ₹1,290 · 2nd Prize: ₹774 · 3rd Prize: ₹464. Evaluation is based on technical skills, investigation approach, and problem-solving.",
  },
  {
    q: "How do I pay the participation fee?",
    a: "Click Registration, fill the student form, and pay securely via Razorpay (UPI / cards / wallets). Submit unlocks only after payment confirmation.",
  },
];

export default function FaqAccordion() {
  const [open, setOpen] = useState(0);

  return (
    <section id="faqs" className="relative mx-auto w-full max-w-3xl px-4 py-24 sm:px-6">
      <div className="text-center">
        <p className="section-kicker">// FAQS</p>
        <div className="mt-4">
          <SpacedHeading text="Frequently Asked Questions" wrap="colons" />
        </div>
        <p className="mx-auto mt-4 max-w-xl text-[15px] text-white/50">
          Keep scrolling — find everything you need to know about SOC Arena.
        </p>
      </div>

      <div className="mt-12 space-y-3">
        {faqs.map((item, index) => {
          const isOpen = open === index;
          return (
            <div
              key={item.q}
              className="overflow-hidden rounded-2xl border border-neon-purple/35 bg-[#12061f]/90 shadow-glow-sm backdrop-blur"
            >
              <button
                type="button"
                className="flex w-full items-center gap-3 px-4 py-4 text-left sm:px-5"
                onClick={() => setOpen(isOpen ? -1 : index)}
                aria-expanded={isOpen}
              >
                <span className="font-mono text-sm font-bold text-mist-400">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="flex-1 text-[15px] font-semibold text-white sm:text-base">
                  {item.q}
                </span>
                <span
                  className={`text-xl font-light text-neon-purple transition ${
                    isOpen ? "rotate-45" : ""
                  }`}
                >
                  +
                </span>
              </button>
              <div
                className={`grid transition-[grid-template-rows] duration-300 ${
                  isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                }`}
              >
                <div className="overflow-hidden">
                  <p className="border-t border-white/10 px-4 pb-4 pt-3 text-[14px] leading-relaxed text-white/60 sm:px-5">
                    {item.a}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
