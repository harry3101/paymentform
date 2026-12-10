"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import Countdown3D from "@/components/Countdown3D";
import EarlyBirdFeeLabel from "@/components/EarlyBirdFeeLabel";
import type { PublicBanner } from "@/lib/banner-types";

const INSTAGRAM_URL = "https://www.instagram.com/curious_rabit/";

const PARTNERS = [
  {
    name: "CrypticNode",
    alt: "CrypticNode Learning Community",
    src: "/crypticnode-logo.jpg",
    glow: "partner-brand-card__glow--cyan",
    imageClass:
      "h-[58px] w-[58px] rounded-full object-cover object-center sm:h-[64px] sm:w-[64px]",
    width: 96,
    height: 96,
  },
  {
    name: "SNIST",
    alt: "SNIST Cyber Security Club",
    src: "/snist-logo.jpg",
    glow: "partner-brand-card__glow--blue",
    imageClass:
      "h-[58px] w-[58px] rounded-full object-cover object-center sm:h-[64px] sm:w-[64px]",
    width: 96,
    height: 96,
  },
  {
    name: "TECHBOOZ",
    alt: "TECHBOOZ",
    src: "/techbooz-logo.png",
    glow: "partner-brand-card__glow--magenta",
    imageClass:
      "h-auto w-full max-w-[92px] object-contain object-center sm:max-w-[100px]",
    width: 180,
    height: 48,
  },
] as const;

/**
 * Full-bleed announce banner — early-bird fee, countdown,
 * partner logos + Instagram QR on the right.
 */
export default function TopAnnounceBanner() {
  const [banner, setBanner] = useState<PublicBanner | null>(null);
  const reduceMotion = useReducedMotion();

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
        <div className="relative mx-auto grid max-w-6xl items-center gap-6 lg:grid-cols-[minmax(0,1fr)_200px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_220px]">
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

          {/* Right column: partner logo cards + Instagram QR */}
          <div className="mx-auto flex w-[300px] flex-col items-center gap-4 self-start sm:w-[340px] lg:mx-0 lg:w-full lg:justify-self-end lg:-mt-2">
            <div className="w-full" style={{ perspective: 900 }}>
              <p className="mb-2 text-center font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/50 sm:text-[11px]">
                In collaboration with
              </p>
              <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                {PARTNERS.map((partner, index) => (
                  <motion.div
                    key={partner.name}
                    className="partner-brand-card partner-brand-card--3d"
                    initial={
                      reduceMotion
                        ? false
                        : { opacity: 0, y: -16, rotateY: -18, scale: 0.92 }
                    }
                    animate={
                      reduceMotion
                        ? { opacity: 1, y: 0, rotateY: 0, scale: 1 }
                        : {
                            opacity: 1,
                            y: [0, -5, 0],
                            rotateY: [-8, 8, -8],
                            rotateX: [4, -2, 4],
                            scale: [1, 1.03, 1],
                          }
                    }
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : {
                            opacity: { duration: 0.5, delay: index * 0.08 },
                            y: {
                              duration: 3.2 + index * 0.25,
                              repeat: Infinity,
                              ease: "easeInOut",
                              delay: index * 0.2,
                            },
                            rotateY: {
                              duration: 4.2 + index * 0.3,
                              repeat: Infinity,
                              ease: "easeInOut",
                              delay: index * 0.15,
                            },
                            rotateX: {
                              duration: 3.6 + index * 0.2,
                              repeat: Infinity,
                              ease: "easeInOut",
                              delay: index * 0.1,
                            },
                            scale: {
                              duration: 3.8,
                              repeat: Infinity,
                              ease: "easeInOut",
                              delay: index * 0.18,
                            },
                          }
                    }
                    style={{ transformStyle: "preserve-3d" }}
                  >
                    <span
                      className={`partner-brand-card__glow ${partner.glow}`}
                      aria-hidden
                    />
                    <span className="relative z-[1] flex flex-col items-center gap-1.5">
                      <Image
                        src={partner.src}
                        alt={partner.alt}
                        width={partner.width}
                        height={partner.height}
                        className={partner.imageClass}
                        priority
                      />
                      <span className="text-center text-[10px] font-bold leading-tight tracking-wide text-black sm:text-[11px]">
                        {partner.name}
                      </span>
                    </span>
                  </motion.div>
                ))}
              </div>
            </div>

            <motion.a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Scan to follow @curious_rabit on Instagram"
              className="qr-card group relative w-[140px] sm:w-[150px]"
              initial={
                reduceMotion
                  ? { opacity: 1, y: 0, rotate: 0 }
                  : { opacity: 0, y: 18, rotate: -2 }
              }
              animate={
                reduceMotion
                  ? { opacity: 1, y: 0, rotate: 0 }
                  : { opacity: 1, y: [0, -6, 0], rotate: [-1.2, 1.2, -1.2] }
              }
              transition={{
                opacity: { duration: reduceMotion ? 0 : 0.5 },
                y: reduceMotion
                  ? { duration: 0 }
                  : { duration: 4.5, repeat: Infinity, ease: "easeInOut" },
                rotate: reduceMotion
                  ? { duration: 0 }
                  : { duration: 6, repeat: Infinity, ease: "easeInOut" },
              }}
              whileHover={reduceMotion ? undefined : { scale: 1.04, rotate: 0 }}
            >
              <span className="qr-card__glow absolute -inset-2 rounded-2xl opacity-50 blur-lg transition group-hover:opacity-80" />
              <span className="relative block overflow-hidden rounded-2xl border border-white/10 bg-[#0c0812]/92 p-2.5 backdrop-blur-md transition group-hover:border-white/20">
                <span className="mb-2 flex items-center justify-between gap-1 px-0.5">
                  <span className="font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-white/40">
                    Instagram
                  </span>
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
                </span>
                <span className="relative block overflow-hidden rounded-xl border border-white/10 bg-black/40 p-1">
                  <Image
                    src="/curious-rabit-instagram-qr.jpg"
                    alt="Instagram QR for @curious_rabit"
                    width={320}
                    height={320}
                    className="qr-card__image h-auto w-full rounded-lg object-cover"
                    priority
                  />
                </span>
                <span className="mt-2 block text-center font-mono text-[9px] font-semibold uppercase tracking-[0.14em] text-mist-400">
                  @curious_rabit
                </span>
                <span className="mt-0.5 block text-center text-[9px] text-white/35">
                  Scan to follow
                </span>
              </span>
            </motion.a>
          </div>
        </div>
      </div>
    </section>
  );
}
