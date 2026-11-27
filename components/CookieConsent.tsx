"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const STORAGE_KEY = "soc_arena_cookie_consent_v1";

export default function CookieConsent() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (pathname?.startsWith("/12-30teext")) {
      setVisible(false);
      return;
    }
    try {
      if (!localStorage.getItem(STORAGE_KEY)) setVisible(true);
    } catch {
      setVisible(true);
    }
  }, [pathname]);

  function choose(value: "accepted" | "essential") {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ value, at: Date.now() })
      );
    } catch {
      /* ignore */
    }
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-[90] p-4 sm:p-5">
      <div className="mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border border-neon-purple/40 bg-[#12061f]/95 p-4 shadow-glow backdrop-blur-xl sm:flex-row sm:items-center sm:gap-4 sm:p-5">
        <p className="flex-1 text-sm leading-relaxed text-white/75">
          We use essential cookies for registration/payment and may use optional
          cookies for improvements. See our{" "}
          <Link href="/cookies" className="text-neon-pink underline-offset-2 hover:underline">
            Cookies Policy
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="text-neon-pink underline-offset-2 hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            className="rounded-full border border-white/20 bg-black/40 px-4 py-2 text-xs font-bold text-white/80 transition hover:border-white/40"
            onClick={() => choose("essential")}
          >
            Essential only
          </button>
          <button
            type="button"
            className="rounded-full bg-neon-deep px-4 py-2 text-xs font-bold text-white transition hover:bg-neon-violet"
            onClick={() => choose("accepted")}
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}
