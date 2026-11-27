"use client";

import { useEffect, useState } from "react";
import CountdownTimer from "@/components/CountdownTimer";
import type { PublicBanner } from "@/lib/banner-types";

export default function PromoBanners() {
  const [banners, setBanners] = useState<PublicBanner[]>([]);

  useEffect(() => {
    fetch("/api/banners")
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && Array.isArray(data.banners)) {
          setBanners(data.banners);
        }
      })
      .catch(() => undefined);
  }, []);

  if (!banners.length) return null;

  return (
    <div className="mx-auto mb-6 flex w-full max-w-lg flex-col gap-3 animate-fade-up">
      {banners.map((banner) => (
        <div
          key={banner.id}
          className="overflow-hidden rounded-2xl border border-neon-purple/35 bg-[#12061f]/90 px-5 py-4 shadow-glow-sm backdrop-blur"
          style={{
            backgroundColor: banner.backgroundColor,
            color: banner.textColor,
          }}
        >
          {banner.badgeText ? (
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] opacity-90">
              {banner.badgeText}
            </p>
          ) : null}
          <p className="font-display text-lg font-bold leading-snug">
            {banner.uiHeadline?.trim() || banner.title}
          </p>
          {(banner.uiBody?.trim() || banner.subtitle) && (
            <p className="mt-1 text-sm opacity-90">
              {banner.uiBody?.trim() || banner.subtitle}
            </p>
          )}
          {banner.buttonText ? (
            <p className="mt-3 inline-flex rounded-lg bg-white/20 px-3 py-1.5 text-xs font-semibold">
              {banner.buttonText}
            </p>
          ) : null}
          {banner.hasCoupon ? (
            <p className="mt-2 text-xs opacity-80">
              Have a coupon? Apply it below before paying.
            </p>
          ) : null}
          {banner.showTimer && banner.closesAt ? (
            <CountdownTimer
              closesAt={banner.closesAt}
              label="Offer closes in"
              compact
              textColor={banner.textColor}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}
