import Link from "next/link";
import EarlyBirdOffer from "@/components/EarlyBirdOffer";
import EventJourney from "@/components/EventJourney";
import FaqAccordion from "@/components/FaqAccordion";
import HeroWaves from "@/components/HeroWaves";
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

const prizes = [
  { place: "1st", amount: "₹1,290" },
  { place: "2nd", amount: "₹774" },
  { place: "3rd", amount: "₹464" },
];

const stats = [
  { icon: "#", value: "2", label: "Event Days" },
  { icon: "%", value: "2", label: "Phases" },
  { icon: "*", value: "3–4h", label: "Workshop" },
  { icon: "₹", value: "2h", label: "Hackathon" },
];

export default function HomePage() {
  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-black">
      {/* ========== HERO (galxecode-style first screen) ========== */}
      <section className="relative flex min-h-dvh flex-col">
        <div className="relative z-20 mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6">
          <nav className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/45 px-4 py-3 shadow-glow-sm backdrop-blur-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-neon-purple/50 bg-[#14081f] shadow-glow-sm">
                <span className="text-sm font-black text-white">SA</span>
              </div>
              <span className="text-base font-bold tracking-wide text-white">
                SOC Arena
              </span>
            </div>
            <p className="hidden text-sm text-white/45 sm:block">
              Cybersecurity Presents
            </p>
            <Link
              href="/register"
              className="rounded-full border border-neon-purple/40 bg-neon-deep/80 px-4 py-2 text-sm font-bold text-white shadow-glow-sm transition hover:bg-neon-violet"
            >
              Registration
            </Link>
          </nav>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-28 pt-10 text-center sm:px-6">
          <div className="animate-float mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-neon-purple/40 bg-black/40 shadow-glow">
            <span className="font-mono text-3xl font-black text-neon-purple glow-text">
              {"{|}"}
            </span>
          </div>

          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-neon-purple/45 bg-black/50 px-4 py-2 shadow-glow-sm backdrop-blur">
            <span className="h-2 w-2 rounded-full bg-neon-magenta shadow-glow-sm" />
            <p className="text-sm text-white/80">
              Organised for{" "}
              <span className="font-semibold text-neon-purple">
                Student Cybersecurity Talent
              </span>
            </p>
          </div>

          <h1 className="animate-fade-up max-w-3xl font-display text-3xl font-black leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-[3.25rem]">
            The ultimate platform for students to learn SOC skills, investigate
            threats, and compete in a live arena.
          </h1>

          <div
            className="animate-fade-up mt-9 flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center"
            style={{ animationDelay: "120ms" }}
          >
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#5c1a2a] px-8 py-3.5 text-base font-bold text-white shadow-[0_0_24px_rgba(178,75,255,0.25)] transition hover:bg-[#7a2438]"
            >
              <span aria-hidden>🚀</span>
              Registration
            </Link>
            <a
              href="#event-structure"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-emerald-500/40 bg-[#0d2a1c] px-8 py-3.5 text-base font-bold text-white transition hover:bg-[#123525]"
            >
              Event Structure
            </a>
          </div>

          <div className="animate-fade-up mt-14 grid w-full max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
                <p className="font-mono text-neon-purple">{s.icon}</p>
                <p className="mt-1 font-display text-2xl font-black text-white sm:text-3xl">
                  {s.value}
                </p>
                <p className="mt-1 text-xs text-white/45 sm:text-sm">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        <HeroWaves />
      </section>

      <EarlyBirdOffer />

      {/* ========== EVENT STRUCTURE ========== */}
      <section
        id="event-structure"
        className="relative mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
      >
        <p className="section-kicker">// EVENT STRUCTURE</p>
        <div className="mt-4">
          <SpacedHeading text="Event Structure" wrap="brackets" />
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <article className="glass-card group relative overflow-hidden">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-neon-purple/20 blur-3xl" />
            <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-neon-magenta">
              Day 1 · Phase 1
            </p>
            <h3 className="mt-3 text-xl font-bold text-white sm:text-2xl">
              Cybersecurity Career Guidance &amp; Hands-on Workshop
            </h3>
            <p className="mt-2 text-sm font-semibold text-mist-400">3–4 Hours</p>
            <ul className="mt-6 space-y-3">
              {phase1.map((item) => (
                <li
                  key={item}
                  className="flex gap-3 text-[15px] leading-relaxed text-white/75"
                >
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-neon-purple shadow-glow-sm" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="glass-card group relative overflow-hidden">
            <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-fuchsia-500/15 blur-3xl" />
            <p className="font-mono text-xs font-bold uppercase tracking-[0.18em] text-neon-magenta">
              Day 2 · Phase 2
            </p>
            <h3 className="mt-3 text-xl font-bold text-white sm:text-2xl">
              SOC Arena Hackathon
            </h3>
            <p className="mt-2 text-sm font-semibold text-mist-400">2 Hours</p>
            <ul className="mt-6 space-y-3">
              {phase2.map((item) => (
                <li
                  key={item}
                  className="flex gap-3 text-[15px] leading-relaxed text-white/75"
                >
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-neon-magenta shadow-glow-sm" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </section>

      {/* ========== EVENT JOURNEY (galxecode timeline) ========== */}
      <EventJourney />

      {/* ========== PRIZES ========== */}
      <section
        id="prizes"
        className="relative mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <p className="section-kicker">// PRIZES</p>
        <h2 className="mt-3 font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
          Prize Pool
        </h2>
        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {prizes.map((prize) => (
            <div key={prize.place} className="glass-card text-center">
              <p className="text-sm font-semibold uppercase tracking-[0.16em] text-mist-400">
                {prize.place} Prize
              </p>
              <p className="mt-3 font-display text-4xl font-black text-white glow-text">
                {prize.amount}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ========== FAQ (galxecode accordion) ========== */}
      <FaqAccordion />

      <section className="mx-auto max-w-6xl px-4 pb-16 text-center">
        <Link
          href="/register"
          className="inline-flex items-center justify-center rounded-full bg-neon-deep px-10 py-4 text-base font-bold text-white shadow-glow transition hover:bg-neon-violet"
        >
          Registration
        </Link>
      </section>

      <footer className="border-t border-white/10 bg-[#0a0414] px-4 py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs text-mist-400"></p>
          <p className="font-mono text-xs text-rose-300/80">
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,0.8)]" />
            REGISTRATION OPEN
          </p>
        </div>
        <p className="mx-auto mt-6 max-w-6xl font-mono text-xs text-white/35">
          
        </p>
        <div className="mx-auto mt-3 flex max-w-6xl flex-wrap gap-2">
          {[
            ["Event Structure", "#event-structure"],
            ["Timeline", "#event-journey"],
            ["Prizes", "#prizes"],
            ["FAQs", "#faqs"],
            ["Registration", "/register"],
          ].map(([label, href]) => (
            <a
              key={label}
              href={href}
              className="rounded-full border border-neon-purple/30 bg-[#160922] px-3 py-1.5 font-mono text-xs text-white/80 transition hover:border-neon-purple/60"
            >
              {label}
            </a>
          ))}
        </div>
      </footer>
    </main>
  );
}
