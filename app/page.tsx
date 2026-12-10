import EventJourney from "@/components/EventJourney";
import FaqAccordion from "@/components/FaqAccordion";
import HeroWaves from "@/components/HeroWaves";
import SiteOpening from "@/components/SiteOpening";
import SpacedHeading from "@/components/SpacedHeading";
import TopAnnounceBanner from "@/components/TopAnnounceBanner";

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
  { value: "2", label: "Event Days" },
  { value: "2", label: "Phases" },
  { value: "3–4h", label: "Workshop" },
  { value: "2h", label: "Hackathon" },
];

export default function HomePage() {
  return (
    <main className="relative min-h-dvh overflow-x-hidden bg-black">
      <SiteOpening />

      <section className="relative flex min-h-dvh flex-col">
        <TopAnnounceBanner />

        <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pb-28 pt-8 text-center sm:px-6">
          <h1 className="animate-fade-up max-w-3xl font-display text-3xl font-black leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-[3.25rem]">
            The ultimate platform for students to learn SOC skills, investigate
            threats, and compete in a live arena.
          </h1>

          <div className="animate-fade-up mt-14 grid w-full max-w-3xl grid-cols-2 gap-6 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="text-center">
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

      <section
        id="prizes"
        className="relative mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8"
      >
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

        {/* Partner benefits — directly below prize pool */}
        <div id="techbooz-partnership" className="mt-14">
          <p className="font-mono text-base font-bold uppercase tracking-[0.18em] text-white/55 sm:text-lg">
            In collaboration with CrypticNode, SNIST &amp; TECHBOOZ
          </p>
          <div className="mt-6 grid gap-5 sm:grid-cols-3">
            {[
              {
                title: "Partner collaboration",
                body: "CrypticNode, SNIST, and TECHBOOZ collaborate with Curious Rabit on SOC Arena to support student cybersecurity talent.",
              },
              {
                title: "Partner discounts",
                body: "Exclusive discounts for registered participants through our partner network.",
              },
              {
                title: "Top 20 interviews",
                body: "Interview opportunity for the top 20 students based on performance in the arena.",
              },
            ].map((card) => (
              <article
                key={card.title}
                className="partner-pill glass-card group relative overflow-hidden"
              >
                <h3 className="text-xl font-bold text-white sm:text-2xl">
                  {card.title}
                </h3>
                <p className="mt-3 text-[17px] leading-relaxed text-white/70 sm:text-lg">
                  {card.body}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section
        id="event-structure"
        className="relative mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 lg:px-8"
      >
        <div className="mt-4">
          <SpacedHeading text="Event Structure" wrap="brackets" />
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <article className="glass-card group relative overflow-hidden">
            <p className="font-mono text-sm font-bold uppercase tracking-[0.18em] text-white/45">
              Day 1 · Phase 1
            </p>
            <h3 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
              Cybersecurity Career Guidance &amp; Hands-on Workshop
            </h3>
            <p className="mt-2 text-base font-semibold text-white/50">3–4 Hours</p>
            <ul className="mt-6 space-y-3.5">
              {phase1.map((item) => (
                <li
                  key={item}
                  className="flex gap-3 text-base leading-relaxed text-white/75 sm:text-[17px]"
                >
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400/80" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>

          <article className="glass-card group relative overflow-hidden">
            <p className="font-mono text-sm font-bold uppercase tracking-[0.18em] text-white/45">
              Day 2 · Phase 2
            </p>
            <h3 className="mt-3 text-2xl font-bold text-white sm:text-3xl">
              SOC Arena Hackathon
            </h3>
            <p className="mt-2 text-base font-semibold text-white/50">2 Hours</p>
            <ul className="mt-6 space-y-3.5">
              {phase2.map((item) => (
                <li
                  key={item}
                  className="flex gap-3 text-base leading-relaxed text-white/75 sm:text-[17px]"
                >
                  <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400/80" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </section>

      <EventJourney />
      <FaqAccordion />

      <footer className="border-t border-white/10 bg-[#0a0414] px-4 py-10">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <a
            href="https://www.curiousrabit.online/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-xs text-mist-400 transition hover:text-white"
          >
            Curious Rabit presents SOC Arena
          </a>
          <p className="font-mono text-xs text-rose-300/80">
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-rose-400 shadow-[0_0_10px_rgba(251,113,133,0.8)]" />
            REGISTRATION OPEN
          </p>
        </div>
        <div className="mx-auto mt-6 flex max-w-6xl flex-wrap gap-2">
          {[
            ["Event Structure", "#event-structure"],
            ["Timeline", "#event-journey"],
            ["Prizes", "#prizes"],
            ["FAQs", "#faqs"],
            ["Privacy", "/privacy"],
            ["Cookies", "/cookies"],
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
