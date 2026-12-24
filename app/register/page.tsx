import Link from "next/link";

export default function RegisterPage() {
  return (
    <main className="relative min-h-dvh bg-black">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_320px_at_50%_-10%,rgba(124,58,237,0.22),transparent_60%)]" />

      <div className="relative mx-auto flex w-full max-w-xl flex-col px-4 pb-16 pt-5 sm:px-6">
        <nav className="mb-8 flex items-center justify-between rounded-2xl border border-white/10 bg-black/55 px-4 py-3 backdrop-blur-xl">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-[#14081f]">
              <span className="font-mono text-sm font-black text-white/80">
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

        <section className="rounded-2xl border border-white/10 bg-[#0c0812]/92 px-6 py-12 text-center">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/45">
            SOC Arena
          </p>
          <h1 className="mt-3 font-display text-3xl font-black tracking-tight text-white sm:text-4xl">
            Registration is closed now
          </h1>
          <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-white/55">
            New registrations are no longer being accepted.
          </p>
          <Link
            href="/"
            className="mt-8 inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 px-8 py-3.5 text-base font-bold text-white transition hover:bg-white/10"
          >
            Back to home
          </Link>
        </section>
      </div>
    </main>
  );
}
