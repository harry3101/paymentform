import BinaryRain from '@/components/BinaryRain'
import LogStream from '@/components/LogStream'
import { useMousePosition } from '@/hooks/useMousePosition'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'

/**
 * Full-screen fixed stack behind all content:
 * binary rain + edge logs + grid / scanline / CRT / mouse glow.
 */
export default function AnimatedBackground() {
  const mouse = useMousePosition()
  const reduced = usePrefersReducedMotion()

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-void" />

      <BinaryRain opacity={0.22} density={0.9} speed={1} />

      <LogStream side="left" intervalMs={1500} />
      <LogStream side="right" intervalMs={1900} />

      {/* Faint grid */}
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(0,240,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(0,240,255,0.35) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }}
      />

      {/* Slow scanline sweep */}
      {!reduced ? (
        <div className="scan-sweep absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-cyan/10 to-transparent" />
      ) : null}

      {/* Soft CRT flicker + scanlines */}
      <div className="crt-scanlines crt-flicker absolute inset-0 opacity-40" />

      {/* Radial glow that follows the cursor */}
      <div
        className="absolute h-[42vmin] w-[42vmin] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-300"
        style={{
          left: `${mouse.x * 100}%`,
          top: `${mouse.y * 100}%`,
          background:
            'radial-gradient(circle, rgba(0,240,255,0.16) 0%, transparent 70%)',
          opacity: reduced ? 0.25 : 1,
        }}
      />

      {/* Readability vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(5,10,15,0.55)_70%,rgba(5,10,15,0.85)_100%)]" />
    </div>
  )
}
