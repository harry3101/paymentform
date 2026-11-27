"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { LegalDoc, LegalDocKey } from "@/lib/legal-store";

type Props = {
  docKey: LegalDocKey;
};

export default function LegalDocumentView({ docKey }: Props) {
  const [doc, setDoc] = useState<LegalDoc | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/legal?key=${docKey}`)
      .then((r) => r.json())
      .then((data) => {
        if (!data.ok || !data.doc) {
          setError("Could not load document");
          return;
        }
        setDoc(data.doc);
      })
      .catch(() => setError("Network error"));
  }, [docKey]);

  const paragraphs = (doc?.body || "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <main className="relative min-h-dvh bg-black">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_320px_at_50%_-10%,rgba(124,58,237,0.2),transparent_60%)]" />
      <div className="relative mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6">
        <nav className="mb-8 flex items-center justify-between rounded-2xl border border-white/10 bg-black/55 px-4 py-3 backdrop-blur-xl">
          <Link href="/" className="text-sm font-bold text-white">
            SOC Arena
          </Link>
          <div className="flex gap-2">
            <Link
              href="/privacy"
              className={`rounded-full px-3 py-1.5 font-mono text-xs transition ${
                docKey === "privacy"
                  ? "border border-neon-purple/50 bg-neon-deep/40 text-white"
                  : "border border-white/15 text-white/60 hover:text-white"
              }`}
            >
              Privacy
            </Link>
            <Link
              href="/cookies"
              className={`rounded-full px-3 py-1.5 font-mono text-xs transition ${
                docKey === "cookies"
                  ? "border border-neon-purple/50 bg-neon-deep/40 text-white"
                  : "border border-white/15 text-white/60 hover:text-white"
              }`}
            >
              Cookies
            </Link>
          </div>
        </nav>

        {error ? (
          <p className="text-coral-500">{error}</p>
        ) : !doc ? (
          <p className="text-sm text-white/50">Loading…</p>
        ) : (
          <article className="glass-card">
            <p className="section-kicker">// LEGAL</p>
            <h1 className="mt-3 font-display text-3xl font-black tracking-tight text-white">
              {doc.title}
            </h1>
            <p className="mt-2 font-mono text-[11px] text-white/40">
              Updated{" "}
              {new Date(doc.updatedAt).toLocaleString(undefined, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </p>
            <div className="mt-8 space-y-5 text-[15px] leading-relaxed text-white/75">
              {paragraphs.map((block, i) => {
                const lines = block.split("\n");
                const looksLikeHeading =
                  lines.length === 1 &&
                  block.length < 80 &&
                  !/[.!?]$/.test(block);
                if (looksLikeHeading) {
                  return (
                    <h2
                      key={i}
                      className="pt-2 font-display text-lg font-bold text-white"
                    >
                      {block}
                    </h2>
                  );
                }
                return (
                  <p key={i} className="whitespace-pre-line">
                    {block}
                  </p>
                );
              })}
            </div>
          </article>
        )}
      </div>
    </main>
  );
}
