"use client";

import { useEffect, useRef, useState } from "react";

type LogLevel = "INFO" | "WARN" | "ALERT" | "DETECT" | "OK";

type LogLine = {
  id: number;
  ts: string;
  level: LogLevel;
  source: string;
  message: string;
  flash?: boolean;
};

const SOURCES = [
  "siem-core",
  "edr-agent",
  "firewall-01",
  "ids-edge",
  "auth-proxy",
  "dns-monitor",
  "cloudtrail",
  "waf-gw",
];

const TEMPLATES: { level: LogLevel; message: () => string }[] = [
  {
    level: "INFO",
    message: () =>
      `collector lag ${30 + Math.floor(Math.random() * 90)}ms · queue healthy`,
  },
  {
    level: "INFO",
    message: () =>
      `normalized ${80 + Math.floor(Math.random() * 220)} events · pipeline ok`,
  },
  {
    level: "OK",
    message: () =>
      `rule pack sync · ${180 + Math.floor(Math.random() * 80)} detections live`,
  },
  {
    level: "DETECT",
    message: () =>
      "suspicious spawn · powershell.exe parent=winword.exe pid=" +
      (1200 + Math.floor(Math.random() * 4000)),
  },
  {
    level: "WARN",
    message: () =>
      `failed login streak x${2 + Math.floor(Math.random() * 6)} · user=j.rao`,
  },
  {
    level: "ALERT",
    message: () => "lateral movement · SMB auth across 3 hosts in 90s",
  },
  {
    level: "DETECT",
    message: () =>
      "dns tunnel pattern · high entropy qname · score 0." +
      (70 + Math.floor(Math.random() * 25)),
  },
  {
    level: "WARN",
    message: () => "geo-anomaly login · country!=baseline · mfa=challenge",
  },
  {
    level: "INFO",
    message: () =>
      `ticket #SA-${1800 + Math.floor(Math.random() * 200)} enriched · T1078`,
  },
  {
    level: "OK",
    message: () => "containment playbook queued · isolate host",
  },
  {
    level: "DETECT",
    message: () =>
      `beacon interval ~${45 + Math.floor(Math.random() * 40)}s · C2 conf 0.${
        75 + Math.floor(Math.random() * 20)
      }`,
  },
  {
    level: "INFO",
    message: () => "analyst note saved · status=investigating",
  },
  {
    level: "WARN",
    message: () =>
      `cert expiry window · ${8 + Math.floor(Math.random() * 20)}d remaining`,
  },
  {
    level: "ALERT",
    message: () => "ransomware canary touched · share=\\\\files\\finance",
  },
  {
    level: "OK",
    message: () => "false positive cleared · rule=bruteforce_ssh",
  },
  {
    level: "INFO",
    message: () =>
      `alert cluster size=${3 + Math.floor(Math.random() * 9)} · window=${
        2 + Math.floor(Math.random() * 6)
      }m`,
  },
  {
    level: "DETECT",
    message: () =>
      "unusual outbound 443 · JA3 unseen · destination ASN mismatch",
  },
  {
    level: "WARN",
    message: () => "privilege escalation attempt · SeDebugPrivilege enabled",
  },
];

const LEVEL_CLASS: Record<LogLevel, string> = {
  INFO: "text-slate-400/90",
  OK: "text-emerald-400/85",
  WARN: "text-amber-400/90",
  DETECT: "text-sky-400/90",
  ALERT: "text-rose-400",
};

function pad(n: number, len = 2) {
  return String(n).padStart(len, "0");
}

function stamp(offsetMs = 0) {
  const d = new Date(Date.now() - offsetMs);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function jitter(min: number, max: number) {
  return min + Math.random() * (max - min);
}

let nextId = 1;

function makeLine(offsetMs = 0): LogLine {
  const t = pick(TEMPLATES);
  return {
    id: nextId++,
    ts: stamp(offsetMs),
    level: t.level,
    source: pick(SOURCES),
    message: t.message(),
    flash: t.level === "ALERT" || t.level === "DETECT",
  };
}

export default function HeroLogStream() {
  const [lines, setLines] = useState<LogLine[]>([]);
  const [cursorOn, setCursorOn] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLines(
      Array.from({ length: 16 }, (_, i) =>
        makeLine((16 - i) * jitter(350, 1400))
      )
    );

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    const cursor = setInterval(() => setCursorOn((v) => !v), 520);

    const schedule = () => {
      const quiet = Math.random() < 0.22;
      const delay = quiet ? jitter(900, 2000) : jitter(180, 700);
      timerRef.current = setTimeout(() => {
        const burst = Math.random() < 0.14 ? 3 : Math.random() < 0.28 ? 2 : 1;
        const added = Array.from({ length: burst }, () => makeLine());
        setLines((prev) => [...prev, ...added].slice(-24));
        schedule();
      }, delay);
    };

    schedule();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      clearInterval(cursor);
    };
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [lines]);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      aria-hidden
    >
      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-black/10 to-black/70" />

      <div className="hero-log-stream absolute inset-x-0 bottom-0 top-0 px-3 sm:px-6 lg:px-10">
        <div
          ref={scrollerRef}
          className="hero-log-scroll mx-auto flex h-full max-w-5xl flex-col justify-end overflow-hidden pb-10 pt-8 font-mono text-[10px] leading-[1.7] tracking-tight sm:pb-14 sm:text-[11px] md:text-xs"
        >
          <div className="hero-log-stack flex flex-col gap-[3px]">
            {lines.map((line, index) => {
              const isNewest = index >= lines.length - 1;
              return (
                <div
                  key={line.id}
                  className={`hero-log-line flex gap-2 whitespace-nowrap sm:gap-3 ${
                    line.flash ? "hero-log-line--flash" : ""
                  } ${isNewest ? "hero-log-line--newest" : ""}`}
                >
                  <span className="shrink-0 tabular-nums text-white/25">
                    {line.ts}
                  </span>
                  <span
                    className={`w-12 shrink-0 font-semibold sm:w-14 ${LEVEL_CLASS[line.level]}`}
                  >
                    {line.level}
                  </span>
                  <span className="hidden w-24 shrink-0 truncate text-white/28 sm:inline">
                    {line.source}
                  </span>
                  <span className="min-w-0 truncate text-white/42">
                    {line.message}
                  </span>
                </div>
              );
            })}
            <div className="flex items-center gap-2 pt-1 text-white/30">
              <span className="text-emerald-400/70">➜</span>
              <span className="text-white/25">soc-arena · awaiting events</span>
              <span
                className={`hero-log-cursor inline-block h-3.5 w-[7px] bg-emerald-400/70 ${
                  cursorOn ? "opacity-90" : "opacity-0"
                }`}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
