"use client";

import dynamic from "next/dynamic";
import LogStream from "./LogStream";
import CyberGrid from "./CyberGrid";
import ThreatBlips from "./ThreatBlips";

const BinaryRain = dynamic(() => import("./BinaryRain"), { ssr: false });

/**
 * Fixed global cyber background stack — pointer-events none.
 * Lazy-loads canvas rain for performance.
 */
export default function CyberBackground() {
  return (
    <>
      <BinaryRain />
      <LogStream side="left" intervalMs={1550} />
      <LogStream side="right" intervalMs={1950} />
      <CyberGrid />
      <ThreatBlips />
    </>
  );
}
