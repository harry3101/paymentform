"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import CountdownTimer from "@/components/CountdownTimer";
import type { PublicBanner } from "@/lib/banner-types";

export default function EarlyBirdOffer() {
  const [banner, setBanner] = useState<PublicBanner | null>(null);

  useEffect(() => {
    fetch("/api/banners")
      .then((r) => r.json())
      .then((data) => {
        if (!data.ok || !Array.isArray(data.banners)) return;
        const early = (data.banners as PublicBanner[]).find(
          (b) => b.type === "early_bird"
        );
        setBanner(early ?? null);
      })
      .catch(() => undefined);
  }, []);

  if (!banner) return null;

  const headline =
    banner.uiHeadline?.trim() ||
    banner.title ||
    "Early bird registration open";
  const body =
    banner.uiBody?.trim() ||
    banner.subtitle ||
    "Secure your seat before the window closes.";
  const cta = banner.buttonText?.trim() || "Register now";

  return (
    <section className="relative z-10 mx-auto w-full max-w-3xl px-4 pb-6 sm:px-6">
      <div
        className="overflow-hidden rounded-3xl border border-neon-purple/40 p-5 shadow-glow sm:p-7"
        style={{
          background: `linear-gradient(145deg, ${banner.backgroundColor}ee, #0a0414 70%)`,
          color: banner.textColor || "#fff",
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          {banner.badgeText ? (
            <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em]">
              {banner.badgeText}
            </span>
          ) : null}
          <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-200">
            Initial registration
          </span>
        </div>

        <h2 className="mt-4 font-display text-2xl font-black tracking-tight sm:text-3xl">
          {headline}
        </h2>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed opacity-90">
          {body}
        </p>

        {banner.showTimer && banner.closesAt ? (
          <CountdownTimer
            closesAt={banner.closesAt}
            label="Early bird closes in"
          />
        ) : banner.closesAt ? (
          <p className="mt-4 text-sm opacity-80">
            Closing date:{" "}
            <strong>
              {new Date(banner.closesAt).toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </strong>
          </p>
        ) : null}

        <div className="mt-5">
          <Link
            href="/register"
            className="inline-flex items-center justify-center rounded-full bg-[#5c1a2a] px-6 py-3 text-sm font-bold text-white shadow-[0_0_20px_rgba(178,75,255,0.25)] transition hover:bg-[#7a2438]"
          >
            {cta}
          </Link>
        </div>
      </div>
    </section>
  );
}
