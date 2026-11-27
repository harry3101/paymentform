"use client";

import { useEffect, useState } from "react";

type Banner = {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  badgeText: string;
  buttonText: string;
  backgroundColor: string;
  textColor: string;
};

export default function PromoBanners() {
  const [banners, setBanners] = useState<Banner[]>([]);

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
          className="overflow-hidden rounded-2xl px-5 py-4 shadow-soft"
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
            {banner.title}
          </p>
          {banner.subtitle ? (
            <p className="mt-1 text-sm opacity-90">{banner.subtitle}</p>
          ) : null}
          {banner.buttonText ? (
            <p className="mt-3 inline-flex rounded-lg bg-white/20 px-3 py-1.5 text-xs font-semibold">
              {banner.buttonText}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
