"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import Countdown3D from "@/components/Countdown3D";
import EarlyBirdFeeLabel from "@/components/EarlyBirdFeeLabel";
import type { PublicBanner } from "@/lib/banner-types";

/**
 * Full-bleed announce banner — blends into hero with no dividing line.
 * Logs live only in the hero section below.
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
    <section className="banner-blend relative z-20 w-full">
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-2.5 px-4 py-3 sm:gap-3.5 sm:px-6">
        <a
          href="https://www.curiousrabit.online/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2.5 px-1 py-1 transition hover:opacity-90"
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

        <div className="inline-flex items-center gap-2.5 px-1 py-1">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 font-mono text-[11px] font-black text-white/75 sm:h-9 sm:w-9 sm:text-xs">
            {"{|}"}
          </span>
          <span className="font-display text-[15px] font-bold tracking-wide text-white sm:text-base">
            SOC Arena
          </span>
        </div>
      </div>

      <p
        className="px-4 text-center font-mono text-[11px] font-bold uppercase tracking-[0.2em] sm:text-xs"
        style={{ color: accent }}
      >
        Cybersecurity workshop &amp; hackathon
      </p>

      <div className="relative px-4 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
        <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
          <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/50 sm:text-xs">
            {badge}
          </p>

          <h2 className="max-w-2xl font-display text-3xl font-black tracking-tight text-white sm:text-5xl">
            {title}
          </h2>
          {body ? (
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-white/65">
              {body}
            </p>
          ) : null}

          <div className="mt-5">
            <p className="mb-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-white/40">
              Registration fee
            </p>
            <EarlyBirdFeeLabel size="lg" />
          </div>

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
              className="inline-flex flex-1 items-center justify-center rounded-full px-8 py-3.5 text-base font-bold transition hover:brightness-110 sm:flex-none"
              style={{ backgroundColor: accent, color: textColor }}
            >
              {cta}
            </Link>
            <a
              href="#prizes"
              className="inline-flex flex-1 items-center justify-center rounded-full border border-emerald-400/40 bg-[#0d2a1c]/80 px-8 py-3.5 text-base font-bold text-white transition hover:bg-[#123525] sm:flex-none"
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
