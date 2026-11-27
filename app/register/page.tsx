import Link from "next/link";
import { Suspense } from "react";
import PromoBanners from "@/components/PromoBanners";
import StudentParticipationForm from "@/components/StudentParticipationForm";
import { PAYMENT_CONFIG } from "@/lib/config";
import { formatAmountINR } from "@/lib/upi";

export default function RegisterPage() {
  return (
    <main className="relative min-h-dvh bg-black">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_320px_at_50%_-10%,rgba(124,58,237,0.22),transparent_60%)]" />

      <div className="relative mx-auto flex w-full max-w-xl flex-col px-4 pb-16 pt-5 sm:px-6">
        <nav className="mb-8 flex items-center justify-between rounded-2xl border border-white/10 bg-black/55 px-4 py-3 backdrop-blur-xl">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-neon-purple/45 bg-[#14081f] shadow-glow-sm">
              <span className="font-mono text-sm font-black text-neon-purple">
                {"{|}"}
              </span>
            </div>
            <div>
              <p className="text-sm font-bold text-white">SOC Arena</p>
              <p className="text-[11px] text-white/40">Registration</p>
            </div>
          </Link>
          <Link
            href="/"
            className="rounded-full border border-neon-purple/30 bg-[#160922] px-3 py-1.5 font-mono text-xs text-white/80 transition hover:border-neon-purple/60"
          >
            ← Home
          </Link>
        </nav>

        <header className="mb-7 text-center">
          <p className="section-kicker mb-3">// REGISTRATION</p>
          <h1 className="font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
            <span className="text-mist-400">[ </span>
            Student Participation
            <span className="text-mist-400"> ]</span>
          </h1>
          <p className="mx-auto mt-3 max-w-md text-pretty text-[15px] leading-relaxed text-white/55">
            Fill in your details, pay{" "}
            <span className="font-semibold text-neon-purple">
              {formatAmountINR(PAYMENT_CONFIG.AMOUNT)}
            </span>
            , then submit your registration.
          </p>
        </header>

        <PromoBanners />

        <Suspense
          fallback={
            <div className="rounded-2xl border border-neon-purple/35 bg-[#12061f]/90 px-5 py-10 text-center text-sm text-white/50">
              Loading form…
            </div>
          }
        >
          <StudentParticipationForm />
        </Suspense>

        <p className="mt-10 text-center font-mono text-[11px] text-white/30">
          // payments via Razorpay · SOC Arena
        </p>
        <p className="mt-3 flex justify-center gap-3 text-center font-mono text-[11px]">
          <Link href="/privacy" className="text-white/40 hover:text-white/70">
            Privacy
          </Link>
          <span className="text-white/20">·</span>
          <Link href="/cookies" className="text-white/40 hover:text-white/70">
            Cookies
          </Link>
        </p>
      </div>
    </main>
  );
}
