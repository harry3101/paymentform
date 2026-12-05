"use client";

import type { ReactNode } from "react";
import CyberBackground from "./CyberBackground";
import CustomCursor from "./CustomCursor";
import GlitchTransition from "./GlitchTransition";

/** Global visual chrome — background, cursor, route glitch. */
export default function SiteChrome({ children }: { children: ReactNode }) {
  return (
    <>
      <CyberBackground />
      <CustomCursor />
      <GlitchTransition>{children}</GlitchTransition>
    </>
  );
}
