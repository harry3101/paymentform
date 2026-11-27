"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import Countdown3D from "@/components/Countdown3D";
import type { PublicBanner } from "@/lib/banner-types";

/**
 * HackEPS-inspired banner — admin copy + 3D remaining-days model.
 * Registration + Prize Pool CTAs live only here.
 */
export default function TopAnnounceBanner() {
  const [banner, setBanner] = useState<PublicBanner | null>(null);

  useEffect(() => {
    fetch("/api/banners")
      .then((r) => r.json())
      .then((data) => {
        if (!data.ok || !Array.isArray(data.banners)) return;
        const list = data.banners as PublicBanner[];
        const pick =
          list.find((b) => b.type === "early_bird") || list[0] || null;
        setBanner(pick);
      })
      .catch(() => undefined);
  }, []);

  const badge = banner?.badgeText?.trim() || "SOC Arena";
  const title =
    banner?.uiHeadline?.trim() ||
    banner?.title ||
    "Early bird registration";
  const body =
    banner?.uiBody?.trim() ||
    banner?.subtitle ||
    "Organised for student cybersecurity talent";
  const cta = banner?.buttonText?.trim() || "Registration";
  const accent = banner?.backgroundColor || "#6a1b9a";
  const textColor = banner?.textColor || "#ffffff";

  return (
    <section className="hackeps-banner relative z-20 w-full overflow-hidden">
      {/* Presents bar */}
      <div className="border-b border-white/10 bg-[#07040f]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-center gap-2.5 px-4 py-3 sm:gap-3.5 sm:px-6">
          <a
            href="https://www.curiousrabit.online/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 transition hover:border-neon-purple/50 hover:bg-white/10"
          >
            <Image
              src="/curious-rabit-logo.png"
              alt="Curious Rabit"
              width={32}
              height={32}
              className="h-8 w-8 rounded-full object-cover sm:h-9 sm:w-9"
              priority
            />
            <span className="font-display text-[15px] font-bold tracking-wide text-white sm:text-base">
              Curious Rabit
            </span>
          </a>

          <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-white/45">
            presents
          </span>

          <div className="inline-flex items-center gap-2.5 rounded-full border border-neon-purple/40 bg-neon-deep/30 px-3 py-1.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-neon-purple/50 bg-[#14081f] font-mono text-[11px] font-black text-neon-purple sm:h-9 sm:w-9 sm:text-xs">
              {"{|}"}
            </span>
            <span className="font-display text-[15px] font-bold tracking-wide text-white sm:text-base">
              SOC Arena
            </span>
          </div>
        </div>
      </div>

      {/* Curved accent header */}
      <div
        className="hackeps-banner__top relative"
        style={{ backgroundColor: accent, color: textColor }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-center px-4 py-3 sm:px-6">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] opacity-90 sm:text-xs">
            Cybersecurity workshop &amp; hackathon
          </p>
        </div>
        <svg
          className="hackeps-banner__curve absolute -bottom-px left-0 w-full"
          viewBox="0 0 1440 40"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            d="M0,0 C360,40 1080,40 1440,0 L1440,40 L0,40 Z"
            fill="#0b0614"
          />
        </svg>
      </div>

      {/* Main field */}
      <div className="relative bg-[#0b0614] px-4 pb-12 pt-3 sm:px-6">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_280px_at_50%_0%,rgba(124,58,237,0.22),transparent_60%)]" />

        <div className="relative mx-auto flex max-w-3xl justify-center" aria-hidden>
          <svg viewBox="0 0 420 32" className="h-7 w-full max-w-md drop-shadow">
            <path
              d="M0 6 H420"
              stroke="rgba(178,75,255,0.45)"
              strokeWidth="1.5"
              fill="none"
            />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => {
              const x = 30 + i * 54;
              const colors = [
                "#b24bff",
                "#e879f9",
                "#6a1b9a",
                "#f472b6",
                "#7c3aed",
                "#c084fc",
                "#a855f7",
              ];
              return (
                <path
                  key={i}
                  d={`M${x} 6 L${x + 20} 6 L${x + 10} 26 Z`}
                  fill={colors[i]}
                  opacity="0.92"
                />
              );
            })}
          </svg>
        </div>

        <div className="relative mt-4 flex justify-center">
          <div
            className="hackeps-ribbon px-10 py-2.5 text-center font-mono text-[11px] font-bold uppercase tracking-[0.18em] sm:text-xs"
            style={{ backgroundColor: accent, color: textColor }}
          >
            {badge}
          </div>
        </div>

        <div className="relative mx-auto mt-6 flex max-w-3xl flex-col items-center text-center">
          <button
            type="button"
            className="animate-float mb-5 flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-2xl border border-neon-purple/50 bg-gradient-to-br from-[#2a1045] to-[#12061f] shadow-glow outline-none transition hover:scale-105 focus-visible:ring-2 focus-visible:ring-neon-purple/60"
            aria-label="SOC Arena"
            onClick={(e) => {
              const el = e.currentTarget;
              el.classList.remove("animate-check-pop");
              void el.offsetWidth;
              el.classList.add("animate-check-pop");
            }}
          >
            <span className="font-mono text-4xl font-black text-neon-purple glow-text">
              {"{|}"}
            </span>
          </button>

          <h2 className="max-w-2xl font-display text-3xl font-black tracking-tight text-white sm:text-5xl">
            {title}
          </h2>
          {body ? (
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/65">
              {body}
            </p>
          ) : null}

          {/* 3D remaining-time model from admin closing date */}
          {banner?.closesAt ? (
            <Countdown3D closesAt={banner.closesAt} />
          ) : (
            <p className="mt-5 font-mono text-xs text-white/35">
              Set a closing date in admin banners to show the 3D countdown
            </p>
          )}

          <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center">
            <Link
              href="/register"
              className="inline-flex flex-1 items-center justify-center rounded-full px-8 py-3.5 text-base font-bold text-white shadow-[0_0_28px_rgba(178,75,255,0.35)] transition hover:brightness-110 sm:flex-none"
              style={{ backgroundColor: accent, color: textColor }}
            >
              {cta}
            </Link>
            <a
              href="#prizes"
              className="inline-flex flex-1 items-center justify-center rounded-full border border-emerald-400/45 bg-[#0d2a1c] px-8 py-3.5 text-base font-bold text-white transition hover:bg-[#123525] sm:flex-none"
            >
              Prize Pool
            </a>
          </div>

          {banner?.hasCoupon ? (
            <p className="mt-4 font-mono text-[11px] text-white/40">
              Coupon available on the registration page
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
