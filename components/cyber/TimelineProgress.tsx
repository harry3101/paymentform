"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export type TimelineItem = {
  day: string;
  title: string;
  desc: string;
};

type Props = {
  items: TimelineItem[];
  renderItem?: (item: TimelineItem, index: number, active: boolean) => ReactNode;
};

/**
 * Vertical journey line that draws on scroll; nodes pulse like checkpoints.
 * Includes Level 1 → Level N XP bar feel.
 */
export default function TimelineProgress({ items, renderItem }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const onScroll = () => {
      const rect = el.getBoundingClientRect();
      const view = window.innerHeight;
      const start = view * 0.75;
      const end = view * 0.2;
      const raw = (start - rect.top) / (start - end + rect.height * 0.55);
      const p = Math.min(1, Math.max(0, raw));
      setProgress(p);
      setActive(Math.min(items.length - 1, Math.floor(p * items.length)));
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items.length]);

  const level = Math.max(1, active + 1);

  return (
    <div ref={ref} className="relative">
      <div className="mb-8 flex items-center gap-3 font-mono text-[11px] text-white/45">
        <span className="text-[#00f0ff]">XP</span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#6a1b9a] via-[#a855f7] to-[#00f0ff] transition-[width] duration-300"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
        <span>
          Level {level} / {items.length}
        </span>
      </div>

      <div className="absolute bottom-2 left-[11px] top-14 w-px bg-white/10 sm:left-[15px]" />
      <div
        className="absolute left-[11px] top-14 w-px origin-top bg-gradient-to-b from-[#a855f7] via-[#00f0ff] to-[#39ff14] transition-transform duration-300 sm:left-[15px]"
        style={{
          height: "calc(100% - 4.5rem)",
          transform: `scaleY(${progress})`,
        }}
      />

      <ol className="space-y-10">
        {items.map((item, index) => {
          const lit = index <= active;
          if (renderItem) {
            return (
              <li key={item.title}>{renderItem(item, index, lit)}</li>
            );
          }
          return (
            <li
              key={item.title}
              className={`relative pl-12 transition duration-500 sm:pl-14 ${
                lit ? "translate-y-0 opacity-100" : "translate-y-4 opacity-40"
              }`}
            >
              <span
                className={`absolute left-0 top-1.5 flex h-6 w-6 items-center justify-center sm:h-8 sm:w-8 ${
                  lit ? "timeline-node--lit" : ""
                }`}
              >
                <span
                  className={`relative h-2.5 w-2.5 rounded-full sm:h-3 sm:w-3 ${
                    lit ? "bg-[#39ff14]" : "bg-white/30"
                  }`}
                />
              </span>
              <div className="mb-3 inline-flex rounded-full border border-white/12 bg-white/5 px-3 py-1 font-mono text-xs font-semibold text-white/55">
                [ {item.day} ] · L{index + 1}
              </div>
              <h3 className="text-xl font-bold text-white sm:text-2xl">
                {item.title}
              </h3>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white/55">
                {item.desc}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
