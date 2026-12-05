"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import Countdown3D from "@/components/Countdown3D";
import EarlyBirdFeeLabel from "@/components/EarlyBirdFeeLabel";
import type { PublicBanner } from "@/lib/banner-types";

const INSTAGRAM_URL = "https://www.instagram.com/curious_rabit/";

/**
 * Full-bleed announce banner — admin copy + countdown + early-bird fee,
 * with Curious Rabit Instagram QR on the right in an animated card.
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
        <div className="relative mx-auto grid max-w-6xl items-center gap-6 lg:grid-cols-[minmax(0,1fr)_160px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_176px]">
          <div className="relative flex w-full flex-col items-center text-center lg:items-start lg:pr-2 lg:text-left">
            <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/50 sm:text-xs">
              {badge}
            </p>

            <h2 className="max-w-3xl font-display text-3xl font-black tracking-tight text-white sm:text-5xl">
              {title}
            </h2>
            {body ? (
              <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-white/65 sm:text-base">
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

            <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:max-w-none sm:flex-row sm:justify-center lg:justify-start">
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

          {/* Instagram QR — animated card on the right */}
          <motion.a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Scan to follow @curious_rabit on Instagram"
            className="qr-card group relative mx-auto w-[140px] shrink-0 sm:w-[150px] lg:mx-0 lg:w-full lg:justify-self-end"
            initial={{ opacity: 0, y: 18, rotate: -2 }}
            animate={{ opacity: 1, y: [0, -6, 0], rotate: [-1.2, 1.2, -1.2] }}
            transition={{
              opacity: { duration: 0.5 },
              y: { duration: 4.5, repeat: Infinity, ease: "easeInOut" },
              rotate: { duration: 6, repeat: Infinity, ease: "easeInOut" },
            }}
            whileHover={{ scale: 1.05, rotate: 0 }}
          >
            <span className="qr-card__glow absolute -inset-2 rounded-2xl opacity-60 blur-lg transition group-hover:opacity-100" />
            <span className="relative block overflow-hidden rounded-xl border border-white/15 bg-white p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.45)]">
              <Image
                src="/curious-rabit-instagram-qr.jpg"
                alt="Instagram QR for @curious_rabit"
                width={320}
                height={320}
                className="h-auto w-full rounded-lg object-cover"
                priority
              />
              <span className="mt-1.5 block text-center font-mono text-[9px] font-semibold uppercase tracking-[0.12em] text-black/55">
                Scan · @curious_rabit
              </span>
            </span>
          </motion.a>
        </div>
      </div>
    </section>
  );
}
