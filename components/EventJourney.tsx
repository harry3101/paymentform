"use client";

import { useEffect, useRef, useState } from "react";
import SpacedHeading from "./SpacedHeading";

const milestones = [
  {
    day: "Day 1",
    title: "Career Guidance & Workshop",
    desc: "Cybersecurity Career Guidance & Hands-on Workshop (3–4 Hours).",
  },
  {
    day: "Day 1",
    title: "SOC & SIEM Training",
    desc: "Live demos of industry tools with security monitoring and alert analysis practice.",
  },
  {
    day: "Day 2",
    title: "SOC Arena Hackathon",
    desc: "Time-bound competition investigating simulated security incidents (2 Hours).",
  },
  {
    day: "Day 2",
    title: "Threat Investigation",
    desc: "Hands-on challenges in detection, log analysis, alert investigation, and response.",
  },
  {
    day: "Finale",
    title: "Evaluation & Prizes",
    desc: "Judged on technical skill, investigation approach, and problem-solving. Top 3 win prizes.",
  },
];

export default function EventJourney() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisible(true);
      },
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section id="event-journey" className="relative mx-auto w-full max-w-3xl px-4 py-24 sm:px-6">
      <div className="text-center">
        <p className="section-kicker">// TIMELINE</p>
        <div className="mt-4">
          <SpacedHeading text="Event Journey" accentWord="Journey" wrap="guillemets" />
        </div>
        <p className="mx-auto mt-4 max-w-xl text-[15px] text-white/50">
          Every milestone is carefully planned to create an immersive innovation
          experience.
        </p>
      </div>

      <div ref={ref} className="relative mt-16">
        <div className="absolute bottom-2 left-[11px] top-2 w-px bg-gradient-to-b from-neon-purple via-neon-magenta/60 to-transparent sm:left-[15px]" />

        <ol className="space-y-10">
          {milestones.map((item, index) => (
            <li
              key={item.title}
              className={`relative pl-12 transition duration-700 sm:pl-14 ${
                visible ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
              }`}
              style={{ transitionDelay: `${index * 120}ms` }}
            >
              <span className="absolute left-0 top-1.5 flex h-6 w-6 items-center justify-center sm:h-8 sm:w-8">
                <span className="absolute inset-0 rounded-full bg-neon-purple/30 blur-md" />
                <span className="relative h-3 w-3 rounded-full bg-neon-purple shadow-glow sm:h-3.5 sm:w-3.5" />
              </span>

              <div className="mb-3 inline-flex rounded-full border border-neon-purple/40 bg-neon-purple/10 px-3 py-1 font-mono text-xs font-semibold text-mist-400 shadow-glow-sm">
                [ {item.day} ]
              </div>
              <h3 className="text-xl font-bold text-white sm:text-2xl">{item.title}</h3>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white/55">
                {item.desc}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
